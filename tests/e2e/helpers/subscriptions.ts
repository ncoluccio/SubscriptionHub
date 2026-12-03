/**
 * Preparación de datos y selectores de los E2E de suscripciones. Los datos auxiliares se
 * crean con el cliente del PROPIO usuario de prueba (clave publicable +
 * `signInWithPassword`, RLS aplicada), nunca con service_role. Las fechas se calculan con
 * las funciones de dominio a partir del "hoy" real en Europe/Madrid, así que los tests no
 * dependen del día en que se ejecutan.
 */
import { expect, type Locator, type Page } from "@playwright/test";

import { getAnchorDay, proposeNextBillingDate, type BillingCycle, type SubscriptionStatus } from "@/lib/domain/billing";
import { todayInMadrid } from "@/lib/domain/dates";
import { formatEUR, fromCents } from "@/lib/domain/money";
import type { Tables } from "@/types/database";

import type { UserClient } from "./categories";

export interface SubscriptionFixture {
  name: string;
  amountCents?: number;
  cycle?: BillingCycle;
  status?: SubscriptionStatus;
  startDate?: string;
  /** Por defecto, la próxima renovación propuesta (primera del calendario ≥ hoy). */
  nextBillingDate?: string;
  categoryId?: string | null;
  description?: string | null;
  websiteUrl?: string | null;
}

/** Crea una suscripción coherente con las checks de la BD (fixture) y la devuelve. */
export async function addSubscription(
  client: UserClient,
  fixture: SubscriptionFixture,
): Promise<Tables<"subscriptions">> {
  const today = todayInMadrid();
  const cycle = fixture.cycle ?? "monthly";
  const startDate = fixture.startDate ?? today;
  const status = fixture.status ?? "active";
  const { data, error } = await client
    .from("subscriptions")
    .insert({
      name: fixture.name,
      amount: fromCents(fixture.amountCents ?? 999),
      billing_cycle: cycle,
      status,
      start_date: startDate,
      billing_anchor_day: getAnchorDay(startDate),
      next_billing_date: fixture.nextBillingDate ?? proposeNextBillingDate(startDate, cycle, today),
      category_id: fixture.categoryId ?? null,
      cancelled_at: status === "cancelled" ? new Date().toISOString() : null,
      description: fixture.description ?? null,
      website_url: fixture.websiteUrl ?? null,
    })
    .select()
    .single();
  if (error) throw new Error(`No se pudo crear la suscripción de prueba: ${error.message}`);
  return data;
}

/**
 * Registra (fixture) el pago de la renovación pendiente de la suscripción con la misma
 * función que usa la app (`register_subscription_payment`, etapa 6; los inserts directos
 * en `payments` se rechazan): periodo = `next_billing_date` almacenada, importe = precio
 * actual y fecha de pago = hoy (o la fecha indicada). La suscripción debe estar activa y
 * `subscription` reflejar su renovación pendiente actual. Devuelve la nueva renovación.
 */
export async function addPayment(
  client: UserClient,
  subscription: Tables<"subscriptions">,
  { amount, paymentDate, notes }: { amount?: number; paymentDate?: string; notes?: string } = {},
): Promise<{ paymentId: string; nextBillingDate: string }> {
  const { data, error } = await client
    .rpc("register_subscription_payment", {
      p_subscription_id: subscription.id,
      p_billing_period: subscription.next_billing_date,
      p_amount: amount ?? subscription.amount,
      p_payment_date: paymentDate ?? todayInMadrid(),
      p_notes: notes,
    })
    .single();
  if (error) throw new Error(`No se pudo registrar el pago de prueba: ${error.message}`);
  return { paymentId: data.payment_id, nextBillingDate: data.next_billing_date };
}

/** Suscripción del usuario por nombre exacto (o `null`). */
export async function findSubscription(client: UserClient, name: string) {
  const { data, error } = await client.from("subscriptions").select("*").eq("name", name);
  if (error) throw new Error(`No se pudo leer la suscripción: ${error.message}`);
  return data[0] ?? null;
}

/** Lista de suscripciones de la página. */
export function subscriptionList(page: Page): Locator {
  return page.getByRole("main").getByRole("list", { name: "Suscripciones" });
}

/** Tarjeta de una suscripción por su nombre exacto. */
export function subscriptionItem(page: Page, name: string): Locator {
  return subscriptionList(page).getByRole("listitem", { name, exact: true });
}

/** Nombres de las suscripciones visibles, en el orden de la página. */
export async function visibleSubscriptionNames(page: Page): Promise<string[]> {
  return subscriptionList(page).getByRole("heading", { level: 3 }).allInnerTexts();
}

/** Abre el menú de acciones de una suscripción y elige una acción. */
export async function chooseSubscriptionAction(
  page: Page,
  name: string,
  action:
    "Ver detalle" | "Ver historial" | "Registrar pago" | "Editar" | "Pausar" | "Cancelar" | "Reactivar" | "Eliminar",
): Promise<void> {
  await page.getByRole("button", { name: `Acciones de ${name}`, exact: true }).click();
  await page.getByRole("menuitem", { name: action, exact: true }).click();
}

/** Texto de un importe tal y como lo muestra la app (con los espacios normalizados). */
export function eur(cents: number): string {
  return formatEUR(cents).replace(/[  ]/g, " ");
}

/**
 * Comprueba un valor de los totales generales («Totales generales»: cada tarjeta tiene
 * como nombre accesible «<título>: <valor>»). Los importes se pasan en céntimos y se
 * formatean igual que la app.
 */
export async function expectSummary(
  page: Page,
  title: "Suscripciones" | "Activas" | "Gasto mensual equivalente" | "Gasto anual equivalente",
  value: number | string,
): Promise<void> {
  const text = typeof value === "number" ? formatEUR(value) : value;
  const summary = page.getByRole("main").getByRole("region", { name: "Totales generales" });
  await expect(summary.getByRole("listitem", { name: `${title}: ${text}`, exact: true })).toBeVisible();
}

/** Espera a que el listado muestre el texto del contador. */
export async function expectSubscriptionCount(page: Page, text: string): Promise<void> {
  await expect(page.getByRole("main").getByText(text, { exact: true })).toBeVisible();
}
