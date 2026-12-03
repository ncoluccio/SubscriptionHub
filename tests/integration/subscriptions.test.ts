/**
 * Integridad de datos: suscripciones (D1, D2, D3, D4, D5, D6, RN-09).
 * Contra el Supabase local de pruebas, con clientes de usuarios reales.
 */
import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { TablesInsert } from "@/types/database";

import {
  countOwn,
  createTestUser,
  deleteAllUserData,
  expectPgError,
  insertCategory,
  insertPayment,
  insertSubscription,
  PG,
  readById,
  readPayment,
  readSubscription,
  subscriptionInput,
  type TestUser,
  unique,
} from "./helpers/supabase";

let ana: TestUser;

beforeAll(async () => {
  ana = await createTestUser("subscriptions-ana");
});

afterAll(async () => {
  await deleteAllUserData(ana);
});

/** Intenta insertar y comprueba que la BD rechaza con `code` sin crear la fila. */
async function expectInsertRejected(overrides: Partial<TablesInsert<"subscriptions">>, code: string) {
  const input = subscriptionInput(overrides);
  const { error } = await ana.client.from("subscriptions").insert(input);
  expectPgError(error, code);
  const { data } = await ana.client.from("subscriptions").select("id").eq("name", input.name);
  expect(data).toEqual([]);
}

describe("subscriptions: creación válida", () => {
  it("crea una suscripción con valores por defecto (EUR, active) y user_id de la sesión", async () => {
    const category = await insertCategory(ana);
    const input = subscriptionInput({
      category_id: category.id,
      description: "Plan familiar",
      website_url: "https://www.example.com/plan?x=1",
    });

    const { data, error } = await ana.client.from("subscriptions").insert(input).select().single();

    expect(error).toBeNull();
    expect(await readById(ana.client, "subscriptions", data?.id ?? "")).toMatchObject({
      user_id: ana.id,
      category_id: category.id,
      amount: 9.99,
      currency: "EUR",
      status: "active",
      cancelled_at: null,
      billing_anchor_day: 31,
      next_billing_date: "2026-02-28",
    });
  });

  it.each([
    ["monthly", "2026-01-31", 31, "2026-04-30"],
    ["quarterly", "2025-11-30", 30, "2026-02-28"],
    ["semiannual", "2025-10-31", 31, "2026-04-30"],
    ["yearly", "2024-02-29", 29, "2026-02-28"],
    ["monthly", "2028-01-31", 31, "2028-02-29"],
    ["monthly", "2026-01-31", 31, "2026-03-31"],
    ["yearly", "2026-12-20", 20, "2026-12-20"],
  ] as const)(
    "acepta %s desde %s con ancla %i y próxima renovación %s (fin de mes y bisiesto)",
    async (billingCycle, startDate, anchor, next) => {
      const { error } = await ana.client.from("subscriptions").insert(
        subscriptionInput({
          billing_cycle: billingCycle,
          start_date: startDate,
          billing_anchor_day: anchor,
          next_billing_date: next,
        }),
      );

      expect(error).toBeNull();
    },
  );

  it("acepta el importe máximo 99.999,99 y el mínimo 0,01", async () => {
    const max = await insertSubscription(ana, { amount: 99999.99 });
    const min = await insertSubscription(ana, { amount: 0.01 });

    expect((await readSubscription(ana.client, max.id))?.amount).toBe(99999.99);
    expect((await readSubscription(ana.client, min.id))?.amount).toBe(0.01);
  });
});

