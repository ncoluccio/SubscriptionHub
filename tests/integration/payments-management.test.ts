/**
 * Gestión de pagos (etapa 6, RF-04, RN-10 a RN-12, D17, D18) contra el Supabase local de
 * pruebas, con clientes de usuarios reales (clave publicable, sin service_role) y un
 * cliente anónimo. Los pagos se registran con la misma RPC que usa la Server Action
 * (`register_subscription_payment`); tras cada operación se relee el estado real de la BD
 * con el cliente propietario (pago y suscripción).
 *
 * "Hoy" es el real en Europe/Madrid: las fechas relativas se calculan con las funciones de
 * dominio. La atomicidad ante un fallo en la ACTUALIZACIÓN se prueba en pgTAP
 * (payments_register.test.sql); aquí, que los rechazos no dejan cambios. La concurrencia
 * está en payments-concurrency.test.ts y la paridad TS/SQL, en
 * payments-renewal-parity.test.ts.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { getAnchorDay, getRenewalDate, nextBillingDateAfter, type BillingCycle } from "@/lib/domain/billing";
import { addDays, todayInMadrid } from "@/lib/domain/dates";
import type { Tables } from "@/types/database";

import {
  callRegisterPayment,
  countOwn,
  createAnonClient,
  createTestUser,
  deleteAllUserData,
  expectPgError,
  expectRpcError,
  insertPayment,
  insertSubscription,
  paymentInput,
  PG,
  readPayment,
  readSubscription,
  type TestUser,
  type TypedClient,
} from "./helpers/supabase";

let ana: TestUser;
let bruno: TestUser;
let anon: TypedClient;
const today = todayInMadrid();

beforeAll(async () => {
  [ana, bruno] = await Promise.all([createTestUser("paymgmt-ana"), createTestUser("paymgmt-bruno")]);
  anon = createAnonClient();
});

afterAll(async () => {
  await deleteAllUserData(ana);
  await deleteAllUserData(bruno);
});

/** Suscripción activa con inicio en el pasado y la primera renovación (n = 1) pendiente. */
async function activeSubscription(
  user: TestUser,
  { startDate = "2026-01-31", cycle = "monthly" as BillingCycle, amount = 9.99 } = {},
) {
  return insertSubscription(user, {
    amount,
    billing_cycle: cycle,
    start_date: startDate,
    billing_anchor_day: getAnchorDay(startDate),
    next_billing_date: getRenewalDate(startDate, cycle, 1),
  });
}

async function paymentsOf(user: TestUser, subscriptionId: string) {
  const { data, error } = await user.client.from("payments").select("*").eq("subscription_id", subscriptionId);
  if (error) throw new Error(`No se pudieron leer los pagos: ${error.message}`);
  return data;
}

/** Comprueba que la suscripción y sus pagos siguen exactamente como estaban. */
async function expectUnchanged(user: TestUser, before: Tables<"subscriptions">, paymentCount: number) {
  expect(await readSubscription(user.client, before.id)).toEqual(before);
  expect(await paymentsOf(user, before.id)).toHaveLength(paymentCount);
}

