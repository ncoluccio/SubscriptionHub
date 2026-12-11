/**
 * Modo demo (etapa 12, ADR-15) contra el Supabase LOCAL de pruebas, con clientes reales
 * (clave publicable; sin service_role ni clientes administrativos):
 *
 * - Una sesión anónima (`signInAnonymously`) es `authenticated` con `is_anonymous` y recibe
 *   las 10 categorías predeterminadas (el trigger de alta también se dispara para ella).
 * - `create_demo_data` crea los datos de ejemplo de la sesión, es idempotente (también con
 *   llamadas simultáneas) y deja el dashboard con contenido (indicadores, próximas
 *   renovaciones, gráficos).
 * - La RPC rechaza a un usuario registrado (`not_anonymous`) sin crearle nada y a una sesión
 *   sin autenticar (`42501`, sin EXECUTE).
 * - Dos usuarios demo no ven ni pueden tocar los datos del otro (RLS de siempre) y no cambian
 *   los datos de una cuenta registrada.
 * - La limpieza (`private.purge_expired_demo_users`) no se puede ejecutar por la API ni con
 *   `anon` ni con `authenticated` (esquema no expuesto y sin EXECUTE; los privilegios y el
 *   comportamiento de la función se verifican en pgTAP, supabase/tests/database/demo_mode.test.sql).
 *
 * Los usuarios anónimos que crea esta suite los borra la limpieza del globalSetup
 * (`ANONYMOUS_USERS_CONDITION`, solo en el Supabase local). "Hoy" es el real en Europe/Madrid,
 * el mismo que usa la RPC.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { buildDashboardModel, type DashboardModel } from "@/features/dashboard/model";
import { loadDashboardData } from "@/features/dashboard/queries";
import { BILLING_CYCLES, SUBSCRIPTION_STATUSES } from "@/lib/domain/billing";
import { addDays, compareIsoDates, todayInMadrid } from "@/lib/domain/dates";
import { formatEUR } from "@/lib/domain/money";
import type { Tables } from "@/types/database";

import {
  PG,
  createAnonClient,
  createTestUser,
  deleteAllUserData,
  expectPgError,
  expectRpcError,
  insertCategory,
  insertSubscription,
  testEnv,
  type TestUser,
  type TypedClient,
} from "./helpers/supabase";

vi.mock("@/lib/supabase/server", () => ({
  createClient: () => Promise.reject(new Error("no se usa en estos tests")),
}));

const today = todayInMadrid();

interface DemoUser {
  id: string;
  client: TypedClient;
  accessToken: string;
}

interface AccountData {
  categories: Tables<"categories">[];
  subscriptions: Tables<"subscriptions">[];
  payments: Tables<"payments">[];
}

/** Abre una sesión anónima nueva (un usuario demo propio) con la clave publicable. */
async function createDemoUser(): Promise<DemoUser> {
  const client = createAnonClient();
  const { data, error } = await client.auth.signInAnonymously();
  if (error || !data.session || !data.user) {
    throw new Error(`No se pudo abrir la sesión anónima: ${error?.code ?? error?.status ?? "sin sesión"}`);
  }
  return { id: data.user.id, client, accessToken: data.session.access_token };
}

async function readAccount(client: TypedClient): Promise<AccountData> {
  const [categories, subscriptions, payments] = await Promise.all([
    client.from("categories").select("*").order("id"),
    client.from("subscriptions").select("*").order("id"),
    client.from("payments").select("*").order("id"),
  ]);
  if (categories.error || subscriptions.error || payments.error) {
    throw new Error("No se pudieron leer los datos de la cuenta");
  }
  return { categories: categories.data, subscriptions: subscriptions.data, payments: payments.data };
}

/** Payload (sin verificar) del access token: solo para leer los claims que firmó Auth. */
function readJwtClaims(accessToken: string): Record<string, unknown> {
  const payload = accessToken.split(".")[1] ?? "";
  const parsed: unknown = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  if (typeof parsed !== "object" || parsed === null) throw new Error("Claims no válidos");
  return Object.fromEntries(Object.entries(parsed));
}

