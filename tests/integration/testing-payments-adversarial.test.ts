/**
 * Tests añadidos por Testing (etapa 6, iteración 1): revisión adversarial del registro de
 * pagos (`register_subscription_payment`, D17) y de la API directa sobre `payments` (D18).
 *
 * - Entradas que el cliente tipado no puede enviar (NaN, Infinity, notación exponencial,
 *   parámetros extra) se envían con `fetch` directo a PostgREST con la sesión real del
 *   usuario (clave publicable, sin claves administrativas).
 * - Tras cada rechazo se relee el estado con el cliente propietario: ni pago ni avance.
 * - La rama `not_authenticated` (sin `auth.uid()`) solo es alcanzable sin claims de JWT:
 *   se comprueba en el Postgres LOCAL con la CLI (`supabase db query`, como la paridad
 *   TS/SQL de Develop y la limpieza de §1.1), nunca contra un destino remoto.
 * - Concurrencia con más clientes y rondas que la suite de Develop, con peticiones
 *   obsoletas mezcladas y una carrera pago/pausa.
 * - Paridad TS/SQL frente a una referencia propia de fuerza bruta (todas las fechas de
 *   varios tramos de calendario y todas las anclas compatibles).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { nextBillingDateAfter, type BillingCycle } from "@/lib/domain/billing";
import { addDays, todayInMadrid } from "@/lib/domain/dates";

import {
  callRegisterPayment,
  createAnonClient,
  createTestUser,
  deleteAllUserData,
  expectPgError,
  expectRpcError,
  insertPayment,
  insertSubscription,
  PG,
  readPayment,
  readSubscription,
  testEnv,
  type TestUser,
  type TypedClient,
} from "./helpers/supabase";
import { isSameLocalApi, readLocalStackApiUrl, runLocalSupabaseCli } from "./helpers/test-users-cleanup";

let ana: TestUser;
let bruno: TestUser;

beforeAll(async () => {
  ana = await createTestUser("tpay-ana");
  bruno = await createTestUser("tpay-bruno");
});

afterAll(async () => {
  await deleteAllUserData(ana);
  await deleteAllUserData(bruno);
});

const RPC_URL = `${testEnv.supabaseUrl}/rest/v1/rpc/register_subscription_payment`;
const REST_URL = `${testEnv.supabaseUrl}/rest/v1`;

async function accessToken(user: TestUser): Promise<string> {
  const { data, error } = await user.client.auth.getSession();
  if (error || !data.session) throw new Error("Sin sesión para el usuario de prueba");
  return data.session.access_token;
}

interface RawResponse {
  status: number;
  body: unknown;
}

/** POST a PostgREST con la sesión del usuario (o sin ella si `user` es null). */
async function rawPost(url: string, payload: unknown, user: TestUser | null): Promise<RawResponse> {
  const headers: Record<string, string> = {
    apikey: testEnv.publishableKey,
    "Content-Type": "application/json",
    Accept: "application/json",
  };
  if (user) headers.Authorization = `Bearer ${await accessToken(user)}`;
  const response = await fetch(url, { method: "POST", headers, body: JSON.stringify(payload) });
  const text = await response.text();
  return { status: response.status, body: text ? (JSON.parse(text) as unknown) : null };
}

function errorBody(body: unknown): { code: unknown; message: unknown; details: unknown; hint: unknown } {
  if (typeof body !== "object" || body === null) throw new Error("Respuesta de error sin cuerpo JSON");
  const record = body as Record<string, unknown>;
  return { code: record.code, message: record.message, details: record.details, hint: record.hint };
}

/** El error de la función es P0001 con un código estable y sin detalles internos. */
function expectRawRpcError(response: RawResponse, code: string): void {
  expect(response.status).toBe(400);
  expect(errorBody(response.body)).toEqual({ code: "P0001", message: code, details: null, hint: null });
}

async function paymentCount(user: TestUser, subscriptionId: string): Promise<number> {
  const { count, error } = await user.client
    .from("payments")
    .select("id", { count: "exact", head: true })
    .eq("subscription_id", subscriptionId);
  if (error || count === null) throw new Error(`No se pudieron contar los pagos: ${error?.message ?? "sin count"}`);
  return count;
}