describe("registro: persistencia y avance de la renovación", () => {
  it("guarda cada campo y avanza next_billing_date un periodo desde el periodo abonado", async () => {
    const subscription = await activeSubscription(ana);

    const { data, error } = await callRegisterPayment(ana.client, {
      subscriptionId: subscription.id,
      billingPeriod: "2026-02-28",
      amount: 9.99,
      paymentDate: "2026-03-02",
      notes: "  Cobrado con 2 días de retraso  ",
    });

    expect(error).toBeNull();
    expect(data).toMatchObject({
      subscription_id: subscription.id,
      subscription_name: subscription.name,
      amount: 9.99,
      payment_date: "2026-03-02",
      billing_period: "2026-02-28",
      notes: "Cobrado con 2 días de retraso",
      next_billing_date: "2026-03-31",
    });
    const payment = await readPayment(ana.client, data?.payment_id ?? "");
    expect(payment).toMatchObject({
      id: data?.payment_id,
      user_id: ana.id,
      subscription_id: subscription.id,
      amount: 9.99,
      payment_date: "2026-03-02",
      billing_period: "2026-02-28",
      notes: "Cobrado con 2 días de retraso",
    });
    expect(Number.isNaN(Date.parse(payment?.created_at ?? ""))).toBe(false);
  });

  it("conserva el ancla, el precio y el resto de la suscripción (solo cambian la renovación y updated_at)", async () => {
    const subscription = await activeSubscription(ana);

    await insertPayment(ana, subscription.id, { amount: 9.99 });

    const after = await readSubscription(ana.client, subscription.id);
    expect(after).toEqual({
      ...subscription,
      next_billing_date: "2026-03-31",
      updated_at: after?.updated_at,
    });
    expect(after?.billing_anchor_day).toBe(31);
    expect(after?.amount).toBe(9.99);
  });

  it("encadena el ancla 31: 28/02 → 31/03 → 30/04 → 31/05", async () => {
    const subscription = await activeSubscription(ana);

    for (const expected of ["2026-03-31", "2026-04-30", "2026-05-31"]) {
      await insertPayment(ana, subscription.id);
      expect((await readSubscription(ana.client, subscription.id))?.next_billing_date).toBe(expected);
    }
    expect((await paymentsOf(ana, subscription.id)).map((payment) => payment.billing_period).sort()).toEqual([
      "2026-02-28",
      "2026-03-31",
      "2026-04-30",
    ]);
  });

  it.each([
    ["monthly", "2026-02-28", "2026-03-31"],
    ["quarterly", "2026-04-30", "2026-07-31"],
    ["semiannual", "2026-07-31", "2027-01-31"],
    ["yearly", "2027-01-31", "2028-01-31"],
  ] as const)("periodicidad %s: %s → %s", async (cycle, period, expected) => {
    const subscription = await activeSubscription(ana, { cycle });
    expect(subscription.next_billing_date).toBe(period);

    // Si la renovación es futura, se paga hoy (pago anticipado).
    await insertPayment(ana, subscription.id);

    expect((await readSubscription(ana.client, subscription.id))?.next_billing_date).toBe(expected);
  });

  it("pago con descuento: guarda su importe y el precio habitual no cambia", async () => {
    const subscription = await activeSubscription(ana, { amount: 12.99 });

    const payment = await insertPayment(ana, subscription.id, { amount: 6.5, notes: "Mitad de precio" });

    expect(payment).toMatchObject({ amount: 6.5, notes: "Mitad de precio" });
    expect((await readSubscription(ana.client, subscription.id))?.amount).toBe(12.99);
  });

  it("pago anticipado (antes de la renovación): avanza exactamente un periodo", async () => {
    const startDate = addDays(today, -10);
    const subscription = await activeSubscription(ana, { startDate });
    const pending = getRenewalDate(startDate, "monthly", 1);

    const payment = await insertPayment(ana, subscription.id, { payment_date: today });

    expect(payment).toMatchObject({ billing_period: pending, payment_date: today });
    expect((await readSubscription(ana.client, subscription.id))?.next_billing_date).toBe(
      getRenewalDate(startDate, "monthly", 2),
    );
  });

  it("pago atrasado (renovación vencida hace meses): avanza un solo periodo, no hasta hoy", async () => {
    const startDate = addDays(today, -200);
    const subscription = await activeSubscription(ana, { startDate });
    const pending = getRenewalDate(startDate, "monthly", 1);

    await insertPayment(ana, subscription.id, { payment_date: today });

    const next = (await readSubscription(ana.client, subscription.id))?.next_billing_date;
    expect(next).toBe(getRenewalDate(startDate, "monthly", 2));
    expect(next).toBe(nextBillingDateAfter(pending, "monthly", getAnchorDay(startDate)));
    expect(next && next < today).toBe(true);
  });

  it("acepta como fecha de pago hoy y la fecha de inicio (límites incluidos)", async () => {
    const subscription = await activeSubscription(ana);
    await insertPayment(ana, subscription.id, { payment_date: "2026-01-31" });
    await insertPayment(ana, subscription.id, { payment_date: today });

    expect(await paymentsOf(ana, subscription.id)).toHaveLength(2);
  });

  it("unas observaciones vacías o de solo espacios se guardan como null", async () => {
    const subscription = await activeSubscription(ana);

    const payment = await insertPayment(ana, subscription.id, { notes: "   " });

    expect(payment.notes).toBeNull();
  });

  // Regresión H5 etapa 6: la BD recorta las observaciones igual que `trim()` de JS (Zod).
  // El conjunto de blancos se obtiene del propio `trim()` (U+0000–U+FFFF), no de una lista.
  const JS_WHITESPACE = Array.from({ length: 0x10000 }, (_, code) => String.fromCharCode(code))
    .filter((char) => char.trim() === "")
    .join("");

  it("observaciones de solo espacios Unicode (NBSP, U+3000…) se guardan como null, como en Zod", async () => {
    expect(JS_WHITESPACE).toContain(" ");
    expect(JS_WHITESPACE).toContain("　");
    const subscription = await activeSubscription(ana);

    const payment = await insertPayment(ana, subscription.id, { notes: JS_WHITESPACE });

    expect(payment.notes).toBeNull();
  });

  it("recorta los blancos Unicode de los extremos y conserva los interiores y los que JS no recorta", async () => {
    const notes = `${JS_WHITESPACE}\u0085Nota con　espacios​${JS_WHITESPACE}`;
    const subscription = await activeSubscription(ana);

    const payment = await insertPayment(ana, subscription.id, { notes });

    expect(payment.notes).toBe(notes.trim());
    expect(payment.notes).toBe("\u0085Nota con　espacios​");
  });
});

