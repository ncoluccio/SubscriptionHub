/**
 * Testing, etapa 9 (iteración 2): verificación independiente de las correcciones de QA-001,
 * QA-002 y QA-003 contra el Supabase local de pruebas, con usuarios reales (clave
 * publicable, nunca service_role) y clientes INDEPENDIENTES (dos sesiones distintas de la
 * misma cuenta, como dos pestañas o dispositivos).
 *
 * - Carrera pago/edición con sesiones distintas: ni la edición optimista ni un UPDATE
 *   directo (como hacía la Server Action antes de la corrección) devuelven la renovación a
 *   un periodo pagado.
 * - Vías alternativas al trigger: UPDATE masivo, upsert, cambio simultáneo de fechas,
 *   esquema `private` por la API, cliente anónimo.
 * - Operaciones legítimas que no deben bloquearse: periodicidad, categoría, pausar,
 *   cancelar, reactivar con fecha válida, adelantar el inicio y retrasar la renovación a la vez.
 */
import { createClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { Database } from "@/types/database";

import {
  callRegisterPayment,
  createAnonClient,
  createTestUser,
  deleteAllUserData,
  expectRpcError,
  insertCategory,
  insertPayment,
  insertSubscription,
  readSubscription,
  testEnv,
  type TestUser,
  type TypedClient,
} from "./helpers/supabase";

let ana: TestUser;
let bruno: TestUser;
/** Segunda sesión independiente de Ana (otro cliente, otro token). */
let anaOther: TypedClient;

beforeAll(async () => {
  [ana, bruno] = await Promise.all([createTestUser("tguard-ana"), createTestUser("tguard-bruno")]);
  anaOther = createClient<Database>(testEnv.supabaseUrl, testEnv.publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const signIn = await anaOther.auth.signInWithPassword({ email: ana.email, password: ana.password });
  if (signIn.error) throw new Error(`No se pudo abrir la segunda sesión: ${signIn.error.message}`);
});

afterAll(async () => {
  await anaOther.auth.signOut();
  await deleteAllUserData(ana);
  await deleteAllUserData(bruno);
});

/** Mensual desde el 31/01/2026 con la renovación del 28/02/2026 pendiente. */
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
  if (error) throw new Error(error.message);
  return count ?? 0;
}

describe("carrera pago/edición con sesiones independientes (QA-001, QA-002)", () => {
  it("edición optimista desde otra sesión simultánea al pago: un pago, renovación avanzada (10 rondas)", async () => {
    for (let round = 0; round < 10; round += 1) {
      const subscription = await monthly(ana);
      const [payment, edit] = await Promise.all([
        callRegisterPayment(ana.client, {
          subscriptionId: subscription.id,
          billingPeriod: "2026-02-28",
          amount: subscription.amount,
          paymentDate: "2026-03-01",
        }),
        anaOther
          .from("subscriptions")
          .update({ name: `Ronda ${round}` })
          .eq("id", subscription.id)
          .eq("updated_at", subscription.updated_at)
          .select("id")
          .maybeSingle(),
      ]);
      expect(payment.error).toBeNull();
      expect(edit.error).toBeNull();
      const stored = await readSubscription(ana.client, subscription.id);
      expect(stored?.next_billing_date).toBe("2026-03-31");
      expect(stored?.name).toBe(edit.data ? `Ronda ${round}` : subscription.name);
      expect(await paymentCount(ana.client, subscription.id)).toBe(1);
    }
  });

  it("UPDATE directo (sin versión) que reescribe la renovación antigua: el trigger impide volver al periodo pagado (10 rondas)", async () => {
    for (let round = 0; round < 10; round += 1) {
      const subscription = await monthly(ana);
      const [payment, rewrite] = await Promise.all([
        callRegisterPayment(ana.client, {
          subscriptionId: subscription.id,
          billingPeriod: "2026-02-28",
          amount: subscription.amount,
          paymentDate: "2026-03-01",
        }),
        anaOther
          .from("subscriptions")
          .update({ name: `Directa ${round}`, next_billing_date: "2026-02-28" })
          .eq("id", subscription.id)
          .select("id"),
      ]);
      expect(payment.error).toBeNull();
      // Si el UPDATE llega después del pago, el trigger lo rechaza; si llega antes, no cambia nada relevante.
      if (rewrite.error) expectRpcError(rewrite.error, "next_billing_already_paid");
      const stored = await readSubscription(ana.client, subscription.id);
      expect(stored?.next_billing_date).toBe("2026-03-31");
      expect(await paymentCount(ana.client, subscription.id)).toBe(1);
    }
  });
});

describe("vías alternativas para saltarse el trigger", () => {
  it("UPDATE masivo por user_id: si una fila tiene pagos, la sentencia entera falla y nada cambia", async () => {
    const withPayments = await monthly(ana);
    await insertPayment(ana, withPayments.id, { payment_date: "2026-03-01" });
    const without = await monthly(ana);
    const beforePaid = await readSubscription(ana.client, withPayments.id);

    const { error } = await ana.client
      .from("subscriptions")
      .update({ next_billing_date: "2026-02-28" })
      .in("id", [withPayments.id, without.id])
      .select("id");

    expectRpcError(error, "next_billing_already_paid");
    expect(await readSubscription(ana.client, withPayments.id)).toEqual(beforePaid);
    expect(await readSubscription(ana.client, without.id)).toEqual(without);
  });

  it("upsert (INSERT ... ON CONFLICT DO UPDATE) con una renovación pagada se rechaza", async () => {
    const subscription = await monthly(ana);
    await insertPayment(ana, subscription.id, { payment_date: "2026-03-01" });
    const before = await readSubscription(ana.client, subscription.id);
    if (!before) throw new Error("sin suscripción");

    const { error } = await ana.client
      .from("subscriptions")
      .upsert({
        id: before.id,
        user_id: before.user_id,
        name: before.name,
        amount: before.amount,
        billing_cycle: before.billing_cycle,
        start_date: before.start_date,
        billing_anchor_day: before.billing_anchor_day,
        next_billing_date: "2026-02-28",
      })
      .select("id");

    expect(error).not.toBeNull();
    expect(await readSubscription(ana.client, subscription.id)).toEqual(before);
  });

  it("adelantar el inicio y a la vez devolver la renovación al periodo pagado se rechaza", async () => {
    const subscription = await monthly(ana);
    await insertPayment(ana, subscription.id, { payment_date: "2026-03-01" });
    const before = await readSubscription(ana.client, subscription.id);

    const { error } = await ana.client
      .from("subscriptions")
      .update({ start_date: "2026-01-28", billing_anchor_day: 28, next_billing_date: "2026-02-28" })
      .eq("id", subscription.id)
      .select("id");

    expectRpcError(error, "next_billing_already_paid");
    expect(await readSubscription(ana.client, subscription.id)).toEqual(before);
  });

  it("la función del trigger no es invocable por la API (esquema private) ni por RPC pública", async () => {
    const viaPrivate = await ana.loose.schema("private" as never).rpc("guard_subscription_paid_periods" as never);
    expect(viaPrivate.error).not.toBeNull();
    const viaPublic = await ana.loose.rpc("guard_subscription_paid_periods" as never);
    expect(viaPublic.error).not.toBeNull();
  });

  it("anónimo y Bruno no pueden mover la renovación de Ana", async () => {
    const subscription = await monthly(ana);
    await insertPayment(ana, subscription.id, { payment_date: "2026-03-01" });
    const before = await readSubscription(ana.client, subscription.id);

    const anon = await createAnonClient()
      .from("subscriptions")
      .update({ next_billing_date: "2026-04-30" })
      .eq("id", subscription.id)
      .select("id");
    expect(anon.data ?? []).toHaveLength(0);
    const other = await bruno.client
      .from("subscriptions")
      .update({ next_billing_date: "2026-04-30" })
      .eq("id", subscription.id)
      .select("id");
    expect(other.error).toBeNull();
    expect(other.data).toHaveLength(0);
    expect(await readSubscription(ana.client, subscription.id)).toEqual(before);
  });
});

describe("operaciones legítimas con pagos que no deben bloquearse", () => {
  it("cambiar la periodicidad (con renovación alineada y posterior al último pago) y la categoría", async () => {
    const subscription = await monthly(ana);
    await insertPayment(ana, subscription.id, { payment_date: "2026-03-01" });
    const category = await insertCategory(ana);

    const quarterly = await ana.client
      .from("subscriptions")
      .update({ billing_cycle: "quarterly", next_billing_date: "2026-04-30", category_id: category.id })
      .eq("id", subscription.id)
      .select("billing_cycle, next_billing_date, category_id")
      .single();
    expect(quarterly.error).toBeNull();
    expect(quarterly.data).toEqual({
      billing_cycle: "quarterly",
      next_billing_date: "2026-04-30",
      category_id: category.id,
    });

    const paid = await callRegisterPayment(ana.client, {
      subscriptionId: subscription.id,
      billingPeriod: "2026-04-30",
      amount: subscription.amount,
      paymentDate: "2026-04-30",
    });
    expect(paid.error).toBeNull();
    expect(paid.data?.next_billing_date).toBe("2026-07-31");
  });

  it("pausar, cancelar y reactivar con una renovación posterior al último pago", async () => {
    const subscription = await monthly(ana);
    await insertPayment(ana, subscription.id, { payment_date: "2026-03-01" });

    const paused = await ana.client
      .from("subscriptions")
      .update({ status: "paused" })
      .eq("id", subscription.id)
      .select("status")
      .single();
    expect(paused.error).toBeNull();

    const cancelled = await ana.client
      .from("subscriptions")
      .update({ status: "cancelled", cancelled_at: new Date().toISOString() })
      .eq("id", subscription.id)
      .select("status")
      .single();
    expect(cancelled.error).toBeNull();

    const reactivated = await ana.client
      .from("subscriptions")
      .update({ status: "active", cancelled_at: null, next_billing_date: "2026-05-31" })
      .eq("id", subscription.id)
      .select("status, next_billing_date")
      .single();
    expect(reactivated.error).toBeNull();
    expect(reactivated.data).toEqual({ status: "active", next_billing_date: "2026-05-31" });
    expect(await paymentCount(ana.client, subscription.id)).toBe(1);
  });

  it("adelantar el inicio y retrasar la renovación a la vez se acepta", async () => {
    const subscription = await monthly(ana);
    await insertPayment(ana, subscription.id, { payment_date: "2026-03-01" });

    const { data, error } = await ana.client
      .from("subscriptions")
      .update({ start_date: "2025-12-31", billing_anchor_day: 31, next_billing_date: "2026-05-31" })
      .eq("id", subscription.id)
      .select("start_date, next_billing_date")
      .single();

    expect(error).toBeNull();
    expect(data).toEqual({ start_date: "2025-12-31", next_billing_date: "2026-05-31" });
  });

  it("varios pagos seguidos por la RPC siguen funcionando con el trigger activo", async () => {
    const subscription = await monthly(ana);
    let period = "2026-02-28";
    const expected = ["2026-03-31", "2026-04-30", "2026-05-31"];
    for (const next of expected) {
      const paid = await callRegisterPayment(ana.client, {
        subscriptionId: subscription.id,
        billingPeriod: period,
        amount: subscription.amount,
        paymentDate: period,
      });
      expect(paid.error).toBeNull();
      expect(paid.data?.next_billing_date).toBe(next);
      period = next;
    }
    expect(await paymentCount(ana.client, subscription.id)).toBe(3);
  });
});