/** Suscripción mensual activa con ancla 31 y renovación pendiente 28/02/2026. */
async function freshSubscription(user: TestUser) {
  return insertSubscription(user);
}

/** Comprueba que la suscripción no ha cambiado y no tiene pagos nuevos. */
async function expectUntouched(user: TestUser, before: Awaited<ReturnType<typeof freshSubscription>>, payments = 0) {
  expect(await readSubscription(user.client, before.id)).toEqual(before);
  expect(await paymentCount(user, before.id)).toBe(payments);
}

describe("RPC: importes no válidos enviados directamente a la API", () => {
  it.each([
    ["NaN", "NaN"],
    ["Infinity", "Infinity"],
    ["-Infinity", "-Infinity"],
    ["notación exponencial por encima del máximo (1e5)", "1e5"],
    ["más de 2 decimales (12.999)", "12.999"],
    ["más de 2 decimales que redondean al máximo (99999.995)", "99999.995"],
    ["más de 2 decimales por debajo del céntimo (0.001)", "0.001"],
    ["un céntimo por encima del máximo (100000.00)", "100000.00"],
    ["cero", "0"],
    ["cero negativo", "-0"],
    ["negativo", "-0.01"],
  ])("rechaza el importe %s con invalid_amount, sin pago ni avance", async (_label, amount) => {
    const subscription = await freshSubscription(ana);

    const response = await rawPost(
      RPC_URL,
      {
        p_subscription_id: subscription.id,
        p_billing_period: subscription.next_billing_date,
        p_amount: amount,
        p_payment_date: subscription.next_billing_date,
      },
      ana,
    );

    expectRawRpcError(response, "invalid_amount");
    await expectUntouched(ana, subscription);
  });

  it("acepta los límites 0,01 y 99.999,99 (también en notación exponencial exacta)", async () => {
    const low = await freshSubscription(ana);
    const high = await freshSubscription(ana);

    const lowResponse = await rawPost(
      RPC_URL,
      { p_subscription_id: low.id, p_billing_period: "2026-02-28", p_amount: "1e-2", p_payment_date: "2026-02-28" },
      ana,
    );
    const highResponse = await rawPost(
      RPC_URL,
      { p_subscription_id: high.id, p_billing_period: "2026-02-28", p_amount: 99999.99, p_payment_date: "2026-02-28" },
      ana,
    );

    expect(lowResponse.status).toBe(200);
    expect(highResponse.status).toBe(200);
    const { data } = await ana.client.from("payments").select("amount").in("subscription_id", [low.id, high.id]);
    expect((data ?? []).map((row) => row.amount).sort((a, b) => a - b)).toEqual([0.01, 99999.99]);
  });
});

