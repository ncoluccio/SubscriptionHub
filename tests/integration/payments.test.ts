/**
 * Integridad de datos: pagos (D3, D7).
 * Contra el Supabase local de pruebas, con clientes de usuarios reales.
 */
import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  countOwn,
  createTestUser,
  deleteAllUserData,
  expectPgError,
  insertPayment,
  insertSubscription,
  paymentInput,
  PG,
  readById,
  type TestUser,
} from "./helpers/supabase";

let ana: TestUser;

beforeAll(async () => {
  ana = await createTestUser("payments-ana");
});

afterAll(async () => {
  await deleteAllUserData(ana);
});

describe("payments: creación", () => {
  it("crea un pago válido con user_id de la sesión e importe propio", async () => {
    const subscription = await insertSubscription(ana, { amount: 9.99 });

    const { data, error } = await ana.client
      .from("payments")
      .insert(paymentInput(subscription.id, { amount: 7.5, notes: "Precio promocional" }))
      .select()
      .single();

    expect(error).toBeNull();
    expect(await readById(ana.client, "payments", data?.id ?? "")).toMatchObject({
      user_id: ana.id,
      subscription_id: subscription.id,
      amount: 7.5,
      payment_date: "2026-01-31",
      billing_period: "2026-01-31",
      notes: "Precio promocional",
    });
  });

  it("rechaza un pago duplicado de la misma renovación", async () => {
    const subscription = await insertSubscription(ana);
    await insertPayment(ana, subscription.id, { billing_period: "2026-01-31" });

    const { error } = await ana.client
      .from("payments")
      .insert(paymentInput(subscription.id, { billing_period: "2026-01-31", payment_date: "2026-02-01" }));

    expectPgError(error, PG.uniqueViolation);
    const { data } = await ana.client.from("payments").select("id").eq("subscription_id", subscription.id);
    expect(data).toHaveLength(1);
  });

  it("permite pagos de renovaciones distintas de la misma suscripción", async () => {
    const subscription = await insertSubscription(ana);
    await insertPayment(ana, subscription.id, { billing_period: "2026-01-31" });

    const { error } = await ana.client
      .from("payments")
      .insert(paymentInput(subscription.id, { billing_period: "2026-02-28", payment_date: "2026-02-28" }));

    expect(error).toBeNull();
    const { data } = await ana.client.from("payments").select("id").eq("subscription_id", subscription.id);
    expect(data).toHaveLength(2);
  });

  it.each([0, -5, 100000])("rechaza el importe %d", async (amount) => {
    const subscription = await insertSubscription(ana);

    const { error } = await ana.client.from("payments").insert(paymentInput(subscription.id, { amount }));

    expectPgError(error, PG.checkViolation);
    const { data } = await ana.client.from("payments").select("id").eq("subscription_id", subscription.id);
    expect(data).toEqual([]);
  });

  it("rechaza notas de más de 500 caracteres", async () => {
    const subscription = await insertSubscription(ana);

    const { error } = await ana.client
      .from("payments")
      .insert(paymentInput(subscription.id, { notes: "n".repeat(501) }));

    expectPgError(error, PG.checkViolation);
    const { data } = await ana.client.from("payments").select("id").eq("subscription_id", subscription.id);
    expect(data).toEqual([]);
  });

  it("rechaza un pago de una suscripción inexistente", async () => {
    const before = await countOwn(ana, "payments");

    const { error } = await ana.client.from("payments").insert(paymentInput(randomUUID()));

    expectPgError(error, PG.insufficientPrivilege);
    expect(await countOwn(ana, "payments")).toBe(before);
  });
});