describe("Modo demo: sesión anónima y datos de ejemplo", () => {
  let demo: DemoUser;
  let first: boolean | null;
  let second: boolean | null;
  let afterFirst: AccountData;
  let afterSecond: AccountData;
  let categoriesBefore: AccountData["categories"];
  let dashboard: DashboardModel;

  beforeAll(async () => {
    demo = await createDemoUser();
    categoriesBefore = (await readAccount(demo.client)).categories;

    const created = await demo.client.rpc("create_demo_data");
    if (created.error) throw new Error(`create_demo_data falló: ${created.error.code} ${created.error.message}`);
    first = created.data;
    afterFirst = await readAccount(demo.client);

    const repeated = await demo.client.rpc("create_demo_data");
    if (repeated.error) throw new Error(`create_demo_data (2.ª) falló: ${repeated.error.code}`);
    second = repeated.data;
    afterSecond = await readAccount(demo.client);

    const loaded = await loadDashboardData(demo.client, demo.id, today);
    if (!loaded.ok) throw new Error(`El dashboard no cargó: ${loaded.error}`);
    dashboard = buildDashboardModel(loaded.data, today);
  });

  it("la sesión anónima es un usuario authenticated con is_anonymous (getUser y claims del JWT)", async () => {
    const { data, error } = await demo.client.auth.getUser();
    expect(error).toBeNull();
    expect(data.user?.id).toBe(demo.id);
    expect(data.user?.is_anonymous).toBe(true);
    expect(data.user?.email ?? "").toBe("");
    const claims = readJwtClaims(demo.accessToken);
    expect(claims.role).toBe("authenticated");
    expect(claims.is_anonymous).toBe(true);
  });

  it("el usuario anónimo recibe las 10 categorías predeterminadas al crearse (trigger D16)", () => {
    expect(categoriesBefore).toHaveLength(10);
    for (const category of categoriesBefore) expect(category.user_id).toBe(demo.id);
  });

  it("la primera llamada crea 9 suscripciones con pagos, todas del usuario demo", () => {
    expect(first).toBe(true);
    expect(afterFirst.subscriptions).toHaveLength(9);
    expect(afterFirst.payments.length).toBeGreaterThan(0);
    for (const row of [...afterFirst.subscriptions, ...afterFirst.payments]) expect(row.user_id).toBe(demo.id);
    // Reutiliza las predeterminadas: no crea categorías nuevas.
    expect(afterFirst.categories).toEqual(categoriesBefore);
    const ownCategoryIds = new Set(afterFirst.categories.map((category) => category.id));
    for (const subscription of afterFirst.subscriptions) {
      expect(ownCategoryIds.has(subscription.category_id ?? "")).toBe(true);
    }
  });

  it("cubre los tres estados y las cuatro periodicidades", () => {
    const statuses = new Set(afterFirst.subscriptions.map((subscription) => subscription.status));
    const cycles = new Set(afterFirst.subscriptions.map((subscription) => subscription.billing_cycle));
    expect([...statuses].sort()).toEqual([...SUBSCRIPTION_STATUSES].sort());
    expect([...cycles].sort()).toEqual([...BILLING_CYCLES].sort());
  });

  it("los pagos tienen fechas relativas a hoy (ninguna futura) y la renovación pendiente es posterior a ellos", () => {
    const byId = new Map(afterFirst.subscriptions.map((subscription) => [subscription.id, subscription]));
    for (const payment of afterFirst.payments) {
      const subscription = byId.get(payment.subscription_id);
      expect(subscription).toBeDefined();
      expect(compareIsoDates(payment.payment_date, today)).toBeLessThanOrEqual(0);
      expect(compareIsoDates(payment.billing_period, subscription?.next_billing_date ?? "")).toBeLessThan(0);
    }
    // Pagos en el mes en curso o en los anteriores cercanos: datos «de hoy», no de una fecha fija.
    const recent = afterFirst.payments.filter(
      (payment) => compareIsoDates(payment.payment_date, addDays(today, -40)) >= 0,
    );
    expect(recent.length).toBeGreaterThan(0);
  });

  it("la segunda llamada no crea, modifica ni borra nada (idempotente)", () => {
    expect(second).toBe(false);
    expect(afterSecond).toEqual(afterFirst);
  });

  it("el dashboard tiene contenido: gasto mensual y anual, próximas renovaciones, gráficos y últimos pagos", () => {
    expect(dashboard.isEmpty).toBe(false);
    expect(dashboard.hasPayments).toBe(true);
    // Activas: 13,99 + 11,99 + 23,00 + 10,00 €/mes, 99,00 €/año, 29,97 €/trimestre y 41,94 €/semestre.
    expect(dashboard.indicators.annualEstimated).toBe(formatEUR(101_052));
    expect(dashboard.indicators.monthlyEstimated).toBe(formatEUR(8_421));
    expect(dashboard.upcoming.total).toBeGreaterThan(0);
    for (const item of dashboard.upcoming.items) {
      expect(compareIsoDates(item.dateIso, today)).toBeGreaterThanOrEqual(0);
      expect(compareIsoDates(item.dateIso, addDays(today, 30))).toBeLessThanOrEqual(0);
    }
    expect(dashboard.overdue.total).toBeGreaterThanOrEqual(1);
    expect(dashboard.categories.slices.length).toBeGreaterThan(1);
    expect(dashboard.evolution.periods[6].some((month) => month.value > 0)).toBe(true);
    expect(dashboard.statuses.total).toBe(9);
    expect(dashboard.latestPayments.length).toBeGreaterThan(0);
  });

  it("el usuario demo puede usar la aplicación con sus datos (p. ej. pausar una suscripción)", async () => {
    const active = afterFirst.subscriptions.find((subscription) => subscription.status === "active");
    expect(active).toBeDefined();
    const { data, error } = await demo.client
      .from("subscriptions")
      .update({ status: "paused" })
      .eq("id", active?.id ?? "")
      .select("status");
    expect(error).toBeNull();
    expect(data).toEqual([{ status: "paused" }]);
  });
});