describe("RPC: fechas, periodo y observaciones", () => {
  it("fecha de pago de mañana en Europe/Madrid → payment_date_in_future; hoy en Madrid se acepta", async () => {
    const subscription = await freshSubscription(ana);
    const today = todayInMadrid();

    const future = await callRegisterPayment(ana.client, {
      subscriptionId: subscription.id,
      billingPeriod: subscription.next_billing_date,
      amount: 9.99,
      paymentDate: addDays(today, 1),
    });
    expectRpcError(future.error, "payment_date_in_future");
    await expectUntouched(ana, subscription);

    const present = await callRegisterPayment(ana.client, {
      subscriptionId: subscription.id,
      billingPeriod: subscription.next_billing_date,
      amount: 9.99,
      paymentDate: today,
    });
    expect(present.error).toBeNull();
    expect(present.data?.payment_date).toBe(today);
  });

  it.each([
    ["la renovación anterior a la pendiente", "2026-01-31"],
    ["la renovación siguiente a la pendiente", "2026-03-31"],
    ["una fecha que no es del calendario", "2026-02-27"],
  ])("periodo = %s → period_not_pending sin cambios", async (_label, period) => {
    const subscription = await freshSubscription(ana);

    const { error } = await callRegisterPayment(ana.client, {
      subscriptionId: subscription.id,
      billingPeriod: period,
      amount: 9.99,
      paymentDate: "2026-02-28",
    });

    expectRpcError(error, "period_not_pending");
    await expectUntouched(ana, subscription);
  });

  it("periodo nulo → period_not_pending sin cambios", async () => {
    const subscription = await freshSubscription(ana);

    const response = await rawPost(
      RPC_URL,
      { p_subscription_id: subscription.id, p_billing_period: null, p_amount: 9.99, p_payment_date: "2026-02-28" },
      ana,
    );

    expectRawRpcError(response, "period_not_pending");
    await expectUntouched(ana, subscription);
  });

  it("fecha de pago nula → invalid_payment_date sin cambios", async () => {
    const subscription = await freshSubscription(ana);

    const response = await rawPost(
      RPC_URL,
      {
        p_subscription_id: subscription.id,
        p_billing_period: subscription.next_billing_date,
        p_amount: 9.99,
        p_payment_date: null,
      },
      ana,
    );

    expectRawRpcError(response, "invalid_payment_date");
    await expectUntouched(ana, subscription);
  });

  it("observaciones de solo espacios, tabuladores y saltos de línea se guardan como null", async () => {
    const subscription = await freshSubscription(ana);

    const payment = await insertPayment(ana, subscription.id, { notes: " \t\r\n  \n " });

    expect(payment.notes).toBeNull();
  });

  it("500 caracteres (emojis: char_length cuenta puntos de código) con espacios alrededor se aceptan recortados", async () => {
    const subscription = await freshSubscription(ana);
    const notes = "😀".repeat(500);

    const payment = await insertPayment(ana, subscription.id, { notes: `   ${notes}   ` });

    expect(payment.notes).toBe(notes);
  });

  it("501 puntos de código tras recortar → notes_too_long sin cambios", async () => {
    const subscription = await freshSubscription(ana);

    const { error } = await callRegisterPayment(ana.client, {
      subscriptionId: subscription.id,
      billingPeriod: subscription.next_billing_date,
      amount: 9.99,
      paymentDate: "2026-02-28",
      notes: ` ${"😀".repeat(501)} `,
    });

    expectRpcError(error, "notes_too_long");
    await expectUntouched(ana, subscription);
  });
});

describe("RPC: identidad y propiedad", () => {
  it("Bruno no puede pagar una suscripción de Ana aunque conozca su id y su periodo (sin efectos ni filtración)", async () => {
    const subscription = await freshSubscription(ana);

    const response = await rawPost(
      RPC_URL,
      {
        p_subscription_id: subscription.id,
        p_billing_period: subscription.next_billing_date,
        p_amount: 9.99,
        p_payment_date: subscription.next_billing_date,
      },
      bruno,
    );

    expectRawRpcError(response, "subscription_not_found");
    await expectUntouched(ana, subscription);
    expect(await readSubscription(bruno.client, subscription.id)).toBeNull();
  });

  it("una suscripción ajena y una inexistente dan exactamente la misma respuesta", async () => {
    const subscription = await freshSubscription(ana);
    const payload = (id: string) => ({
      p_subscription_id: id,
      p_billing_period: "2026-02-28",
      p_amount: 9.99,
      p_payment_date: "2026-02-28",
    });

    const foreign = await rawPost(RPC_URL, payload(subscription.id), bruno);
    const missing = await rawPost(RPC_URL, payload("00000000-0000-4000-8000-000000000000"), bruno);

    expect(foreign).toEqual(missing);
  });

  it("no acepta parámetros extra (p_user_id) para suplantar al dueño", async () => {
    const subscription = await freshSubscription(ana);

    const response = await rawPost(
      RPC_URL,
      {
        p_subscription_id: subscription.id,
        p_billing_period: subscription.next_billing_date,
        p_amount: 9.99,
        p_payment_date: subscription.next_billing_date,
        p_user_id: ana.id,
      },
      bruno,
    );

    expect(response.status).toBeGreaterThanOrEqual(400);
    await expectUntouched(ana, subscription);
  });

  it("sin sesión la llamada se rechaza con 42501 y no hay efectos", async () => {
    const subscription = await freshSubscription(ana);

    const response = await rawPost(
      RPC_URL,
      {
        p_subscription_id: subscription.id,
        p_billing_period: subscription.next_billing_date,
        p_amount: 9.99,
        p_payment_date: subscription.next_billing_date,
      },
      null,
    );

    expect(response.status).toBe(401);
    expect(errorBody(response.body).code).toBe(PG.insufficientPrivilege);
    await expectUntouched(ana, subscription);
  });

  it("sin auth.uid() (sin claims de JWT) la función responde not_authenticated (Postgres local)", () => {
    if (testEnv.target !== "local") throw new Error("Solo contra el Supabase local de pruebas.");
    const stack = readLocalStackApiUrl();
    if (!stack.ok || !isSameLocalApi(testEnv.supabaseUrl, stack.apiUrl)) {
      throw new Error("El destino de pruebas no es el Supabase local que usa la CLI.");
    }

    // La CLI sale con código 0 e informa del error en su salida JSON.
    let output: string;
    try {
      output = runLocalSupabaseCli([
        "db",
        "query",
        "--agent",
        "no",
        "--output-format",
        "json",
        "select * from public.register_subscription_payment('00000000-0000-4000-8000-000000000000', '2026-01-01', 1, '2026-01-01')",
      ]);
    } catch (error) {
      output = String((error as { stdout?: unknown; stderr?: unknown }).stdout ?? "") + String(error);
    }

    expect(output).toMatch(/not_authenticated/);
  });
});

