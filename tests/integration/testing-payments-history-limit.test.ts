/**
 * Regresión H1 etapa 6 (Testing, iteración 1): el historial de `/payments` y el «Gasto real
 * registrado» deben cubrir TODOS los pagos del usuario.
 *
 * `listPaymentsPageData` lee los pagos con una sola petición a PostgREST sin paginar ni
 * ordenar, y PostgREST corta cualquier respuesta en `max_rows` (1000 en
 * `supabase/config.jsonc` y en Supabase alojado). Con más de 1000 pagos el listado, el
 * contador y los totales (mes, año, histórico) se calculan en silencio sobre un
 * subconjunto arbitrario, y los pagos más recientes pueden no aparecer.
 *
 * Se llama a la función real de `src/features/payments/queries.ts`; solo se sustituye la
 * fábrica del cliente de servidor (`@/lib/supabase/server`, que depende de las cookies de
 * Next) por el cliente con la sesión real del usuario: misma clave publicable, mismo RLS.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { listPaymentsPageData } from "@/features/payments/queries";
import { summarizePayments } from "@/lib/domain/payments";

import {
  callRegisterPayment,
  createTestUser,
  deleteAllUserData,
  insertSubscription,
  type TestUser,
  type TypedClient,
} from "./helpers/supabase";

const server = vi.hoisted(() => ({ client: null as unknown }));

vi.mock("@/lib/supabase/server", () => ({
  createClient: () => Promise.resolve(server.client),
}));

const SUBSCRIPTIONS = 11;
const PAYMENTS_PER_SUBSCRIPTION = 91; // 11 × 91 = 1001 pagos (uno más que max_rows)
const TOTAL = SUBSCRIPTIONS * PAYMENTS_PER_SUBSCRIPTION;

let user: TestUser;

/** Paga en orden las renovaciones mensuales desde 15/01/2000 (cada pago avanza un mes). */
async function payMonthly(client: TypedClient, subscriptionId: string): Promise<void> {
  for (let index = 0; index < PAYMENTS_PER_SUBSCRIPTION; index += 1) {
    const year = 2000 + Math.floor(index / 12);
    const month = String((index % 12) + 1).padStart(2, "0");
    const period = `${year}-${month}-15`;
    const { error } = await callRegisterPayment(client, {
      subscriptionId,
      billingPeriod: period,
      amount: 1,
      paymentDate: period,
    });
    if (error) throw new Error(`No se pudo registrar el pago ${period}: ${error.message}`);
  }
}

beforeAll(async () => {
  user = await createTestUser("tpay-limit");
  server.client = user.client;
  const subscriptions = await Promise.all(
    Array.from({ length: SUBSCRIPTIONS }, () =>
      insertSubscription(user, {
        start_date: "2000-01-15",
        billing_anchor_day: 15,
        next_billing_date: "2000-01-15",
      }),
    ),
  );
  await Promise.all(subscriptions.map((subscription) => payMonthly(user.client, subscription.id)));
}, 300_000);

afterAll(async () => {
  await deleteAllUserData(user);
});

describe("historial de pagos con más de 1000 pagos (H1 etapa 6)", () => {
  it("la BD tiene los 1001 pagos (precondición)", async () => {
    const { count, error } = await user.client
      .from("payments")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id);

    expect(error).toBeNull();
    expect(count).toBe(TOTAL);
  });

  it("listPaymentsPageData devuelve todos los pagos y el resumen los cuenta todos", async () => {
    const result = await listPaymentsPageData(user.id);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.payments).toHaveLength(TOTAL);
    const summary = summarizePayments(result.data.payments, "2026-12-03");
    expect(summary.count).toBe(TOTAL);
    expect(summary.totalCents).toBe(TOTAL * 100);
  });

  it("el pago más reciente aparece el primero", async () => {
    const result = await listPaymentsPageData(user.id);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    // Último periodo pagado: 15/07/2007 (91.º mes desde 01/2000).
    expect(result.data.payments[0]?.paymentDate).toBe("2007-07-15");
  });
});
