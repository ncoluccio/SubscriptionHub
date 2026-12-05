/**
 * Etapa 9 (QA-001 a QA-003, ARCHITECTURE §12.12): la edición de una suscripción no
 * contradice sus pagos. Complementa las regresiones de Testing
 * (`testing-audit-integrity.spec.ts`) comprobando la experiencia: el mensaje de conflicto,
 * que reabrir el formulario muestra los datos actuales y se puede guardar, y los mensajes de
 * cada campo. Cada test usa su propia cuenta; los pagos se registran con la RPC de la app.
 */
import { expect, test, type Page } from "@playwright/test";

import { getRenewalDate } from "@/lib/domain/billing";
import { addDays, todayInMadrid } from "@/lib/domain/dates";

import { createConfirmedAccount, loginAs, type E2EAccount } from "./helpers/auth";
import { signInClient, type UserClient } from "./helpers/categories";
import { addPayment, addSubscription, chooseSubscriptionAction, findSubscription } from "./helpers/subscriptions";

const today = todayInMadrid();

async function setup(label: string, name: string) {
  const account = await createConfirmedAccount(label);
  const client = await signInClient(account);
  const startDate = addDays(today, -40);
  const subscription = await addSubscription(client, {
    name,
    amountCents: 1000,
    startDate,
    nextBillingDate: getRenewalDate(startDate, "monthly", 1),
  });
  return { account, client, subscription };
}

async function openEdit(page: Page, account: E2EAccount, name: string) {
  await loginAs(page, account);
  await page.goto("/subscriptions");
  await chooseSubscriptionAction(page, name, "Editar");
  return page.getByRole("dialog");
}

async function storedRow(client: UserClient, name: string) {
  const row = await findSubscription(client, name);
  if (!row) throw new Error(`No se encontró la suscripción ${name}`);
  return row;
}

test.describe("Edición de una suscripción con pagos (etapa 9)", () => {
  test("una edición obsoleta muestra el conflicto, no guarda nada y al reabrir se edita la versión actual", async ({
    page,
  }) => {
    const { account, client, subscription } = await setup("integrity-conflict", "Conflicto");
    const form = await openEdit(page, account, "Conflicto");

    // Otra pestaña registra el pago de la renovación pendiente con el formulario abierto.
    const { nextBillingDate } = await addPayment(client, subscription);

    await form.getByLabel("Nombre").fill("Conflicto renombrada");
    await form.getByRole("button", { name: "Guardar cambios" }).click();

    await expect(form.getByRole("alert").first()).toContainText("La suscripción ha cambiado mientras la editabas");
    expect(await storedRow(client, "Conflicto")).toMatchObject({ next_billing_date: nextBillingDate });

    // Reabrir: el formulario muestra la renovación actual y la edición se guarda.
    await form.getByRole("button", { name: "Cancelar" }).click();
    await expect(form).toBeHidden();
    await chooseSubscriptionAction(page, "Conflicto", "Editar");
    const fresh = page.getByRole("dialog");
    await expect(fresh.getByLabel("Próxima renovación")).toHaveValue(nextBillingDate);
    await fresh.getByLabel("Nombre").fill("Conflicto renombrada");
    await fresh.getByRole("button", { name: "Guardar cambios" }).click();
    await expect(fresh).toBeHidden();

    expect(await storedRow(client, "Conflicto renombrada")).toMatchObject({ next_billing_date: nextBillingDate });
  });

  test("la próxima renovación no puede ser un periodo abonado ni la fecha de inicio posterior a un pago", async ({
    page,
  }) => {
    const { account, client, subscription } = await setup("integrity-fields", "Campos");
    const paidPeriod = subscription.next_billing_date;
    const { nextBillingDate } = await addPayment(client, subscription, { paymentDate: addDays(today, -35) });
    const form = await openEdit(page, account, "Campos");

    await form.getByLabel("Próxima renovación").fill(paidPeriod);
    await form.getByRole("button", { name: "Guardar cambios" }).click();
    await expect(form.getByText("Esa renovación ya está pagada.", { exact: false }).first()).toBeVisible();
    await expect(form.getByLabel("Próxima renovación")).toHaveAttribute("aria-invalid", "true");

    await form.getByLabel("Próxima renovación").fill(nextBillingDate);
    await form.getByLabel("Fecha de inicio").fill(addDays(today, -20));
    await form.getByRole("button", { name: "Guardar cambios" }).click();
    await expect(
      form.getByText("La fecha de inicio no puede ser posterior a los pagos", { exact: false }).first(),
    ).toBeVisible();
    await expect(form.getByLabel("Fecha de inicio")).toHaveAttribute("aria-invalid", "true");

    expect(await storedRow(client, "Campos")).toMatchObject({
      start_date: subscription.start_date,
      next_billing_date: nextBillingDate,
    });
  });
});