describe("API directa: el historial y las renovaciones ajenas no se pueden manipular", () => {
  it("Ana no puede insertar, actualizar, mover ni borrar sus propios pagos por la API (42501)", async () => {
    const subscription = await freshSubscription(ana);
    const other = await freshSubscription(ana);
    const payment = await insertPayment(ana, subscription.id);

    const update = await ana.client.from("payments").update({ amount: 0.01 }).eq("id", payment.id).select();
    const move = await ana.client.from("payments").update({ subscription_id: other.id }).eq("id", payment.id).select();
    const remove = await ana.client.from("payments").delete().eq("id", payment.id).select();
    const insert = await ana.client
      .from("payments")
      .insert({ subscription_id: other.id, amount: 1, payment_date: "2026-02-28", billing_period: "2026-02-28" })
      .select();
    const upsert = await ana.client
      .from("payments")
      .upsert({ ...payment, amount: 0.01 })
      .select();

    for (const result of [update, move, remove, insert, upsert]) expectPgError(result.error, PG.insufficientPrivilege);
    expect(await readPayment(ana.client, payment.id)).toEqual(payment);
    expect(await paymentCount(ana, other.id)).toBe(0);
  });

  it("Bruno no puede avanzar ni retrasar la renovación de una suscripción de Ana", async () => {
    const subscription = await freshSubscription(ana);

    const { data, error } = await bruno.client
      .from("subscriptions")
      .update({ next_billing_date: "2026-03-31" })
      .eq("id", subscription.id)
      .select();

    expect(error).toBeNull();
    expect(data).toEqual([]);
    await expectUntouched(ana, subscription);
  });

  it("la API no expone private.add_billing_period ni permite llamarla", async () => {
    const response = await rawPost(
      `${REST_URL}/rpc/add_billing_period`,
      { p_date: "2026-01-31", p_cycle: "monthly", p_anchor_day: 31 },
      ana,
    );

    expect(response.status).toBeGreaterThanOrEqual(400);
  });
});

/** Otro cliente del mismo usuario con una sesión propia (signInWithPassword). */
async function newSession(user: TestUser): Promise<TypedClient> {
  const client = createAnonClient();
  const { error } = await client.auth.signInWithPassword({ email: user.email, password: user.password });
  if (error) throw new Error(`No se pudo abrir otra sesión: ${error.message}`);
  return client;
}