describe("registro: rechazos sin cambios (atomicidad)", () => {
  it("duplicado: repetir el periodo ya abonado → period_not_pending y nada cambia", async () => {
    const created = await activeSubscription(ana);
    await insertPayment(ana, created.id);
    const before = await readSubscription(ana.client, created.id);
    if (!before) throw new Error("sin suscripción");

    const { error } = await callRegisterPayment(ana.client, {
      subscriptionId: created.id,
      billingPeriod: "2026-02-28",
      amount: 9.99,
      paymentDate: "2026-03-01",
    });

    expectRpcError(error, "period_not_pending");
    await expectUnchanged(ana, before, 1);
  });

  it("duplicado: la renovación ya no puede editarse hacia un periodo pagado (trigger, etapa 9) y repetirlo no abona otro", async () => {
    const created = await activeSubscription(ana);
    await insertPayment(ana, created.id);
    const before = await readSubscription(ana.client, created.id);
    if (!before) throw new Error("sin suscripción");

    // Antes de la etapa 9 este UPDATE se aceptaba y dejaba la renovación en un periodo abonado
    // (QA-002); ahora lo rechaza el trigger subscriptions_guard_paid_periods.
    const moved = await ana.client
      .from("subscriptions")
      .update({ next_billing_date: "2026-02-28" })
      .eq("id", created.id)
      .select();
    expectRpcError(moved.error, "next_billing_already_paid");

    const { error } = await callRegisterPayment(ana.client, {
      subscriptionId: created.id,
      billingPeriod: "2026-02-28",
      amount: 9.99,
      paymentDate: "2026-03-01",
    });

    expectRpcError(error, "period_not_pending");
    await expectUnchanged(ana, before, 1);
  });

  it.each([
    ["0", 0],
    ["negativo", -1],
    ["mayor que 99.999,99", 100000],
    ["con 3 decimales", 12.345],
    ["no numérico (NaN → null)", Number.NaN],
  ])("importe %s → invalid_amount sin cambios", async (_label, amount) => {
    const before = await activeSubscription(ana);

    const { error } = await callRegisterPayment(ana.client, {
      subscriptionId: before.id,
      billingPeriod: before.next_billing_date,
      amount,
      paymentDate: "2026-03-01",
    });

    expectRpcError(error, "invalid_amount");
    await expectUnchanged(ana, before, 0);
  });

  it("fecha de pago futura (mañana en Madrid) → payment_date_in_future sin cambios", async () => {
    const before = await activeSubscription(ana);

    const { error } = await callRegisterPayment(ana.client, {
      subscriptionId: before.id,
      billingPeriod: before.next_billing_date,
      amount: 9.99,
      paymentDate: addDays(today, 1),
    });

    expectRpcError(error, "payment_date_in_future");
    await expectUnchanged(ana, before, 0);
  });

  it("fecha de pago anterior al inicio → payment_date_before_start sin cambios", async () => {
    const before = await activeSubscription(ana);

    const { error } = await callRegisterPayment(ana.client, {
      subscriptionId: before.id,
      billingPeriod: before.next_billing_date,
      amount: 9.99,
      paymentDate: "2026-01-30",
    });

    expectRpcError(error, "payment_date_before_start");
    await expectUnchanged(ana, before, 0);
  });

  it("observaciones de más de 500 caracteres → notes_too_long sin cambios", async () => {
    const before = await activeSubscription(ana);

    const { error } = await callRegisterPayment(ana.client, {
      subscriptionId: before.id,
      billingPeriod: before.next_billing_date,
      amount: 9.99,
      paymentDate: "2026-03-01",
      notes: "n".repeat(501),
    });

    expectRpcError(error, "notes_too_long");
    await expectUnchanged(ana, before, 0);
  });

  it.each([
    ["la renovación siguiente", "2026-03-31"],
    ["una renovación anterior", "2026-01-31"],
    ["una fecha fuera del calendario", "2026-02-27"],
  ])("periodo incorrecto (%s) → period_not_pending sin cambios", async (_label, billingPeriod) => {
    const before = await activeSubscription(ana);

    const { error } = await callRegisterPayment(ana.client, {
      subscriptionId: before.id,
      billingPeriod,
      amount: 9.99,
      paymentDate: "2026-03-01",
    });

    expectRpcError(error, "period_not_pending");
    await expectUnchanged(ana, before, 0);
  });

  it.each([
    ["pausada", { status: "paused" as const, cancelled_at: null }],
    ["cancelada", { status: "cancelled" as const, cancelled_at: "2026-03-01T10:00:00+00:00" }],
  ])("suscripción %s → subscription_not_active sin cambios", async (_label, patch) => {
    const created = await activeSubscription(ana);
    const update = await ana.client.from("subscriptions").update(patch).eq("id", created.id);
    expect(update.error).toBeNull();
    const before = await readSubscription(ana.client, created.id);
    if (!before) throw new Error("sin suscripción");

    const { error } = await callRegisterPayment(ana.client, {
      subscriptionId: created.id,
      billingPeriod: created.next_billing_date,
      amount: 9.99,
      paymentDate: "2026-03-01",
    });

    expectRpcError(error, "subscription_not_active");
    await expectUnchanged(ana, before, 0);
  });
});

