/**
 * Auditoría de la etapa 9 (Testing), §6 y §13 de los requisitos de la etapa:
 *
 * - Concurrencia real con clientes independientes (sesiones propias) sobre VARIAS
 *   suscripciones y DOS usuarios a la vez, mezclando intentos sobre una suscripción ajena:
 *   exactamente un pago y un avance por suscripción, sin efectos cruzados.
 * - Superficie de la API de Supabase no cubierta por las suites anteriores: GraphQL
 *   (`/graphql/v1`, pg_graphql) y recuentos (`count: exact`) con sesión ajena y anónima.
 *
 * Usuarios reales (signUp + confirmación con Mailpit + signInWithPassword), clave publicable,
 * nunca service_role; el estado se relee con el cliente propietario tras cada operación.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { nextBillingDateAfter } from "@/lib/domain/billing";
import { todayInMadrid } from "@/lib/domain/dates";

import {
  callRegisterPayment,
  createAnonClient,
  createTestUser,
  deleteDeletableUserData,
  insertCategory,
  insertSubscription,
  testEnv,
  type TestUser,
  type TypedClient,
} from "./helpers/supabase";

let ana: TestUser;
let bruno: TestUser;

/** Otro cliente del mismo usuario con una sesión propia. */
async function newSession(user: TestUser): Promise<TypedClient> {
  const client = createAnonClient();
  const { error } = await client.auth.signInWithPassword({ email: user.email, password: user.password });
  if (error) throw new Error(`No se pudo abrir otra sesión: ${error.code ?? error.status ?? "error"}`);
  return client;
}

async function accessToken(client: TypedClient): Promise<string> {
  const { data } = await client.auth.getSession();
  if (!data.session) throw new Error("Sin sesión");
  return data.session.access_token;
}

beforeAll(async () => {
  [ana, bruno] = await Promise.all([createTestUser("audit-conc-ana"), createTestUser("audit-conc-bruno")]);
}, 60_000);

afterAll(async () => {
  await Promise.all([ana, bruno].filter(Boolean).map((user) => deleteDeletableUserData(user)));
});

describe("concurrencia: varias suscripciones y dos usuarios a la vez (auditoría §13)", () => {
  it("un pago y un avance por suscripción; los intentos sobre la suscripción ajena no tienen efecto", async () => {
    const today = todayInMadrid();
    const base = { start_date: "2026-01-31", billing_anchor_day: 31, next_billing_date: "2026-02-28" } as const;
    const [a1, a2, b1] = await Promise.all([
      insertSubscription(ana, { ...base, name: "Conc A1" }),
      insertSubscription(ana, {
        ...base,
        name: "Conc A2",
        billing_cycle: "quarterly",
        next_billing_date: "2026-04-30",
      }),
      insertSubscription(bruno, { ...base, name: "Conc B1" }),
    ]);
    const [anaSessions, brunoSessions] = await Promise.all([
      Promise.all(Array.from({ length: 4 }, () => newSession(ana))),
      Promise.all(Array.from({ length: 4 }, () => newSession(bruno))),
    ]);

    const pay = (client: TypedClient, sub: typeof a1) =>
      callRegisterPayment(client, {
        subscriptionId: sub.id,
        billingPeriod: sub.next_billing_date,
        amount: Number(sub.amount),
        paymentDate: today,
      });
    const results = await Promise.all([
      ...anaSessions.map((client) => pay(client, a1)),
      ...anaSessions.map((client) => pay(client, a2)),
      ...brunoSessions.map((client) => pay(client, b1)),
      // Bruno intenta, a la vez, abonar la renovación pendiente de una suscripción de Ana.
      ...brunoSessions.map((client) => pay(client, a1)),
    ]);

    const okFor = (offset: number) => results.slice(offset, offset + 4).filter((result) => !result.error).length;
    expect(okFor(0)).toBe(1);
    expect(okFor(4)).toBe(1);
    expect(okFor(8)).toBe(1);
    expect(okFor(12)).toBe(0);
    for (const result of results.slice(12)) expect(result.error?.message).toBe("subscription_not_found");

    // Estado real releído por cada propietario.
    const expected = [
      { owner: ana, sub: a1, cycle: "monthly" as const },
      { owner: ana, sub: a2, cycle: "quarterly" as const },
      { owner: bruno, sub: b1, cycle: "monthly" as const },
    ];
    for (const { owner, sub, cycle } of expected) {
      const payments = await owner.client.from("payments").select("billing_period").eq("subscription_id", sub.id);
      expect(payments.data).toEqual([{ billing_period: sub.next_billing_date }]);
      const row = await owner.client.from("subscriptions").select("next_billing_date").eq("id", sub.id).single();
      expect(row.data?.next_billing_date).toBe(nextBillingDateAfter(sub.next_billing_date, cycle, 31));
    }
    // Bruno no ve nada de Ana.
    expect((await bruno.client.from("payments").select("id").eq("subscription_id", a1.id)).data).toEqual([]);
  }, 60_000);
});

describe("superficie de la API: GraphQL y recuentos (auditoría §6)", () => {
  let secretName: string;

  beforeAll(async () => {
    const category = await insertCategory(ana, { name: `Graph secreta ${Date.now()}` });
    secretName = category.name;
    await insertSubscription(ana, { name: `Graph sub ${Date.now()}`, category_id: category.id });
  });

  async function graphql(token: string | null, query: string): Promise<{ status: number; body: string }> {
    const response = await fetch(`${testEnv.supabaseUrl}/graphql/v1`, {
      method: "POST",
      headers: {
        apikey: testEnv.publishableKey,
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ query }),
    });
    return { status: response.status, body: await response.text() };
  }

  const QUERY = "{ categoriesCollection { edges { node { id name userId } } } }";

  it("GraphQL no devuelve categorías de Ana ni a Bruno ni sin sesión", async () => {
    const asBruno = await graphql(await accessToken(bruno.client), QUERY);
    const asAnon = await graphql(null, QUERY);
    for (const { body } of [asBruno, asAnon]) {
      expect(body).not.toContain(secretName);
      expect(body).not.toContain(ana.id);
    }
  });

  it("los recuentos exactos de Bruno y del anónimo no incluyen filas de Ana", async () => {
    const own = await ana.client.from("subscriptions").select("id", { count: "exact", head: true });
    expect(own.count).toBeGreaterThan(0);

    const asBruno = await bruno.client
      .from("subscriptions")
      .select("id", { count: "exact", head: true })
      .eq("user_id", ana.id);
    expect(asBruno.count ?? 0).toBe(0);

    // GET (no HEAD): con HEAD supabase-js no expone el código del error (la respuesta es 401 sin cuerpo).
    const anon = await createAnonClient().from("subscriptions").select("id", { count: "exact" });
    expect(anon.error?.code).toBe("42501");
    expect(anon.count ?? 0).toBe(0);
  });
});