describe("Modo demo: llamadas simultáneas", () => {
  it("dos llamadas a la vez de la misma sesión crean los datos una sola vez", async () => {
    const demo = await createDemoUser();
    const results = await Promise.all([demo.client.rpc("create_demo_data"), demo.client.rpc("create_demo_data")]);
    for (const result of results) expect(result.error).toBeNull();
    expect(results.map((result) => result.data).sort()).toEqual([false, true]);
    const account = await readAccount(demo.client);
    expect(account.subscriptions).toHaveLength(9);
    const names = account.subscriptions.map((subscription) => subscription.name);
    expect(new Set(names).size).toBe(names.length);
  });
});

describe("Modo demo: rechazos", () => {
  let registered: TestUser;

  beforeAll(async () => {
    registered = await createTestUser("demo-registered");
  });

  afterAll(async () => {
    await deleteAllUserData(registered);
  });

  it("un usuario registrado no puede cargar datos de ejemplo (not_anonymous) y no se le crea nada", async () => {
    const before = await readAccount(registered.client);
    const { data, error } = await registered.client.rpc("create_demo_data");
    expectRpcError(error, "not_anonymous");
    expect(data).toBeNull();
    expect(await readAccount(registered.client)).toEqual(before);
    expect(before.subscriptions).toHaveLength(0);
  });

  it("sin sesión (anon) no se puede ejecutar la RPC (42501, sin EXECUTE)", async () => {
    const { error } = await createAnonClient().rpc("create_demo_data");
    expectPgError(error, PG.insufficientPrivilege);
  });
});