describe("historial", () => {
  it("se conserva (con su importe histórico) tras cambiar el precio de la suscripción", async () => {
    const subscription = await activeSubscription(ana, { amount: 12.99 });
    const first = await insertPayment(ana, subscription.id);

    const update = await ana.client.from("subscriptions").update({ amount: 13.99 }).eq("id", subscription.id);
    expect(update.error).toBeNull();
    const second = await insertPayment(ana, subscription.id);

    expect(await readPayment(ana.client, first.id)).toEqual(first);
    expect(first.amount).toBe(12.99);
    expect(second.amount).toBe(13.99);
  });

  it("se conserva tras cancelar la suscripción y sigue siendo legible", async () => {
    const subscription = await activeSubscription(ana);
    const payment = await insertPayment(ana, subscription.id);

    const cancel = await ana.client
      .from("subscriptions")
      .update({ status: "cancelled", cancelled_at: new Date().toISOString() })
      .eq("id", subscription.id);
    expect(cancel.error).toBeNull();

    expect(await paymentsOf(ana, subscription.id)).toEqual([payment]);
  });

  it("una sola consulta devuelve el historial con la suscripción y su categoría actual embebidas", async () => {
    const subscription = await activeSubscription(ana);
    const payment = await insertPayment(ana, subscription.id);

    const { data, error } = await ana.client
      .from("payments")
      .select(
        "id, amount, payment_date, billing_period, notes, created_at, subscription:subscriptions(id, name, status, category:categories(id, name, color))",
      )
      .eq("user_id", ana.id)
      .eq("id", payment.id)
      .single();

    expect(error).toBeNull();
    expect(data?.subscription).toEqual({
      id: subscription.id,
      name: subscription.name,
      status: "active",
      category: null,
    });
  });

  it("una suscripción con pagos no se puede eliminar (23503) y conserva sus pagos", async () => {
    const subscription = await activeSubscription(ana);
    const payment = await insertPayment(ana, subscription.id);

    const { error } = await ana.client.from("subscriptions").delete().eq("id", subscription.id);

    expectPgError(error, PG.foreignKeyViolation);
    expect(await readPayment(ana.client, payment.id)).toEqual(payment);
  });
});

