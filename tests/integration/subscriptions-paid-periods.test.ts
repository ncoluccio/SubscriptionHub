/**
 * Etapa 9 (QA-001 a QA-003, ARCHITECTURE §12.12) contra el Supabase local de pruebas, con
 * clientes de usuarios reales (clave publicable, sin service_role):
 *
 * - Concurrencia optimista de `updateSubscription`: el UPDATE se filtra por el `updated_at`
 *   que vio el formulario (misma consulta que la Server Action). Tras un pago registrado en
 *   otra sesión, la edición obsoleta no afecta a ninguna fila y la renovación abonada no
 *   vuelve atrás; con la versión actual, la edición se guarda.
 * - Trigger `subscriptions_guard_paid_periods` por la API REST directa (saltándose la Server
 *   Action): rechaza una renovación igual o anterior a un periodo abonado y un inicio
 *   posterior a los pagos, permite lo demás y no bloquea la RPC de pagos.
 * Tras cada operación se relee el estado real de la BD.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { getAnchorDay } from "@/lib/domain/billing";

import {
  callRegisterPayment,
  createTestUser,
  deleteAllUserData,
  expectRpcError,
  insertPayment,
  insertSubscription,
  readSubscription,
  type TestUser,
  type TypedClient,
} from "./helpers/supabase";

let ana: TestUser;
let bruno: TestUser;

beforeAll(async () => {
  [ana, bruno] = await Promise.all([createTestUser("paidguard-ana"), createTestUser("paidguard-bruno")]);
});

afterAll(async () => {
  await deleteAllUserData(ana);
  await deleteAllUserData(bruno);
});

/** Mensual desde el 31/01/2026 (ancla 31) con la renovación del 28/02/2026 pendiente. */
function monthly(user: TestUser) {
  return insertSubscription(user, {
    start_date: "2026-01-31",
    billing_anchor_day: 31,
    next_billing_date: "2026-02-28",
  });
}

async function paymentCount(client: TypedClient, subscriptionId: string): Promise<number> {
  const { count, error } = await client
    .from("payments")
    .select("id", { count: "exact", head: true })
    .eq("subscription_id", subscriptionId);
  if (error) throw new Error(`No se pudieron contar los pagos: ${error.message}`);
  return count ?? 0;
}

/** El UPDATE de `updateSubscription`: por id, user_id y la versión que vio el formulario. */
function optimisticUpdate(
  user: TestUser,
  id: string,
  expectedUpdatedAt: string,
  patch: { name?: string; next_billing_date?: string },
) {
  return user.client
    .from("subscriptions")
    .update(patch)
    .eq("id", id)
    .eq("user_id", user.id)
    .eq("updated_at", expectedUpdatedAt)
    .select("id, name")
    .maybeSingle();
}

describe("concurrencia optimista al editar (QA-001)", () => {
  it("una edición obsoleta tras un pago no afecta a ninguna fila y la renovación no vuelve al periodo pagado", async () => {
    const subscription = await monthly(ana);
    // El formulario se abre con esta versión; otra sesión registra el pago del 28/02.
    await insertPayment(ana, subscription.id, { payment_date: "2026-03-01" });

    const stale = await optimisticUpdate(ana, subscription.id, subscription.updated_at, {
      name: "Obsoleta",
      next_billing_date: subscription.next_billing_date,
    });

    expect(stale.error).toBeNull();
    expect(stale.data).toBeNull();
    const stored = await readSubscription(ana.client, subscription.id);
    expect(stored).toMatchObject({ name: subscription.name, next_billing_date: "2026-03-31" });
    expect(await paymentCount(ana.client, subscription.id)).toBe(1);
  });

  it("con la versión actual (formulario reabierto) la edición se guarda sin tocar la renovación", async () => {
    const subscription = await monthly(ana);
    await insertPayment(ana, subscription.id, { payment_date: "2026-03-01" });
    const fresh = await readSubscription(ana.client, subscription.id);
    if (!fresh) throw new Error("sin suscripción");

    const saved = await optimisticUpdate(ana, subscription.id, fresh.updated_at, { name: "Renombrada" });

    expect(saved.error).toBeNull();
    expect(saved.data).toEqual({ id: subscription.id, name: "Renombrada" });
    const stored = await readSubscription(ana.client, subscription.id);
    expect(stored).toMatchObject({ name: "Renombrada", next_billing_date: "2026-03-31" });
    expect(Date.parse(stored?.updated_at ?? "")).toBeGreaterThan(Date.parse(fresh.updated_at));
  });

  it("el updated_at devuelto por PostgREST sirve tal cual como versión (formato estable)", async () => {
    const subscription = await monthly(ana);
    const listed = await ana.client.from("subscriptions").select("updated_at").eq("id", subscription.id).single();
    if (listed.error) throw new Error(listed.error.message);
    expect(listed.data.updated_at).toBe(subscription.updated_at);

    const saved = await optimisticUpdate(ana, subscription.id, listed.data.updated_at, { name: "Misma versión" });
    expect(saved.data).toEqual({ id: subscription.id, name: "Misma versión" });
  });

  it("pago y edición obsoleta simultáneos: siempre un pago y la renovación avanzada", async () => {
    const subscription = await monthly(ana);

    const [payment, edit] = await Promise.all([
      callRegisterPayment(ana.client, {
        subscriptionId: subscription.id,
        billingPeriod: "2026-02-28",
        amount: subscription.amount,
        paymentDate: "2026-03-01",
      }),
      optimisticUpdate(ana, subscription.id, subscription.updated_at, { name: "Simultánea" }),
    ]);

    expect(payment.error).toBeNull();
    expect(edit.error).toBeNull();
    const stored = await readSubscription(ana.client, subscription.id);
    expect(stored?.next_billing_date).toBe("2026-03-31");
    expect(await paymentCount(ana.client, subscription.id)).toBe(1);
    // La edición solo se aplicó si llegó antes que el pago (entonces su versión era la actual).
    expect(stored?.name).toBe(edit.data ? "Simultánea" : subscription.name);
  });

  it("Bruno no puede editar la suscripción de Ana aunque conozca su versión", async () => {
    const subscription = await monthly(ana);

    const result = await optimisticUpdate(bruno, subscription.id, subscription.updated_at, { name: "Ajena" });

    expect(result.error).toBeNull();
    expect(result.data).toBeNull();
    expect(await readSubscription(ana.client, subscription.id)).toEqual(subscription);
  });
});