describe("Modo demo: aislamiento entre usuarios (RLS)", () => {
  let a: DemoUser;
  let b: DemoUser;
  let registered: TestUser;
  let aData: AccountData;
  let bData: AccountData;
  let registeredBefore: AccountData;

  beforeAll(async () => {
    registered = await createTestUser("demo-isolation");
    const category = await insertCategory(registered);
    await insertSubscription(registered, { category_id: category.id });
    registeredBefore = await readAccount(registered.client);

    a = await createDemoUser();
    b = await createDemoUser();
    for (const user of [a, b]) {
      const { error } = await user.client.rpc("create_demo_data");
      if (error) throw new Error(`create_demo_data falló: ${error.code}`);
    }
    aData = await readAccount(a.client);
    bData = await readAccount(b.client);
  });

  afterAll(async () => {
    await deleteAllUserData(registered);
  });

  it("cada usuario demo es una cuenta distinta y solo ve sus propios datos", () => {
    expect(a.id).not.toBe(b.id);
    for (const [user, data] of [
      [a, aData],
      [b, bData],
    ] as const) {
      expect(data.subscriptions).toHaveLength(9);
      for (const row of [...data.categories, ...data.subscriptions, ...data.payments]) {
        expect(row.user_id).toBe(user.id);
      }
    }
  });

  it("B no puede leer por id ni por user_id las categorías, suscripciones ni pagos de A", async () => {
    const subscriptionId = aData.subscriptions[0]?.id ?? "";
    const paymentId = aData.payments[0]?.id ?? "";
    const categoryId = aData.categories[0]?.id ?? "";
    const reads = await Promise.all([
      b.client.from("subscriptions").select("id").eq("id", subscriptionId),
      b.client.from("payments").select("id").eq("id", paymentId),
      b.client.from("categories").select("id").eq("id", categoryId),
      b.client.from("subscriptions").select("id").eq("user_id", a.id),
      b.client.from("payments").select("id").eq("user_id", a.id),
    ]);
    for (const read of reads) {
      expect(read.error).toBeNull();
      expect(read.data).toEqual([]);
    }
  });

  it("B no puede modificar ni eliminar los datos de A ni registrar pagos en sus suscripciones", async () => {
    const target = aData.subscriptions.find((subscription) => subscription.status === "active");
    expect(target).toBeDefined();
    const id = target?.id ?? "";

    const updated = await b.client.from("subscriptions").update({ name: "Intrusa" }).eq("id", id).select("id");
    expect(updated.error).toBeNull();
    expect(updated.data).toEqual([]);
    const deleted = await b.client.from("subscriptions").delete().eq("id", id).select("id");
    expect(deleted.error).toBeNull();
    expect(deleted.data).toEqual([]);
    const payment = await b.client.rpc("register_subscription_payment", {
      p_subscription_id: id,
      p_billing_period: target?.next_billing_date ?? today,
      p_amount: 1,
      p_payment_date: today,
    });
    expectRpcError(payment.error, "subscription_not_found");

    expect(await readAccount(a.client)).toEqual(aData);
  });

  it("los usuarios demo no ven ni cambian los datos de una cuenta registrada", async () => {
    const leaked = await a.client.from("subscriptions").select("id").eq("user_id", registered.id);
    expect(leaked.error).toBeNull();
    expect(leaked.data).toEqual([]);
    expect(await readAccount(registered.client)).toEqual(registeredBefore);
  });
});

describe("Modo demo: la limpieza no se puede ejecutar desde la API", () => {
  /**
   * Llamada directa a PostgREST (`POST /rest/v1/rpc/<función>`) con la clave publicable y,
   * si se indica, el token del usuario; `Content-Profile` elige el esquema.
   */
  async function callRpc(fn: string, schema: "public" | "private", accessToken?: string): Promise<number> {
    const response = await fetch(new URL(`/rest/v1/rpc/${fn}`, testEnv.supabaseUrl), {
      method: "POST",
      headers: {
        apikey: testEnv.publishableKey,
        "Content-Type": "application/json",
        "Content-Profile": schema,
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      },
      body: "{}",
    });
    await response.text();
    return response.status;
  }

  it("ni anon ni un usuario demo (authenticated) pueden llamar a purge_expired_demo_users y nadie se borra", async () => {
    const demo = await createDemoUser();

    for (const token of [undefined, demo.accessToken]) {
      // En `public` no existe (404) y el esquema `private` no está expuesto por la API (406).
      expect(await callRpc("purge_expired_demo_users", "public", token)).toBe(404);
      expect(await callRpc("purge_expired_demo_users", "private", token)).toBe(406);
    }

    // El usuario demo sigue existiendo.
    const { data, error } = await demo.client.auth.getUser();
    expect(error).toBeNull();
    expect(data.user?.id).toBe(demo.id);
  });
});