describe("modificaciones directas rechazadas (D18)", () => {
  it("insert directo en payments → 42501 sin crear filas ni avanzar la renovación", async () => {
    const before = await activeSubscription(ana);

    const { error } = await ana.client
      .from("payments")
      .insert(paymentInput(before.id, { billing_period: before.next_billing_date, payment_date: "2026-03-01" }));

    expectPgError(error, PG.insufficientPrivilege);
    await expectUnchanged(ana, before, 0);
  });

  it("update directo de un pago propio → 42501 sin cambios", async () => {
    const subscription = await activeSubscription(ana);
    const payment = await insertPayment(ana, subscription.id);

    const { error } = await ana.client.from("payments").update({ amount: 1, notes: "x" }).eq("id", payment.id);

    expectPgError(error, PG.insufficientPrivilege);
    expect(await readPayment(ana.client, payment.id)).toEqual(payment);
  });

  it("delete directo de un pago propio → 42501 sin cambios", async () => {
    const subscription = await activeSubscription(ana);
    const payment = await insertPayment(ana, subscription.id);

    const { error } = await ana.client.from("payments").delete().eq("id", payment.id);

    expectPgError(error, PG.insufficientPrivilege);
    expect(await readPayment(ana.client, payment.id)).toEqual(payment);
  });
});

describe("seguridad: otro usuario y anónimo", () => {
  it("Bruno no puede registrar un pago de una suscripción de Ana: subscription_not_found sin cambios", async () => {
    const before = await activeSubscription(ana);
    const brunoBefore = await countOwn(bruno, "payments");

    const { error } = await callRegisterPayment(bruno.client, {
      subscriptionId: before.id,
      billingPeriod: before.next_billing_date,
      amount: 9.99,
      paymentDate: "2026-03-01",
    });

    expectRpcError(error, "subscription_not_found");
    await expectUnchanged(ana, before, 0);
    expect(await countOwn(bruno, "payments")).toBe(brunoBefore);
  });

  it("Bruno no puede leer los pagos de Ana ni modificar la renovación de su suscripción", async () => {
    const subscription = await activeSubscription(ana);
    const payment = await insertPayment(ana, subscription.id);
    const before = await readSubscription(ana.client, subscription.id);
    if (!before) throw new Error("sin suscripción");

    const read = await bruno.client.from("payments").select("id").eq("id", payment.id);
    expect(read.error).toBeNull();
    expect(read.data).toEqual([]);
    const move = await bruno.client
      .from("subscriptions")
      .update({ next_billing_date: "2026-05-31" })
      .eq("id", subscription.id)
      .select();
    expect(move.error).toBeNull();
    expect(move.data).toEqual([]);

    await expectUnchanged(ana, before, 1);
  });

  it("el anónimo no puede ejecutar la función (42501) ni leer pagos", async () => {
    const before = await activeSubscription(ana);

    const { error } = await callRegisterPayment(anon, {
      subscriptionId: before.id,
      billingPeriod: before.next_billing_date,
      amount: 9.99,
      paymentDate: "2026-03-01",
    });
    expectPgError(error, PG.insufficientPrivilege);
    const read = await anon.from("payments").select("id");
    expectPgError(read.error, PG.insufficientPrivilege);

    await expectUnchanged(ana, before, 0);
  });
});