describe("trigger por la API directa: renovación ya abonada (QA-002)", () => {
  it("rechaza volver al periodo abonado o a uno anterior; permite uno posterior; la RPC sigue funcionando", async () => {
    const subscription = await monthly(ana);
    await insertPayment(ana, subscription.id, { payment_date: "2026-03-01" });
    const before = await readSubscription(ana.client, subscription.id);

    for (const date of ["2026-02-28", "2026-01-31"]) {
      const { error } = await ana.client
        .from("subscriptions")
        .update({ next_billing_date: date })
        .eq("id", subscription.id)
        .select();
      expectRpcError(error, "next_billing_already_paid");
    }
    expect(await readSubscription(ana.client, subscription.id)).toEqual(before);

    const later = await ana.client
      .from("subscriptions")
      .update({ next_billing_date: "2026-04-30" })
      .eq("id", subscription.id)
      .select("next_billing_date")
      .single();
    expect(later.error).toBeNull();
    expect(later.data).toEqual({ next_billing_date: "2026-04-30" });

    const paid = await callRegisterPayment(ana.client, {
      subscriptionId: subscription.id,
      billingPeriod: "2026-04-30",
      amount: subscription.amount,
      paymentDate: "2026-04-30",
    });
    expect(paid.error).toBeNull();
    expect(paid.data?.next_billing_date).toBe("2026-05-31");
    expect(await paymentCount(ana.client, subscription.id)).toBe(2);
  });

  it("reactivar con una renovación ya abonada se rechaza", async () => {
    const subscription = await monthly(ana);
    await insertPayment(ana, subscription.id, { payment_date: "2026-03-01" });
    const paused = await ana.client
      .from("subscriptions")
      .update({ status: "paused" })
      .eq("id", subscription.id)
      .select()
      .single();
    if (paused.error) throw new Error(paused.error.message);

    const { error } = await ana.client
      .from("subscriptions")
      .update({ status: "active", cancelled_at: null, next_billing_date: "2026-02-28" })
      .eq("id", subscription.id)
      .select();

    expectRpcError(error, "next_billing_already_paid");
    expect(await readSubscription(ana.client, subscription.id)).toEqual(paused.data);
  });

  it("sin pagos, la renovación se puede mover libremente (dentro de D5)", async () => {
    const subscription = await monthly(ana);

    const { data, error } = await ana.client
      .from("subscriptions")
      .update({ next_billing_date: "2026-03-31" })
      .eq("id", subscription.id)
      .select("next_billing_date")
      .single();

    expect(error).toBeNull();
    expect(data).toEqual({ next_billing_date: "2026-03-31" });
  });
});

describe("trigger por la API directa: inicio posterior a los pagos (QA-003)", () => {
  it("rechaza un inicio posterior al primer pago o igual a un periodo abonado; permite adelantarlo", async () => {
    const subscription = await monthly(ana);
    await insertPayment(ana, subscription.id, { payment_date: "2026-03-01" });
    const before = await readSubscription(ana.client, subscription.id);
    if (!before) throw new Error("sin suscripción");

    for (const startDate of ["2026-03-05", "2026-02-28"]) {
      const anchor = getAnchorDay(startDate);
      const { error } = await ana.client
        .from("subscriptions")
        .update({
          start_date: startDate,
          billing_anchor_day: anchor,
          next_billing_date: `2026-06-${String(anchor).padStart(2, "0")}`,
        })
        .eq("id", subscription.id)
        .select();
      expectRpcError(error, "start_date_after_payments");
    }
    expect(await readSubscription(ana.client, subscription.id)).toEqual(before);

    const earlier = await ana.client
      .from("subscriptions")
      .update({ start_date: "2026-01-15", billing_anchor_day: 15, next_billing_date: "2026-04-15" })
      .eq("id", subscription.id)
      .select("start_date, next_billing_date")
      .single();
    expect(earlier.error).toBeNull();
    expect(earlier.data).toEqual({ start_date: "2026-01-15", next_billing_date: "2026-04-15" });
  });

  it("editar el nombre o el importe de una suscripción con pagos no se bloquea", async () => {
    const subscription = await monthly(ana);
    await insertPayment(ana, subscription.id, { payment_date: "2026-03-01" });

    const { data, error } = await ana.client
      .from("subscriptions")
      .update({ name: "Con pagos", amount: 15 })
      .eq("id", subscription.id)
      .select("name, amount")
      .single();

    expect(error).toBeNull();
    expect(data).toEqual({ name: "Con pagos", amount: 15 });
  });
});
