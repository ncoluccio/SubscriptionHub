/**
 * Auditoría de la etapa 9 (Testing): integridad de la renovación pendiente al EDITAR una
 * suscripción con pagos (§12 y §13 de los requisitos de la etapa: renovaciones correctas,
 * peticiones obsoletas, «sin renovación sin pago»).
 *
 * `updateSubscription` (src/features/subscriptions/actions.ts) escribe siempre
 * `next_billing_date` con el valor que envía el formulario, sin comprobar que la suscripción
 * no haya cambiado desde que se abrió el diálogo ni que esa renovación no esté ya abonada.
 * Estas pruebas reproducen los hallazgos QA-001 a QA-003 de docs/QA_REPORT.md y deben seguir
 * fallando hasta que se corrijan.
 *
 * Cada test usa su propia cuenta (registro y confirmación reales con Mailpit); los datos
 * auxiliares se crean con el cliente del propio usuario (sin service_role) y los pagos con la
 * misma RPC que la app. Las fechas se calculan con el dominio desde el «hoy» de Madrid.
 */
import { expect, test, type Page } from "@playwright/test";

import { getRenewalDate } from "@/lib/domain/billing";
import { addDays, todayInMadrid } from "@/lib/domain/dates";
import type { Tables } from "@/types/database";

import { createConfirmedAccount, loginAs, type E2EAccount } from "./helpers/auth";
import { signInClient, type UserClient } from "./helpers/categories";
import { addPayment, addSubscription, chooseSubscriptionAction, findSubscription } from "./helpers/subscriptions";

const today = todayInMadrid();

async function newAccount(label: string): Promise<{ account: E2EAccount; client: UserClient }> {
  const account = await createConfirmedAccount(label);
  return { account, client: await signInClient(account) };
}

/** Mensual iniciada hace `daysAgo` días, con su PRIMERA renovación pendiente. */
async function addPastMonthly(client: UserClient, name: string, daysAgo: number): Promise<Tables<"subscriptions">> {
  const startDate = addDays(today, -daysAgo);
  return addSubscription(client, {
    name,
    amountCents: 1000,
    startDate,
    nextBillingDate: getRenewalDate(startDate, "monthly", 1),
  });
}

async function openSubscriptions(page: Page, account: E2EAccount): Promise<void> {
  await loginAs(page, account);
  await page.goto("/subscriptions");
  await expect(page.getByRole("heading", { level: 1, name: "Suscripciones" })).toBeVisible();
}

async function paymentsOf(client: UserClient, subscriptionId: string) {
  const { data, error } = await client.from("payments").select("billing_period").eq("subscription_id", subscriptionId);
  if (error) throw new Error(`No se pudieron leer los pagos: ${error.message}`);
  return data;
}

test.describe("Auditoría: la edición no puede deshacer ni falsear la renovación pendiente", () => {
  // QA-001 (HIGH): un formulario de edición abierto antes de registrar un pago (otra pestaña)
  // reescribe la renovación ya abonada al guardar otro campo.
  test("QA-001: guardar una edición obsoleta no devuelve la renovación a un periodo ya pagado", async ({ page }) => {
    const { account, client } = await newAccount("audit-stale-edit");
    const subscription = await addPastMonthly(client, "Obsoleta", 40);
    await openSubscriptions(page, account);

    await chooseSubscriptionAction(page, "Obsoleta", "Editar");
    const form = page.getByRole("dialog");
    await expect(form.getByLabel("Próxima renovación")).toHaveValue(subscription.next_billing_date);

    // Otra pestaña registra el pago de la renovación pendiente.
    const { nextBillingDate } = await addPayment(client, subscription);
    expect(nextBillingDate).not.toBe(subscription.next_billing_date);

    // El diálogo obsoleto solo cambia el nombre y guarda.
    await form.getByLabel("Nombre").fill("Obsoleta renombrada");
    await form.getByRole("button", { name: "Guardar cambios" }).click();

    // Se espera a que el guardado termine (diálogo cerrado o error en línea) antes de leer la BD.
    await expect(async () => {
      const settled = !(await form.isVisible()) || (await form.getByRole("alert").count()) > 0;
      expect(settled).toBe(true);
    }).toPass();

    // Esperado: la edición se rechaza por obsoleta o, si se guarda, la renovación pendiente
    // sigue siendo la siguiente a la abonada. Nunca vuelve al periodo ya pagado.
    const { data: row } = await client
      .from("subscriptions")
      .select("next_billing_date")
      .eq("id", subscription.id)
      .single();
    expect(row?.next_billing_date).toBe(nextBillingDate);
    expect(await paymentsOf(client, subscription.id)).toHaveLength(1);
  });

  // QA-002 (MEDIUM): el formulario acepta como próxima renovación un periodo ya abonado; la
  // suscripción queda «Vencida» y su pago es imposible (`period_already_paid`).
  test("QA-002: no se puede fijar como próxima renovación un periodo ya abonado", async ({ page }) => {
    const { account, client } = await newAccount("audit-paid-period");
    const subscription = await addPastMonthly(client, "Abonada", 40);
    const paidPeriod = subscription.next_billing_date;
    const { nextBillingDate } = await addPayment(client, subscription);
    await openSubscriptions(page, account);

    await chooseSubscriptionAction(page, "Abonada", "Editar");
    const form = page.getByRole("dialog");
    await expect(form.getByLabel("Próxima renovación")).toHaveValue(nextBillingDate);
    await form.getByLabel("Próxima renovación").fill(paidPeriod);
    await form.getByRole("button", { name: "Guardar cambios" }).click();

    // Esperado: error en línea y la renovación pendiente intacta.
    await expect(form.getByRole("alert").first()).toBeVisible();
    expect((await findSubscription(client, "Abonada"))?.next_billing_date).toBe(nextBillingDate);
  });

  // QA-003 (MEDIUM): la fecha de inicio puede moverse después de pagos ya registrados, y el
  // historial queda con pagos anteriores al inicio (RN-10 exige pago ≥ inicio).
  test("QA-003: no se puede mover la fecha de inicio después de un pago registrado", async ({ page }) => {
    const { account, client } = await newAccount("audit-start-after-pay");
    const subscription = await addPastMonthly(client, "Inicio", 40);
    const paymentDate = addDays(today, -35);
    await addPayment(client, subscription, { paymentDate });
    await openSubscriptions(page, account);

    await chooseSubscriptionAction(page, "Inicio", "Editar");
    const form = page.getByRole("dialog");
    await form.getByLabel("Fecha de inicio").fill(addDays(today, -20));
    await form.getByRole("button", { name: "Guardar cambios" }).click();

    // Esperado: error en línea y la fecha de inicio sin cambios (ningún pago anterior al inicio).
    await expect(form.getByRole("alert").first()).toBeVisible();
    const row = await findSubscription(client, "Inicio");
    expect(row?.start_date).toBe(subscription.start_date);
    expect(row && row.start_date <= paymentDate).toBe(true);
  });
});