describe("concurrencia (Testing: más clientes, rondas y peticiones obsoletas)", () => {
  const CLIENTS = 8;
  const ROUNDS = 6;
  const ACCEPTED_CONFLICTS = new Set(["period_not_pending", "period_already_paid"]);

  it(`${CLIENTS} sesiones × ${ROUNDS} rondas, con peticiones obsoletas mezcladas: un pago y un avance por ronda`, async () => {
    const sessions = await Promise.all(Array.from({ length: CLIENTS }, () => newSession(ana)));
    const subscription = await freshSubscription(ana);
    let pending = subscription.next_billing_date;
    let previous: string | null = null;

    for (let round = 0; round < ROUNDS; round += 1) {
      const results = await Promise.all(
        sessions.map((client, index) =>
          callRegisterPayment(client, {
            subscriptionId: subscription.id,
            // Un cliente de cada cuatro envía el periodo ya abonado (pestaña obsoleta).
            billingPeriod: previous !== null && index % 4 === 3 ? previous : pending,
            amount: 9.99,
            paymentDate: "2026-02-28",
          }),
        ),
      );

      const successes = results.filter((result) => result.error === null);
      expect(successes).toHaveLength(1);
      expect(successes[0]?.data?.billing_period).toBe(pending);
      for (const result of results) {
        if (result.error === null) continue;
        expect(result.error.code).toBe("P0001");
        expect(ACCEPTED_CONFLICTS.has(result.error.message)).toBe(true);
      }

      const expectedNext = nextBillingDateAfter(pending, "monthly", 31);
      const reread = await readSubscription(ana.client, subscription.id);
      expect(reread?.next_billing_date).toBe(expectedNext);
      expect(await paymentCount(ana, subscription.id)).toBe(round + 1);
      previous = pending;
      pending = expectedNext;
    }

    const { data } = await ana.client
      .from("payments")
      .select("billing_period")
      .eq("subscription_id", subscription.id)
      .order("billing_period");
    expect(data?.map((row) => row.billing_period)).toEqual([
      "2026-02-28",
      "2026-03-31",
      "2026-04-30",
      "2026-05-31",
      "2026-06-30",
      "2026-07-31",
    ]);
  }, 60_000);

  it("pagos simultáneos de suscripciones distintas del mismo usuario se registran todos", async () => {
    const sessions = await Promise.all(Array.from({ length: 5 }, () => newSession(ana)));
    const subscriptions = await Promise.all(sessions.map(() => freshSubscription(ana)));

    const results = await Promise.all(
      subscriptions.map((subscription, index) =>
        callRegisterPayment(sessions[index] as TypedClient, {
          subscriptionId: subscription.id,
          billingPeriod: subscription.next_billing_date,
          amount: 9.99,
          paymentDate: "2026-02-28",
        }),
      ),
    );

    expect(results.map((result) => result.error)).toEqual(subscriptions.map(() => null));
    for (const subscription of subscriptions) {
      expect((await readSubscription(ana.client, subscription.id))?.next_billing_date).toBe("2026-03-31");
      expect(await paymentCount(ana, subscription.id)).toBe(1);
    }
  });

  it("carrera entre registrar un pago y pausar la suscripción: nunca pago sin avance ni avance sin pago", async () => {
    for (let round = 0; round < 5; round += 1) {
      const [payer, pauser] = await Promise.all([newSession(ana), newSession(ana)]);
      const subscription = await freshSubscription(ana);

      const [payment, pause] = await Promise.all([
        callRegisterPayment(payer, {
          subscriptionId: subscription.id,
          billingPeriod: subscription.next_billing_date,
          amount: 9.99,
          paymentDate: "2026-02-28",
        }),
        pauser.from("subscriptions").update({ status: "paused" }).eq("id", subscription.id).select(),
      ]);

      expect(pause.error).toBeNull();
      const reread = await readSubscription(ana.client, subscription.id);
      const count = await paymentCount(ana, subscription.id);
      expect(reread?.status).toBe("paused");
      if (payment.error === null) {
        expect(count).toBe(1);
        expect(reread?.next_billing_date).toBe("2026-03-31");
      } else {
        expectRpcError(payment.error, "subscription_not_active");
        expect(count).toBe(0);
        expect(reread?.next_billing_date).toBe("2026-02-28");
      }
    }
  });
});

// -----------------------------------------------------------------------------
// Paridad TS/SQL frente a una referencia propia de fuerza bruta
// -----------------------------------------------------------------------------

const CYCLE_STEP: Record<BillingCycle, number> = { monthly: 1, quarterly: 3, semiannual: 6, yearly: 12 };

