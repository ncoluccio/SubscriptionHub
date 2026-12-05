/**
 * Datos de demostración de producción (`supabase/demo/seed-demo.sql`, etapa 10) contra el
 * Supabase LOCAL de pruebas, ejecutados como `postgres` con psql (igual que lo hará el usuario
 * en producción, `helpers/demo-seed.ts`).
 *
 * El script se ejecuta DOS veces sobre una cuenta de la suite (confirmada y sin
 * suscripciones, con una categoría predeterminada borrada a propósito):
 * - 1.ª ejecución: crea los datos (estado «creado») y solo añade la categoría que faltaba.
 * - 2.ª ejecución: no crea ni modifica nada (estado «omitido»).
 * Después se comprueban, con la sesión real del usuario (RLS) y el código del dashboard
 * (`loadDashboardData` + `buildDashboardModel`), las invariantes del modelo y que el
 * dashboard tiene pagos en los últimos 6 meses, renovaciones próximas y vencidas. Otra cuenta
 * con datos propios (y el resto de la base de datos) no cambia. También se comprueban los
 * fallos explícitos: sin email, email inexistente y cuenta sin confirmar, y que con la forma
 * recomendada (`set local` en una transacción) el email no queda fijado en la sesión (H3).
 *
 * "Hoy" es el real en Europe/Madrid (el mismo que usa el script).
 */
import { readFileSync } from "node:fs";

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { buildDashboardModel, type DashboardModel } from "@/features/dashboard/model";
import { loadDashboardData } from "@/features/dashboard/queries";
import { BILLING_CYCLES, SUBSCRIPTION_STATUSES, getRenewalDate, type BillingCycle } from "@/lib/domain/billing";
import { addDays, compareIsoDates, todayInMadrid } from "@/lib/domain/dates";
import type { Tables } from "@/types/database";

import {
  DEMO_EMAIL_SETTING,
  DEMO_SEED_SCRIPT_PATH,
  buildDemoEmailStatement,
  runDemoSeed,
  runLocalPsqlSession,
  type DemoSeedOutcome,
  type DemoSeedResult,
} from "./helpers/demo-seed";
import {
  createAnonClient,
  createTestUser,
  deleteAllUserData,
  insertCategory,
  insertSubscription,
  newTestPassword,
  newTestUserEmail,
  testEnv,
  type TestUser,
} from "./helpers/supabase";
import { runLocalSupabaseQuery } from "./helpers/test-users-cleanup";

vi.mock("@/lib/supabase/server", () => ({
  createClient: () => Promise.reject(new Error("no se usa en estos tests")),
}));

const today = todayInMadrid();

/** Categorías que usa el script (todas son predeterminadas, D16). */
const DEMO_CATEGORY_NAMES = [
  "Entretenimiento",
  "Música",
  "Inteligencia artificial",
  "Productividad",
  "Software",
  "Almacenamiento",
  "Gaming",
] as const;

interface AccountData {
  categories: Tables<"categories">[];
  subscriptions: Tables<"subscriptions">[];
  payments: Tables<"payments">[];
}

async function readAccount(user: TestUser): Promise<AccountData> {
  const [categories, subscriptions, payments] = await Promise.all([
    user.client.from("categories").select("*").order("id"),
    user.client.from("subscriptions").select("*").order("id"),
    user.client.from("payments").select("*").order("id"),
  ]);
  if (categories.error || subscriptions.error || payments.error) {
    throw new Error("No se pudieron leer los datos de la cuenta");
  }
  return { categories: categories.data, subscriptions: subscriptions.data, payments: payments.data };
}

/** Huella (como `postgres`) de todos los datos que NO son de la cuenta demo. */
function othersFingerprint(demoUserId: string): unknown {
  const id = demoUserId.replaceAll("'", "''");
  return runLocalSupabaseQuery(
    [
      "select",
      `(select count(*)::int from auth.users where id <> '${id}') as users,`,
      `(select md5(coalesce(string_agg(t::text, '|' order by t.id), '')) from public.categories t where t.user_id <> '${id}') as categories,`,
      `(select md5(coalesce(string_agg(t::text, '|' order by t.id), '')) from public.subscriptions t where t.user_id <> '${id}') as subscriptions,`,
      `(select md5(coalesce(string_agg(t::text, '|' order by t.id), '')) from public.payments t where t.user_id <> '${id}') as payments`,
    ].join(" "),
  );
}

function expectCreated(outcome: DemoSeedOutcome): DemoSeedResult {
  if (!outcome.ok) throw new Error(`El script de demostración falló: ${outcome.error}`);
  return outcome.result;
}

function expectFailure(outcome: DemoSeedOutcome, message: string): void {
  expect(outcome.ok).toBe(false);
  if (!outcome.ok) expect(outcome.error).toContain(message);
}

function cents(amount: number): number {
  return Math.round(amount * 100);
}

