/**
 * Tests añadidos por Testing (etapa 2, iteración 1): ataques adicionales vía API
 * (upsert sobre ids ajenos, embebidos y filtros `or`) y casos límite de D5 que la
 * suite de Develop no cubría. Mismas reglas: clientes reales, relectura del estado.
 *
 * Etapa 6 (Testing, iteración 1): los pagos ya no se pueden borrar (D18, `delete` → 42501)
 * ni se puede borrar una suscripción con pagos o una categoría en uso, así que la limpieza
 * de cada test usa `deleteDeletableUserData` (lo demás lo borra en cascada la limpieza de
 * cuentas del globalSetup) y cada test crea su propia categoría, suscripción y pago.
 * `insertPayment` registra el pago con la RPC, que avanza `next_billing_date` y cambia
 * `updated_at`: la suscripción de referencia se relee después del pago.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { Tables } from "@/types/database";

import {
  createTestUser,
  deleteAllUserData,
  deleteDeletableUserData,
  expectPgError,
  insertCategory,
  insertPayment,
  insertSubscription,
  PG,
  readById,
  readSubscription,
  subscriptionInput,
  type TestUser,
  unique,
} from "./helpers/supabase";

let ana: TestUser;
let bruno: TestUser;

let anaCategory: Tables<"categories">;
let anaSubscription: Tables<"subscriptions">;
let anaPayment: Tables<"payments">;
let brunoSubscription: Tables<"subscriptions">;

beforeAll(async () => {
  ana = await createTestUser("adv-ana");
  bruno = await createTestUser("adv-bruno");
});

beforeEach(async () => {
  for (const user of [ana, bruno]) await deleteDeletableUserData(user);
  anaCategory = await insertCategory(ana);
  const created = await insertSubscription(ana, { category_id: anaCategory.id });
  anaPayment = await insertPayment(ana, created.id, { amount: 12.99 });
  // El pago avanza next_billing_date y updated_at: se compara con la fila releída.
  const reread = await readSubscription(ana.client, created.id);
  if (!reread) throw new Error("No se pudo releer la suscripción de Ana tras el pago");
  anaSubscription = reread;
  brunoSubscription = await insertSubscription(bruno);
});

afterAll(async () => {
  await deleteAllUserData(ana);
  await deleteAllUserData(bruno);
});

describe("upsert sobre registros ajenos", () => {
  it("Bruno no puede sobrescribir con upsert (merge) una categoría de Ana", async () => {
    const { error } = await bruno.client
      .from("categories")
      .upsert({ id: anaCategory.id, name: unique("Upsert"), color: "#000000" })
      .select();

    expectPgError(error, PG.insufficientPrivilege);
    expect(await readById(ana.client, "categories", anaCategory.id)).toEqual(anaCategory);
  });

  it("Bruno no puede sobrescribir con upsert una categoría de Ana aunque envíe su user_id", async () => {
    const { error } = await bruno.client
      .from("categories")
      .upsert({ id: anaCategory.id, user_id: ana.id, name: unique("Upsert"), color: "#000000" })
      .select();

    expectPgError(error, PG.insufficientPrivilege);
    expect(await readById(ana.client, "categories", anaCategory.id)).toEqual(anaCategory);
  });

  // Desde H4 (issue #12) `authenticated` no tiene INSERT de la columna `id` en categories:
  // el upsert se rechaza entero con 42501 (antes respondía 200 con `[]`).
  it("un upsert con ignoreDuplicates sobre una categoría de Ana se rechaza (42501) y no crea ni modifica nada", async () => {
    const name = unique("Ignorada");
    const { data, error } = await bruno.client
      .from("categories")
      .upsert({ id: anaCategory.id, name, color: "#000000" }, { ignoreDuplicates: true })
      .select();

    expectPgError(error, PG.insufficientPrivilege);
    expect(data).toBeNull();
    expect(await readById(ana.client, "categories", anaCategory.id)).toEqual(anaCategory);
    expect(await readById(bruno.client, "categories", anaCategory.id)).toBeNull();
    const { data: created, error: readError } = await bruno.client.from("categories").select("id").eq("name", name);
    expect(readError).toBeNull();
    expect(created).toEqual([]);
  });

  it("Bruno no puede sobrescribir con upsert un pago de Ana apuntándolo a su suscripción", async () => {
    const { error } = await bruno.client
      .from("payments")
      .upsert({
        id: anaPayment.id,
        subscription_id: brunoSubscription.id,
        amount: 1,
        payment_date: "2026-01-31",
        billing_period: "2031-01-31",
      })
      .select();

    expectPgError(error, PG.insufficientPrivilege);
    expect(await readById(ana.client, "payments", anaPayment.id)).toEqual(anaPayment);
  });

  it("Bruno no puede sobrescribir con upsert una suscripción de Ana", async () => {
    const { error } = await bruno.client
      .from("subscriptions")
      .upsert({ ...subscriptionInput({ amount: 0.01 }), id: anaSubscription.id })
      .select();

    expectPgError(error, PG.insufficientPrivilege);
    expect(await readById(ana.client, "subscriptions", anaSubscription.id)).toEqual(anaSubscription);
  });
});

describe("lecturas indirectas de datos ajenos", () => {
  it("un select embebido (categoría → suscripciones → pagos) solo devuelve datos propios", async () => {
    const { data, error } = await bruno.client.from("categories").select("id, user_id, subscriptions(id, user_id)");
    const subs = await bruno.client.from("subscriptions").select("id, user_id, payments(id, user_id)");

    expect(error).toBeNull();
    expect(subs.error).toBeNull();
    for (const category of data ?? []) {
      expect(category.user_id).toBe(bruno.id);
      expect(category.subscriptions.every((subscription) => subscription.user_id === bruno.id)).toBe(true);
    }
    for (const subscription of subs.data ?? []) {
      expect(subscription.user_id).toBe(bruno.id);
      expect(subscription.payments.every((payment) => payment.user_id === bruno.id)).toBe(true);
    }
    expect(subs.data?.some((subscription) => subscription.id === anaSubscription.id)).toBe(false);
  });

  it("un filtro `or` que incluye el user_id de Ana solo devuelve filas propias", async () => {
    for (const table of ["categories", "subscriptions", "payments"] as const) {
      const { data, error } = await bruno.client
        .from(table)
        .select("id, user_id")
        .or(`user_id.eq.${ana.id},user_id.neq.${ana.id}`);

      expect(error).toBeNull();
      expect(data?.every((row) => row.user_id === bruno.id)).toBe(true);
    }
  });
});

describe("casos límite de D5 (fin de mes, bisiesto, fin de año)", () => {
  it.each([
    ["anual desde 29/02 a 28/02 de año no bisiesto", "yearly", "2024-02-29", 29, "2025-02-28"],
    ["anual desde 29/02 a 29/02 de año bisiesto", "yearly", "2024-02-29", 29, "2028-02-29"],
    ["ancla 30 en febrero de año bisiesto", "monthly", "2028-01-30", 30, "2028-02-29"],
    ["ancla 30 en marzo", "monthly", "2026-01-30", 30, "2026-03-30"],
    ["ancla 31 en junio (semestral)", "semiannual", "2025-12-31", 31, "2026-06-30"],
    ["fin de año mensual (31/12 → 31/01)", "monthly", "2025-12-31", 31, "2026-01-31"],
    ["fin de año trimestral (31/12 → 31/03)", "quarterly", "2025-12-31", 31, "2026-03-31"],
    ["fin de año anual (31/12 → 31/12)", "yearly", "2025-12-31", 31, "2026-12-31"],
  ] as const)("acepta %s", async (_label, billingCycle, startDate, anchor, next) => {
    const name = unique("D5 válida");

    const { error } = await ana.client.from("subscriptions").insert(
      subscriptionInput({
        name,
        billing_cycle: billingCycle,
        start_date: startDate,
        billing_anchor_day: anchor,
        next_billing_date: next,
      }),
    );

    expect(error).toBeNull();
    const { data } = await ana.client.from("subscriptions").select("next_billing_date").eq("name", name);
    expect(data).toEqual([{ next_billing_date: next }]);
  });

  it.each([
    ["anual desde 29/02 a 28/02 de año bisiesto", "yearly", "2024-02-29", 29, "2028-02-28"],
    ["anual desde 29/02 a 01/03", "yearly", "2024-02-29", 29, "2025-03-01"],
    ["ancla 31 a 28/02 de año bisiesto", "monthly", "2028-01-31", 31, "2028-02-28"],
    ["ancla 30 a 31/03", "monthly", "2026-01-30", 30, "2026-03-31"],
    ["trimestral desde 31/12 a 28/02", "quarterly", "2025-12-31", 31, "2026-02-28"],
    ["anual desde 31/12 a 31/01", "yearly", "2025-12-31", 31, "2027-01-31"],
    ["próxima renovación anterior al inicio en el mismo mes", "monthly", "2026-12-20", 20, "2026-11-20"],
    ["ancla 0", "monthly", "2026-12-20", 0, "2026-12-20"],
  ] as const)("rechaza %s", async (_label, billingCycle, startDate, anchor, next) => {
    const name = unique("D5 inválida");

    const { error } = await ana.client.from("subscriptions").insert(
      subscriptionInput({
        name,
        billing_cycle: billingCycle,
        start_date: startDate,
        billing_anchor_day: anchor,
        next_billing_date: next,
      }),
    );

    expectPgError(error, PG.checkViolation);
    const { data } = await ana.client.from("subscriptions").select("id").eq("name", name);
    expect(data).toEqual([]);
  });
});
