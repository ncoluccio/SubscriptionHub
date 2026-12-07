/**
 * Preparación de datos y selectores de los E2E del dashboard (etapa 7). Los datos se crean
 * con el cliente del PROPIO usuario de prueba (clave publicable, RLS) y los pagos con la
 * misma RPC que la app (`addPayment`). Las fechas se calculan con el dominio a partir del
 * "hoy" real en Europe/Madrid, así que los tests no dependen del día en que se ejecutan.
 */
import { expect, type Locator, type Page } from "@playwright/test";

import { CYCLE_MONTHS, getRenewalDate, type BillingCycle } from "@/lib/domain/billing";
import { shiftMonth } from "@/lib/domain/dashboard";
import { daysInMonth, parseIsoDate, toIsoDate } from "@/lib/domain/dates";
import { formatEUR } from "@/lib/domain/money";
import type { Tables } from "@/types/database";

import type { UserClient } from "./categories";
import { addPayment, addSubscription, type SubscriptionFixture } from "./subscriptions";

/**
 * Fecha de inicio cuya renovación número n (n ≥ 1) es exactamente `target` (calendario de la
 * BD, D5): así la renovación pendiente almacenada cae en el día exacto que necesita el test,
 * también en fines de mes y bisiestos.
 */
export function startFor(target: string, cycle: BillingCycle): string {
  const parts = parseIsoDate(target);
  if (!parts) throw new Error(`Fecha no válida: ${target}`);
  for (let n = 1; n <= 12; n += 1) {
    const month = shiftMonth(parts, -n * CYCLE_MONTHS[cycle]);
    for (let day = daysInMonth(month.year, month.month); day >= 1; day -= 1) {
      const start = toIsoDate({ ...month, day });
      if (getRenewalDate(start, cycle, n) === target) return start;
    }
  }
  throw new Error(`Sin fecha de inicio para ${target}`);
}

/** Suscripción cuya renovación pendiente almacenada es exactamente `nextBillingDate`. */
export async function addSubscriptionDue(
  client: UserClient,
  fixture: SubscriptionFixture & { nextBillingDate: string },
): Promise<Tables<"subscriptions">> {
  const cycle = fixture.cycle ?? "monthly";
  return addSubscription(client, { ...fixture, cycle, startDate: startFor(fixture.nextBillingDate, cycle) });
}

/** Registra pagos consecutivos de la suscripción (renovación pendiente cada vez). */
export async function payInOrder(
  client: UserClient,
  subscription: Tables<"subscriptions">,
  payments: readonly { date: string; cents: number }[],
): Promise<Tables<"subscriptions">> {
  let current = subscription;
  for (const payment of payments) {
    const { nextBillingDate } = await addPayment(client, current, {
      paymentDate: payment.date,
      amount: payment.cents / 100,
    });
    current = { ...current, next_billing_date: nextBillingDate };
  }
  return current;
}

/** Cancela una suscripción (fixture; RN-09). */
export async function cancelSubscription(client: UserClient, id: string): Promise<void> {
  const { error } = await client
    .from("subscriptions")
    .update({ status: "cancelled", cancelled_at: new Date().toISOString() })
    .eq("id", id);
  if (error) throw new Error(`No se pudo cancelar la suscripción de prueba: ${error.message}`);
}

/** Fecha con el día `day` del mes natural desplazado `delta` meses respecto al de `today`. */
export function dayOfMonthOffset(today: string, delta: number, day: number): string {
  const parts = parseIsoDate(today);
  if (!parts) throw new Error(`Fecha no válida: ${today}`);
  return toIsoDate({ ...shiftMonth(parts, delta), day });
}

/** Región del dashboard por el nombre de su encabezado. */
export function dashboardRegion(page: Page, name: string | RegExp): Locator {
  return page.getByRole("main").getByRole("region", { name });
}

/**
 * Comprueba una tarjeta de indicador (su nombre accesible es «<título>: <valor>»). Los
 * importes se pasan en céntimos y se formatean igual que la app.
 */
export async function expectIndicator(page: Page, title: string, value: number | string): Promise<void> {
  const text = typeof value === "number" ? formatEUR(value) : value;
  await expect(page.getByRole("main").getByRole("listitem", { name: `${title}: ${text}`, exact: true })).toBeVisible();
}

/** Nombres de los elementos de una lista del dashboard, en orden. */
export async function listItemNames(list: Locator): Promise<string[]> {
  return list.getByRole("listitem").evaluateAll((items) => items.map((item) => item.getAttribute("aria-label") ?? ""));
}