describe("Datos de demostración (supabase/demo/seed-demo.sql)", () => {
  let demo: TestUser;
  let other: TestUser;
  let first: DemoSeedResult;
  let second: DemoSeedResult;
  let afterFirst: AccountData;
  let afterSecond: AccountData;
  let othersBefore: unknown;
  let othersAfter: unknown;
  let otherBefore: AccountData;
  let otherAfter: AccountData;
  let dashboard: DashboardModel;

  beforeAll(async () => {
    demo = await createTestUser("demo-seed");
    other = await createTestUser("demo-other");

    // Otra cuenta con datos propios, que el script no debe tocar.
    const otherCategory = await insertCategory(other);
    await insertSubscription(other, { category_id: otherCategory.id });

    // Una categoría predeterminada que usa el script, borrada: el script debe recrearla (y solo esa).
    const removed = await demo.client.from("categories").delete().eq("name", "Gaming").select("id");
    if (removed.error || removed.data.length !== 1) throw new Error("No se pudo borrar la categoría «Gaming»");

    otherBefore = await readAccount(other);
    othersBefore = othersFingerprint(demo.id);

    // El script trata el email sin distinguir mayúsculas.
    first = expectCreated(runDemoSeed(testEnv, demo.email.toUpperCase()));
    afterFirst = await readAccount(demo);
    second = expectCreated(runDemoSeed(testEnv, demo.email));
    afterSecond = await readAccount(demo);

    othersAfter = othersFingerprint(demo.id);
    otherAfter = await readAccount(other);

    const loaded = await loadDashboardData(demo.client, demo.id, today);
    if (!loaded.ok) throw new Error(`El dashboard no cargó: ${loaded.error}`);
    dashboard = buildDashboardModel(loaded.data, today);
  });

  afterAll(async () => {
    await deleteAllUserData(other);
    await deleteAllUserData(demo);
  });

  it("la primera ejecución crea entre 8 y 10 suscripciones con su historial de pagos", () => {
    expect(first.status).toBe("creado");
    expect(first.subscriptions).toBeGreaterThanOrEqual(8);
    expect(first.subscriptions).toBeLessThanOrEqual(10);
    expect(afterFirst.subscriptions).toHaveLength(first.subscriptions);
    expect(afterFirst.payments).toHaveLength(first.payments);
    expect(first.payments).toBeGreaterThan(0);
  });

  it("la segunda ejecución no crea, modifica ni borra nada", () => {
    expect(second.status).toBe("omitido");
    expect(second.detail).toContain("no se ha creado ni modificado nada");
    expect(second.categoriesAdded).toBe(0);
    expect(second.subscriptions).toBe(first.subscriptions);
    expect(second.payments).toBe(first.payments);
    expect(afterSecond).toEqual(afterFirst);
  });

  it("reutiliza las categorías predeterminadas y solo añade la que faltaba, sin duplicados", () => {
    expect(first.categoriesAdded).toBe(1);
    const names = afterFirst.categories.map((category) => category.name.toLowerCase());
    expect(new Set(names).size).toBe(names.length);
    expect(afterFirst.categories).toHaveLength(10);
    for (const name of DEMO_CATEGORY_NAMES) {
      expect(names.filter((item) => item === name.toLowerCase())).toHaveLength(1);
    }
    const usedCategoryIds = new Set(afterFirst.subscriptions.map((subscription) => subscription.category_id));
    const ownCategoryIds = new Set(afterFirst.categories.map((category) => category.id));
    for (const categoryId of usedCategoryIds) {
      expect(categoryId).not.toBeNull();
      expect(ownCategoryIds.has(categoryId ?? "")).toBe(true);
    }
  });

  it("cubre las cuatro periodicidades y los tres estados", () => {
    const cycles = new Set(afterFirst.subscriptions.map((subscription) => subscription.billing_cycle));
    const statuses = new Set(afterFirst.subscriptions.map((subscription) => subscription.status));
    expect([...cycles].sort()).toEqual([...BILLING_CYCLES].sort());
    expect([...statuses].sort()).toEqual([...SUBSCRIPTION_STATUSES].sort());
  });

  it("cada suscripción cumple el calendario: renovación posterior al inicio y un pago por periodo consecutivo", () => {
    for (const subscription of afterFirst.subscriptions) {
      const cycle: BillingCycle = subscription.billing_cycle;
      const payments = afterFirst.payments
        .filter((payment) => payment.subscription_id === subscription.id)
        .sort((a, b) => compareIsoDates(a.billing_period, b.billing_period));

      expect(compareIsoDates(subscription.next_billing_date, subscription.start_date)).toBeGreaterThan(0);
      expect(subscription.billing_anchor_day).toBe(Number(subscription.start_date.slice(8, 10)));
      expect(subscription.user_id).toBe(demo.id);
      // Los pagos son los periodos 1..n del calendario y la renovación pendiente es el n + 1.
      payments.forEach((payment, index) => {
        expect(payment.billing_period).toBe(getRenewalDate(subscription.start_date, cycle, index + 1));
        expect(compareIsoDates(payment.payment_date, subscription.start_date)).toBeGreaterThanOrEqual(0);
        expect(compareIsoDates(payment.payment_date, today)).toBeLessThanOrEqual(0);
        expect(payment.user_id).toBe(demo.id);
      });
      expect(subscription.next_billing_date).toBe(getRenewalDate(subscription.start_date, cycle, payments.length + 1));
      expect(subscription.status === "cancelled").toBe(subscription.cancelled_at !== null);
      if (subscription.cancelled_at !== null) {
        expect(new Date(subscription.cancelled_at).getTime()).toBeLessThanOrEqual(Date.now());
      }
    }
  });

  it("incluye pagos históricos de suscripciones pausadas y canceladas e importes distintos del precio actual", () => {
    const byId = new Map(afterFirst.subscriptions.map((subscription) => [subscription.id, subscription]));
    const statusesWithPayments = new Set(
      afterFirst.payments.map((payment) => byId.get(payment.subscription_id)?.status),
    );
    expect(statusesWithPayments.has("paused")).toBe(true);
    expect(statusesWithPayments.has("cancelled")).toBe(true);
    const differentAmount = afterFirst.payments.some(
      (payment) => cents(payment.amount) !== cents(byId.get(payment.subscription_id)?.amount ?? payment.amount),
    );
    expect(differentAmount).toBe(true);
  });

  it("el dashboard muestra pagos en cada uno de los últimos 6 meses", () => {
    const months = dashboard.evolution.periods[6];
    expect(months).toHaveLength(6);
    for (const month of months) expect(month.value).toBeGreaterThan(0);
    expect(dashboard.hasPayments).toBe(true);
    expect(dashboard.isEmpty).toBe(false);
  });

  it("el dashboard muestra renovaciones en los próximos 7 días, entre 8 y 30 días y vencidas", () => {
    const upcoming = dashboard.upcoming.items.map((item) => item.dateIso);
    expect(upcoming.some((date) => compareIsoDates(date, addDays(today, 7)) <= 0)).toBe(true);
    expect(upcoming.some((date) => compareIsoDates(date, addDays(today, 7)) > 0)).toBe(true);
    expect(dashboard.overdue.total).toBeGreaterThanOrEqual(1);
    for (const item of dashboard.overdue.items) expect(compareIsoDates(item.dateIso, today)).toBeLessThan(0);
  });

  it("no modifica los datos de otras cuentas", () => {
    expect(othersAfter).toEqual(othersBefore);
    expect(otherAfter).toEqual(otherBefore);
  });

  it("falla de forma explícita si no se indica el email", () => {
    expectFailure(runDemoSeed(testEnv, null), "demo: falta el email de la cuenta demo");
    expectFailure(runDemoSeed(testEnv, "   "), "demo: falta el email de la cuenta demo");
  });

  it("falla de forma explícita si no existe ninguna cuenta con ese email", () => {
    const missing = newTestUserEmail("demo-missing");
    expectFailure(runDemoSeed(testEnv, missing), `demo: no existe ninguna cuenta con el email ${missing}`);
  });

  it("falla de forma explícita si la cuenta no está confirmada y no le crea suscripciones", async () => {
    const email = newTestUserEmail("demo-unconfirmed");
    const signUp = await createAnonClient().auth.signUp({ email, password: newTestPassword() });
    expect(signUp.error).toBeNull();

    expectFailure(runDemoSeed(testEnv, email), `demo: la cuenta ${email} no está confirmada`);

    const rows = runLocalSupabaseQuery(
      `select count(*)::int as subscriptions from public.subscriptions s join auth.users u on u.id = s.user_id where u.email = '${email.replaceAll("'", "''")}'`,
    );
    expect(rows).toEqual([{ subscriptions: 0 }]);
  });

  it("con `set local` el email no queda fijado en la sesión ni tras un error ni tras terminar (H3 etapa 10)", () => {
    const script = readFileSync(DEMO_SEED_SCRIPT_PATH, "utf8");
    const readSetting = `select 'EMAIL[' || coalesce(current_setting('${DEMO_EMAIL_SETTING}', true), '') || ']';`;
    const missing = newTestUserEmail("demo-missing-local");

    // Fallo dentro de la transacción: la sesión sigue abierta (sin ON_ERROR_STOP) y, tras el
    // rollback, el email ya no está.
    const failed = runLocalPsqlSession(
      testEnv,
      ["begin;", `${buildDemoEmailStatement(missing, "transaction")};`, script, "rollback;", readSetting].join("\n"),
    );
    expect(failed).toContain("EMAIL[]");
    expect(failed).not.toContain(missing);

    // Ejecución correcta («omitido»: la cuenta ya tiene datos): tampoco queda tras el commit.
    const done = runLocalPsqlSession(
      testEnv,
      ["begin;", `${buildDemoEmailStatement(demo.email, "transaction")};`, script, "commit;", readSetting].join("\n"),
    );
    expect(done).toContain("omitido");
    expect(done).toContain("EMAIL[]");
    expect(done.split("EMAIL[").at(-1)).not.toContain(demo.email);
  });
});
