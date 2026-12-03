/**
 * Concurrencia del registro de pagos (etapa 6, RN-11, D17): varios clientes INDEPENDIENTES
 * del mismo usuario (cada uno con su propia sesión, como varias pestañas o dispositivos)
 * llaman a la vez a `register_subscription_payment` para el mismo periodo.
 *
 * La función bloquea la fila de la suscripción (`select ... for update`): solo una llamada
 * registra el pago; las demás esperan y, al releer la fila, ven que el periodo ya no está
 * pendiente (`period_not_pending`) o chocan con el índice único (`period_already_paid`).
 * Se repite varias rondas para no depender de un orden de llegada concreto.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  callRegisterPayment,
  createAnonClient,
  createTestUser,
  deleteAllUserData,
  expectRpcError,
  insertSubscription,
  readSubscription,
  type TestUser,
  type TypedClient,
} from "./helpers/supabase";

const PARALLEL_CLIENTS = 4;
const ROUNDS = 5;

let ana: TestUser;
let sessions: TypedClient[];

/** Otro cliente del mismo usuario con una sesión propia (signInWithPassword). */
async function newSession(user: TestUser): Promise<TypedClient> {
  const client = createAnonClient();
  const { error } = await client.auth.signInWithPassword({ email: user.email, password: user.password });
  if (error) throw new Error(`No se pudo abrir otra sesión de ${user.email}: ${error.message}`);
  return client;
}

beforeAll(async () => {
  ana = await createTestUser("paycon-ana");
  sessions = await Promise.all(Array.from({ length: PARALLEL_CLIENTS }, () => newSession(ana)));
});

afterAll(async () => {
  await deleteAllUserData(ana);
});

async function paymentsOf(subscriptionId: string) {
  const { data, error } = await ana.client
    .from("payments")
    .select("billing_period")
    .eq("subscription_id", subscriptionId);
  if (error) throw new Error(`No se pudieron leer los pagos: ${error.message}`);
  return data;
}

describe("registro concurrente del mismo periodo", () => {
  it.each(Array.from({ length: ROUNDS }, (_, index) => index + 1))(
    "ronda %i: exactamente una llamada registra el pago y la renovación avanza una sola vez",
    async () => {
      const subscription = await insertSubscription(ana);
      expect(subscription.next_billing_date).toBe("2026-02-28");

      const results = await Promise.all(
        sessions.map((client) =>
          callRegisterPayment(client, {
            subscriptionId: subscription.id,
            billingPeriod: "2026-02-28",
            amount: 9.99,
            paymentDate: "2026-03-01",
          }),
        ),
      );

      const succeeded = results.filter((result) => result.error === null);
      const failed = results.filter((result) => result.error !== null);
      expect(succeeded).toHaveLength(1);
      expect(succeeded[0]?.data).toMatchObject({ billing_period: "2026-02-28", next_billing_date: "2026-03-31" });
      expect(failed).toHaveLength(PARALLEL_CLIENTS - 1);
      for (const { error } of failed) {
        expect(["period_not_pending", "period_already_paid"]).toContain(error?.message);
        expectRpcError(error, error?.message === "period_already_paid" ? "period_already_paid" : "period_not_pending");
      }

      expect(await paymentsOf(subscription.id)).toEqual([{ billing_period: "2026-02-28" }]);
      expect((await readSubscription(ana.client, subscription.id))?.next_billing_date).toBe("2026-03-31");
    },
  );

  it("una petición obsoleta (formulario abierto antes de otro pago) no abona la renovación siguiente", async () => {
    const subscription = await insertSubscription(ana);
    // Dos pestañas abren el diálogo con el periodo pendiente 28/02; la primera confirma.
    const first = await callRegisterPayment(sessions[0] ?? ana.client, {
      subscriptionId: subscription.id,
      billingPeriod: "2026-02-28",
      amount: 9.99,
      paymentDate: "2026-03-01",
    });
    expect(first.error).toBeNull();

    // La segunda confirma después con el periodo que vio (ya abonado): se rechaza y NO se
    // registra el 31/03 en su lugar.
    const stale = await callRegisterPayment(sessions[1] ?? ana.client, {
      subscriptionId: subscription.id,
      billingPeriod: "2026-02-28",
      amount: 9.99,
      paymentDate: "2026-03-01",
    });

    expectRpcError(stale.error, "period_not_pending");
    expect(await paymentsOf(subscription.id)).toEqual([{ billing_period: "2026-02-28" }]);
    expect((await readSubscription(ana.client, subscription.id))?.next_billing_date).toBe("2026-03-31");
  });

  it("periodos distintos de suscripciones distintas en paralelo se registran todos", async () => {
    const subscriptions = await Promise.all(sessions.map(() => insertSubscription(ana)));

    const results = await Promise.all(
      subscriptions.map((subscription, index) =>
        callRegisterPayment(sessions[index] ?? ana.client, {
          subscriptionId: subscription.id,
          billingPeriod: subscription.next_billing_date,
          amount: 9.99,
          paymentDate: "2026-03-01",
        }),
      ),
    );

    expect(results.map((result) => result.error)).toEqual(subscriptions.map(() => null));
    for (const subscription of subscriptions) {
      expect((await readSubscription(ana.client, subscription.id))?.next_billing_date).toBe("2026-03-31");
    }
  });
});