describe("subscriptions: restricciones", () => {
  it.each([0, -1, -0.01, 100000])("rechaza el importe %d", async (amount) => {
    await expectInsertRejected({ amount }, PG.checkViolation);
  });

  // Etapa 5: `currency` ya no es insertable por `authenticated` (privilegios de columna):
  // cualquier valor, también "USD", se rechaza con 42501 antes de la check (RN-13).
  it("rechaza una moneda distinta de EUR", async () => {
    await expectInsertRejected({ currency: "USD" }, PG.insufficientPrivilege);
  });

  it.each([
    ["estado", { status: "deleted" }],
    ["estado", { status: "ACTIVE" }],
    ["periodicidad", { billing_cycle: "weekly" }],
    ["periodicidad", { billing_cycle: "annual" }],
  ])("rechaza un valor de %s inexistente (%j)", async (_label, invalid) => {
    const name = unique("Enum inválido");
    const before = await countOwn(ana, "subscriptions");

    const { error } = await ana.loose.from("subscriptions").insert({ ...subscriptionInput({ name }), ...invalid });

    expectPgError(error, PG.invalidTextRepresentation);
    expect(await countOwn(ana, "subscriptions")).toBe(before);
  });

  it.each([
    ["vacío", ""],
    ["solo espacios", "   "],
    ["de 101 caracteres", "x".repeat(101)],
  ])("rechaza un nombre %s", async (_label, name) => {
    const before = await countOwn(ana, "subscriptions");

    const { error } = await ana.client.from("subscriptions").insert(subscriptionInput({ name }));

    expectPgError(error, PG.checkViolation);
    expect(await countOwn(ana, "subscriptions")).toBe(before);
  });

  it("rechaza una descripción de más de 500 caracteres y acepta 500", async () => {
    await expectInsertRejected({ description: "d".repeat(501) }, PG.checkViolation);
    const ok = await insertSubscription(ana, { description: "d".repeat(500) });
    expect(ok.description).toHaveLength(500);
  });

  it.each([
    "ftp://example.com",
    "javascript:alert(1)",
    "www.example.com",
    "https://",
    "https://exa mple.com",
    `https://example.com/${"a".repeat(2030)}`,
  ])("rechaza la URL de sitio web %j", async (websiteUrl) => {
    await expectInsertRejected({ website_url: websiteUrl }, PG.checkViolation);
  });

  it("acepta URLs http y https", async () => {
    const http = await insertSubscription(ana, { website_url: "http://example.com" });
    const https = await insertSubscription(ana, { website_url: "HTTPS://Example.com/a/b" });
    expect([http.website_url, https.website_url]).toEqual(["http://example.com", "HTTPS://Example.com/a/b"]);
  });

  it("rechaza un estado cancelado sin cancelled_at y uno activo con cancelled_at (RN-09)", async () => {
    await expectInsertRejected({ status: "cancelled", cancelled_at: null }, PG.checkViolation);
    await expectInsertRejected({ status: "active", cancelled_at: "2026-02-01T10:00:00Z" }, PG.checkViolation);
    await expectInsertRejected({ status: "paused", cancelled_at: "2026-02-01T10:00:00Z" }, PG.checkViolation);
  });

  it("acepta cancelar con cancelled_at y reactivar limpiándolo (RN-09)", async () => {
    const subscription = await insertSubscription(ana);

    const cancel = await ana.client
      .from("subscriptions")
      .update({ status: "cancelled", cancelled_at: "2026-02-01T10:00:00Z" })
      .eq("id", subscription.id);
    expect(cancel.error).toBeNull();
    expect(await readById(ana.client, "subscriptions", subscription.id)).toMatchObject({ status: "cancelled" });

    const reactivate = await ana.client
      .from("subscriptions")
      .update({ status: "active", cancelled_at: null })
      .eq("id", subscription.id);
    expect(reactivate.error).toBeNull();
    expect(await readById(ana.client, "subscriptions", subscription.id)).toMatchObject({
      status: "active",
      cancelled_at: null,
    });
  });

  it.each([
    ["ancla distinta del día de inicio", { billing_anchor_day: 30 }],
    ["ancla fuera de rango", { start_date: "2026-01-31", billing_anchor_day: 32 }],
    ["próxima renovación anterior al inicio", { next_billing_date: "2025-12-31" }],
    ["día de renovación que no es el ancla", { next_billing_date: "2026-03-30" }],
    ["día ajustado sin que el mes sea más corto", { next_billing_date: "2026-03-28" }],
    ["fin de febrero mal ajustado", { next_billing_date: "2026-02-27" }],
    ["renovación fuera del calendario trimestral", { billing_cycle: "quarterly", next_billing_date: "2026-02-28" }],
    ["renovación fuera del calendario anual", { billing_cycle: "yearly", next_billing_date: "2026-07-31" }],
  ] as const)("rechaza la próxima renovación incoherente: %s (D5)", async (_label, overrides) => {
    await expectInsertRejected(overrides, PG.checkViolation);
  });

  it("rechaza una categoría inexistente", async () => {
    await expectInsertRejected({ category_id: randomUUID() }, PG.insufficientPrivilege);
  });

  it("rechaza una fecha inválida", async () => {
    await expectInsertRejected({ start_date: "2026-02-30" }, "22008");
  });
});

