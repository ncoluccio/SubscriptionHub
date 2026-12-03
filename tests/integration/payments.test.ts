/**
 * Integridad de datos: pagos (D3, D7) contra el Supabase local de pruebas, con clientes de
 * usuarios reales.
 *
 * Desde la etapa 6 (D17, D18) los pagos solo se registran con la función
 * `register_subscription_payment` y `authenticated` no puede escribir en `payments`: las
 * comprobaciones de la etapa 2 (creación, duplicado, importe, notas, suscripción
 * inexistente) se hacen ahora a través de la función, y las escrituras directas se
 * rechazan con 42501. Los casos completos de la etapa 6 están en
 * `payments-management.test.ts`.
 */
import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  callRegisterPayment,
  countOwn,
  createTestUser,
  deleteAllUserData,
  expectPgError,
  expectRpcError,
  insertPayment,
  insertSubscription,
  paymentInput,
  PG,
  readById,
  readSubscription,
  type TestUser,
} from "./helpers/supabase";

let ana: TestUser;

beforeAll(async () => {
  ana = await createTestUser("payments-ana");
});

afterAll(async () => {
  await deleteAllUserData(ana);
});

async function paymentsOf(subscriptionId: string) {
  const { data, error } = await ana.client.from("payments").select("id").eq("subscription_id", subscriptionId);
  if (error) throw new Error(`No se pudieron leer los pagos: ${error.message}`);
  return data;
}

describe("payments: creación (con register_subscription_payment)", () => {
  it("crea un pago válido con user_id de la sesión e importe propio", async () => {
    const subscription = await insertSubscription(ana, { amount: 9.99 });

    const { data, error } = await callRegisterPayment(ana.client, {
      subscriptionId: subscription.id,
      billingPeriod: "2026-02-28",
      amount: 7.5,
      paymentDate: "2026-02-28",
      notes: "Precio promocional",
    });

    expect(error).toBeNull();
    expect(await readById(ana.client, "payments", data?.payment_id ?? "")).toMatchObject({
      user_id: ana.id,
      subscription_id: subscription.id,
      amount: 7.5,
      payment_date: "2026-02-28",
      billing_period: "2026-02-28",
      notes: "Precio promocional",
    });
  });

  it("rechaza un pago duplicado de la misma renovación", async () => {
    const subscription = await insertSubscription(ana);
    await insertPayment(ana, subscription.id, { billing_period: "2026-02-28" });

    const { error } = await callRegisterPayment(ana.client, {
      subscriptionId: subscription.id,
      billingPeriod: "2026-02-28",
      amount: 9.99,
      paymentDate: "2026-03-01",
    });

    expectRpcError(error, "period_not_pending");
    expect(await paymentsOf(subscription.id)).toHaveLength(1);
  });

  it("permite pagos de renovaciones distintas (consecutivas) de la misma suscripción", async () => {
    const subscription = await insertSubscription(ana);
    await insertPayment(ana, subscription.id);
    await insertPayment(ana, subscription.id);

    expect(await paymentsOf(subscription.id)).toHaveLength(2);
    expect((await readSubscription(ana.client, subscription.id))?.next_billing_date).toBe("2026-04-30");
  });

  it.each([0, -5, 100000])("rechaza el importe %d", async (amount) => {
    const subscription = await insertSubscription(ana);

    const { error } = await callRegisterPayment(ana.client, {
      subscriptionId: subscription.id,
      billingPeriod: "2026-02-28",
      amount,
      paymentDate: "2026-02-28",
    });

    expectRpcError(error, "invalid_amount");
    expect(await paymentsOf(subscription.id)).toEqual([]);
  });

  it("rechaza notas de más de 500 caracteres", async () => {
    const subscription = await insertSubscription(ana);

    const { error } = await callRegisterPayment(ana.client, {
      subscriptionId: subscription.id,
      billingPeriod: "2026-02-28",
      amount: 9.99,
      paymentDate: "2026-02-28",
      notes: "n".repeat(501),
    });

    expectRpcError(error, "notes_too_long");
    expect(await paymentsOf(subscription.id)).toEqual([]);
  });

  it("rechaza un pago de una suscripción inexistente", async () => {
    const before = await countOwn(ana, "payments");

    const { error } = await callRegisterPayment(ana.client, {
      subscriptionId: randomUUID(),
      billingPeriod: "2026-02-28",
      amount: 9.99,
      paymentDate: "2026-02-28",
    });

    expectRpcError(error, "subscription_not_found");
    expect(await countOwn(ana, "payments")).toBe(before);
  });
});

describe("payments: escritura directa rechazada (D18)", () => {
  it("un insert directo, aunque sea válido y propio, se rechaza con 42501", async () => {
    const subscription = await insertSubscription(ana);
    const before = await countOwn(ana, "payments");

    const { error } = await ana.client
      .from("payments")
      .insert(paymentInput(subscription.id, { billing_period: "2026-02-28", payment_date: "2026-02-28" }));

    expectPgError(error, PG.insufficientPrivilege);
    expect(await countOwn(ana, "payments")).toBe(before);
    expect((await readSubscription(ana.client, subscription.id))?.next_billing_date).toBe("2026-02-28");
  });
});