/** Último día del mes contando días hasta que cambia el mes (sin aritmética de calendario). */
function bruteDaysInMonth(year: number, month: number): number {
  let day = 28;
  for (;;) {
    const next = new Date(Date.UTC(year, month - 1, day + 1));
    if (next.getUTCMonth() !== month - 1) return day;
    day += 1;
  }
}

function pad(value: number, length = 2): string {
  return String(value).padStart(length, "0");
}

/** Referencia: avanza `step` meses uno a uno y ajusta el día al ancla. */
function referenceNext(period: string, cycle: BillingCycle, anchor: number): string {
  let year = Number(period.slice(0, 4));
  let month = Number(period.slice(5, 7));
  for (let index = 0; index < CYCLE_STEP[cycle]; index += 1) {
    month += 1;
    if (month === 13) {
      month = 1;
      year += 1;
    }
  }
  return `${pad(year, 4)}-${pad(month)}-${pad(Math.min(anchor, bruteDaysInMonth(year, month)))}`;
}

interface ParityRow {
  period: string;
  cycle: BillingCycle;
  anchor: number;
  next: string;
}

function isParityRow(value: unknown): value is ParityRow {
  if (typeof value !== "object" || value === null) return false;
  const row = value as Record<string, unknown>;
  return (
    typeof row.period === "string" &&
    typeof row.cycle === "string" &&
    typeof row.anchor === "number" &&
    typeof row.next === "string"
  );
}

describe("paridad TS/SQL por fuerza bruta (Testing)", () => {
  // Tramos con fines de mes, bisiestos (2000, 2024, 2028), no bisiesto secular (2100) y cambios de año.
  const RANGES = [
    ["1999-10-01", "2001-03-31"],
    ["2023-10-01", "2025-03-31"],
    ["2027-10-01", "2029-03-31"],
    ["2099-10-01", "2101-03-31"],
  ] as const;

  it("private.add_billing_period coincide con nextBillingDateAfter y con la referencia en todos los periodos y anclas válidos", () => {
    if (testEnv.target !== "local") throw new Error("Solo contra el Supabase local de pruebas.");
    const stack = readLocalStackApiUrl();
    if (!stack.ok || !isSameLocalApi(testEnv.supabaseUrl, stack.apiUrl)) {
      throw new Error("El destino de pruebas no es el Supabase local que usa la CLI.");
    }

    // Periodos válidos: el día es el ancla o, si el ancla no cabe en el mes, su último día.
    const ranges = RANGES.map(([from, to]) => `select generate_series('${from}'::date, '${to}'::date, '1 day')::date`)
      .map((query) => `(${query})`)
      .join(" union all ");
    const sql = [
      `with days (period) as (${ranges}),`,
      "anchors (period, anchor) as (",
      "  select d.period, a.anchor::smallint from days d",
      "  cross join generate_series(1, 31) as a(anchor)",
      "  where a.anchor = extract(day from d.period)",
      "     or (a.anchor > extract(day from d.period)",
      "         and d.period = (date_trunc('month', d.period) + interval '1 month - 1 day')::date)",
      ")",
      "select a.period::text as period, c.cycle::text as cycle, a.anchor::int as anchor,",
      "       private.add_billing_period(a.period, c.cycle, a.anchor)::text as next",
      "from anchors a cross join unnest(enum_range(null::public.billing_cycle)) as c(cycle)",
    ].join("\n");

    const output = runLocalSupabaseCli(["db", "query", "--agent", "no", "--output-format", "json", sql]);
    const rows: unknown = JSON.parse(output);
    if (!Array.isArray(rows) || !rows.every(isParityRow)) throw new Error("Respuesta inesperada de la consulta.");

    // 4 tramos × ~547 días × anclas compatibles × 4 periodicidades.
    expect(rows.length).toBeGreaterThan(8_000);
    const mismatches = rows.filter(
      (row) =>
        row.next !== referenceNext(row.period, row.cycle, row.anchor) ||
        row.next !== nextBillingDateAfter(row.period, row.cycle, row.anchor),
    );
    expect(mismatches.slice(0, 5)).toEqual([]);
  }, 60_000);
});