describe("subscriptions: precio y pagos (D3, D7)", () => {
  it("conserva el importe histórico de los pagos al cambiar el precio de la suscripción", async () => {
    const subscription = await insertSubscription(ana, { amount: 9.99 });
    const payment = await insertPayment(ana, subscription.id, { amount: 9.99 });

    const update = await ana.client.from("subscriptions").update({ amount: 12.99 }).eq("id", subscription.id);

    expect(update.error).toBeNull();
    expect((await readSubscription(ana.client, subscription.id))?.amount).toBe(12.99);
    expect((await readPayment(ana.client, payment.id))?.amount).toBe(9.99);
  });

  it("rechaza eliminar una suscripción con pagos y conserva suscripción y pagos", async () => {
    const subscription = await insertSubscription(ana);
    const payment = await insertPayment(ana, subscription.id);

    const { error } = await ana.client.from("subscriptions").delete().eq("id", subscription.id);

    expectPgError(error, PG.foreignKeyViolation);
    expect(await readById(ana.client, "subscriptions", subscription.id)).not.toBeNull();
    expect(await readById(ana.client, "payments", payment.id)).not.toBeNull();
  });

  // Etapa 6 (D18): los pagos no se pueden eliminar, así que una suscripción con pagos ya no
  // se puede eliminar "tras eliminar sus pagos": solo se puede cancelar.
  it("no permite eliminar los pagos (42501) y la suscripción con pagos sigue sin poder eliminarse", async () => {
    const subscription = await insertSubscription(ana);
    const payment = await insertPayment(ana, subscription.id);
    const deletePayments = await ana.client.from("payments").delete().eq("subscription_id", subscription.id);
    expectPgError(deletePayments.error, PG.insufficientPrivilege);

    const { error } = await ana.client.from("subscriptions").delete().eq("id", subscription.id);

    expectPgError(error, PG.foreignKeyViolation);
    expect(await readById(ana.client, "subscriptions", subscription.id)).not.toBeNull();
    expect(await readById(ana.client, "payments", payment.id)).not.toBeNull();
  });

  it("permite eliminar una suscripción sin pagos", async () => {
    const subscription = await insertSubscription(ana);

    const { error } = await ana.client.from("subscriptions").delete().eq("id", subscription.id);

    expect(error).toBeNull();
    expect(await readById(ana.client, "subscriptions", subscription.id)).toBeNull();
  });
});

describe("subscriptions: updated_at", () => {
  it("actualiza updated_at en cada modificación y conserva created_at", async () => {
    const subscription = await insertSubscription(ana);
    expect(subscription.updated_at).toBe(subscription.created_at);

    const { error } = await ana.client.from("subscriptions").update({ status: "paused" }).eq("id", subscription.id);

    expect(error).toBeNull();
    const stored = await readSubscription(ana.client, subscription.id);
    expect(stored).toMatchObject({ status: "paused", created_at: subscription.created_at });
    expect(Date.parse(stored?.updated_at ?? "")).toBeGreaterThan(Date.parse(subscription.updated_at));
  });

  // Etapa 5: `updated_at` ya no es modificable por `authenticated` (privilegios de columna):
  // enviarlo rechaza toda la sentencia con 42501 (antes se ignoraba por el trigger).
  it("rechaza un updated_at enviado por el cliente (42501) sin cambiar la fila", async () => {
    const subscription = await insertSubscription(ana);

    const { error } = await ana.client
      .from("subscriptions")
      .update({ status: "paused", updated_at: "2000-01-01T00:00:00Z" })
      .eq("id", subscription.id);

    expectPgError(error, PG.insufficientPrivilege);
    expect(await readSubscription(ana.client, subscription.id)).toEqual(subscription);
  });
});
