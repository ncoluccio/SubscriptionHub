/**
 * Auditoría de la etapa 9 (Testing): escenarios E2E completos de §15 de los requisitos de la
 * etapa. Cada escenario es un recorrido de usuario de principio a fin, ejecutable por separado
 * (`npx playwright test tests/e2e/testing-audit-scenarios.spec.ts -g "Escenario 3"`), con su
 * propia cuenta (registro y confirmación reales con Mailpit) y datos ficticios reproducibles.
 * Los datos auxiliares se crean con el cliente del propio usuario (clave publicable, sin
 * service_role) y las fechas se calculan con el dominio desde el «hoy» de Madrid.
 */
import { expect, test, type Page } from "@playwright/test";

import { getAnchorDay, getRenewalDate, nextBillingDateAfter, proposeNextBillingDate } from "@/lib/domain/billing";
import { addDays, formatDate, todayInMadrid } from "@/lib/domain/dates";
import { formatEUR } from "@/lib/domain/money";

import {
  CONFIRMATION_SUBJECT,
  createConfirmedAccount,
  e2eEmail,
  e2ePassword,
  fillSecret,
  hasHorizontalOverflow,
  loginAs,
  openEmailLink,
  submitLogin,
  takeAuthEmailLink,
  AUTH_NAVIGATION_TIMEOUT,
  type E2EAccount,
} from "./helpers/auth";
import { categoryItem, categoryList, signInClient, type UserClient } from "./helpers/categories";
import { expectIndicator } from "./helpers/dashboard";
import {
  addPayment,
  addSubscription,
  chooseSubscriptionAction,
  eur,
  expectSummary,
  findSubscription,
  subscriptionItem,
  visibleSubscriptionNames,
} from "./helpers/subscriptions";

const today = todayInMadrid();

const dialog = (page: Page) => page.getByRole("dialog");
const alertDialog = (page: Page) => page.getByRole("alertdialog");
const notifications = (page: Page) => page.getByRole("region", { name: /Notificaciones/ });

async function newAccount(label: string): Promise<{ account: E2EAccount; client: UserClient }> {
  const account = await createConfirmedAccount(label);
  return { account, client: await signInClient(account) };
}

async function goToSection(page: Page, label: string, heading: string, mobile = false): Promise<void> {
  if (mobile) {
    await page.getByRole("button", { name: "Abrir menú de navegación" }).click();
    await dialog(page).getByRole("link", { name: label }).click();
    await expect(dialog(page)).toBeHidden();
  } else {
    await page
      .getByRole("navigation")
      .getByRole("link", { name: label, exact: true })
      .filter({ visible: true })
      .first()
      .click();
  }
  await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
}

async function createCategoryUI(page: Page, name: string, color: string): Promise<void> {
  await page.getByRole("button", { name: "Nueva categoría" }).click();
  await dialog(page).getByLabel("Nombre").fill(name);
  await dialog(page).getByRole("radio", { name: color }).check();
  await dialog(page).getByRole("button", { name: "Crear categoría" }).click();
  await expect(dialog(page)).toBeHidden();
  await expect(categoryItem(page, name)).toBeVisible();
}

async function createSubscriptionUI(
  page: Page,
  { name, amount, category, cycle }: { name: string; amount: string; category: string; cycle: string },
): Promise<void> {
  await page.getByRole("button", { name: "Nueva suscripción" }).first().click();
  const form = dialog(page);
  await form.getByLabel("Nombre").fill(name);
  await form.getByLabel("Importe (€)").fill(amount);
  await form.getByLabel("Categoría").selectOption({ label: category });
  await form.getByLabel("Periodicidad").selectOption({ label: cycle });
  await form.getByRole("button", { name: "Crear suscripción" }).click();
  await expect(notifications(page).getByText(`Suscripción «${name}» creada.`)).toBeVisible();
  await expect(form).toBeHidden();
}

/** Registra el pago de la renovación pendiente desde el menú de la suscripción (2 pasos). */
async function registerPaymentUI(page: Page, name: string, amount?: string): Promise<void> {
  await chooseSubscriptionAction(page, name, "Registrar pago");
  if (amount) await dialog(page).getByLabel("Importe (€)").fill(amount);
  await dialog(page).getByRole("button", { name: "Continuar" }).click();
  await dialog(page).getByRole("button", { name: "Confirmar pago" }).click();
  await expect(notifications(page).getByText(new RegExp(`Pago de «${name}» registrado`))).toBeVisible();
  await expect(dialog(page)).toBeHidden();
}

async function signOut(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Menú de usuario" }).click();
  await page.getByRole("menu").getByRole("menuitem", { name: "Cerrar sesión" }).click();
  await expect(page).toHaveURL(/\/login\?notice=signed-out$/);
}

test.describe("Auditoría §15: escenarios completos", () => {
  test("Escenario 1: usuario nuevo de principio a fin (registro → datos → pago → logout → login)", async ({ page }) => {
    test.slow();
    const account = { email: e2eEmail("audit-s1"), password: e2ePassword() };

    // Registro y confirmación real con el enlace de Mailpit.
    await page.goto("/register");
    await page.getByLabel("Correo electrónico").filter({ visible: true }).fill(account.email);
    await fillSecret(page.getByLabel("Contraseña", { exact: true }).filter({ visible: true }), account.password);
    await fillSecret(page.getByLabel("Confirmar contraseña").filter({ visible: true }), account.password);
    await page.getByRole("button", { name: "Crear cuenta" }).click();
    await expect(page.getByRole("main").getByRole("status")).toContainText("Te hemos enviado un correo");
    await openEmailLink(page, await takeAuthEmailLink(account.email, CONFIRMATION_SUBJECT));
    await expect(page).toHaveURL(/\/dashboard$/);
    await expectIndicator(page, "Gasto mensual estimado", 0);

    // Categorías predeterminadas (10) y una personalizada.
    await goToSection(page, "Categorías", "Categorías");
    await expect(categoryList(page).getByRole("listitem")).toHaveCount(10);
    await createCategoryUI(page, "Hogar digital", "Turquesa");

    // Suscripción mensual (10,00 €) y anual (120,00 €).
    await goToSection(page, "Suscripciones", "Suscripciones");
    await createSubscriptionUI(page, { name: "Mensual S1", amount: "10", category: "Hogar digital", cycle: "Mensual" });
    await createSubscriptionUI(page, { name: "Anual S1", amount: "120", category: "Software", cycle: "Anual" });
    await expectSummary(page, "Gasto mensual equivalente", 2000);
    await expectSummary(page, "Gasto anual equivalente", 24000);

    // Indicadores del dashboard (solo activas, RN-01 a RN-04).
    await goToSection(page, "Dashboard", "Dashboard");
    await expectIndicator(page, "Gasto mensual estimado", 2000);
    await expectIndicator(page, "Gasto anual estimado", 24000);
    await expectIndicator(page, "Suscripciones activas", "2");

    // Pago de la mensual: la siguiente renovación avanza un periodo desde la abonada.
    await goToSection(page, "Suscripciones", "Suscripciones");
    const firstRenewal = proposeNextBillingDate(today, "monthly", today);
    await expect(subscriptionItem(page, "Mensual S1")).toContainText(formatDate(firstRenewal));
    await registerPaymentUI(page, "Mensual S1");
    const secondRenewal = nextBillingDateAfter(firstRenewal, "monthly", getAnchorDay(today));
    await expect(subscriptionItem(page, "Mensual S1")).toContainText(formatDate(secondRenewal));

    // Historial general.
    await goToSection(page, "Historial de pagos", "Historial de pagos");
    await expect(page.getByRole("main").getByRole("link", { name: /^Ver detalle del pago de Mensual S1/ })).toHaveCount(
      1,
    );

    // Logout y login: los datos persisten.
    await signOut(page);
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login$/);
    await submitLogin(page, account);
    await expect(page).toHaveURL(/\/dashboard$/, { timeout: AUTH_NAVIGATION_TIMEOUT });
    await expectIndicator(page, "Gasto mensual estimado", 2000);
    await expectIndicator(page, "Pagado este mes", 1000);
    await page.reload();
    await expectIndicator(page, "Pagado este mes", 1000);
  });

  test("Escenario 2: gestión (editar importe, pausar, cancelar, reactivar, filtros e indicadores)", async ({
    page,
  }) => {
    const { account, client } = await newAccount("audit-s2");
    await addSubscription(client, { name: "Alfa", amountCents: 1000, cycle: "monthly" });
    await addSubscription(client, { name: "Beta", amountCents: 3000, cycle: "quarterly" });
    await addSubscription(client, { name: "Gamma", amountCents: 12000, cycle: "yearly" });
    await loginAs(page, account);
    await goToSection(page, "Suscripciones", "Suscripciones");
    // 10 × 12 + 30 × 4 + 120 = 360 €/año → 30 €/mes.
    await expectSummary(page, "Gasto anual equivalente", 36000);

    await chooseSubscriptionAction(page, "Alfa", "Editar");
    await dialog(page).getByLabel("Importe (€)").fill("15");
    await dialog(page).getByRole("button", { name: "Guardar cambios" }).click();
    await expect(dialog(page)).toBeHidden();

    await chooseSubscriptionAction(page, "Beta", "Pausar");
    await alertDialog(page).getByRole("button", { name: "Pausar" }).click();
    await expect(subscriptionItem(page, "Beta")).toContainText("Pausada");
    await chooseSubscriptionAction(page, "Gamma", "Cancelar");
    await alertDialog(page).getByRole("button", { name: "Cancelar suscripción" }).click();
    await expect(subscriptionItem(page, "Gamma")).toContainText("Cancelada");
    // Solo Alfa activa: 15 × 12 = 180 €/año.
    await expectSummary(page, "Activas", "1");
    await expectSummary(page, "Gasto anual equivalente", 18000);
    await expectSummary(page, "Gasto mensual equivalente", 1500);

    await chooseSubscriptionAction(page, "Gamma", "Reactivar");
    await alertDialog(page).getByRole("button", { name: "Reactivar" }).click();
    await expect(subscriptionItem(page, "Gamma")).toContainText("Activa");
    expect((await findSubscription(client, "Gamma"))?.cancelled_at).toBeNull();
    await expectSummary(page, "Gasto anual equivalente", 30000);

    // Filtros reflejados en la URL (y al recargar).
    await page.goto("/subscriptions?status=paused");
    await expect.poll(() => visibleSubscriptionNames(page)).toEqual(["Beta"]);
    await page.getByRole("searchbox", { name: "Buscar suscripciones por nombre" }).fill("gam");
    await page.goto("/subscriptions?q=GAM");
    await expect.poll(() => visibleSubscriptionNames(page)).toEqual(["Gamma"]);

    await goToSection(page, "Dashboard", "Dashboard");
    await expectIndicator(page, "Gasto anual estimado", 30000);
    await expectIndicator(page, "Gasto mensual estimado", 2500);
    await expectIndicator(page, "Suscripciones activas", "2");
    await expectIndicator(page, "Pausadas", "1");
    await expectIndicator(page, "Canceladas", "0");
  });

  test("Escenario 3: historial (pago, cambio de precio, otro pago, cancelar, importes históricos)", async ({
    page,
  }) => {
    const { account, client } = await newAccount("audit-s3");
    const startDate = addDays(today, -70);
    const subscription = await addSubscription(client, {
      name: "Histórica",
      amountCents: 1000,
      startDate,
      nextBillingDate: getRenewalDate(startDate, "monthly", 1),
    });
    await loginAs(page, account);
    await goToSection(page, "Suscripciones", "Suscripciones");

    await registerPaymentUI(page, "Histórica");
    await chooseSubscriptionAction(page, "Histórica", "Editar");
    await dialog(page).getByLabel("Importe (€)").fill("12,50");
    await dialog(page).getByRole("button", { name: "Guardar cambios" }).click();
    await expect(dialog(page)).toBeHidden();
    await registerPaymentUI(page, "Histórica");

    await chooseSubscriptionAction(page, "Histórica", "Cancelar");
    await alertDialog(page).getByRole("button", { name: "Cancelar suscripción" }).click();
    await expect(subscriptionItem(page, "Histórica")).toContainText("Cancelada");

    // Detalle: ambos importes históricos, aunque esté cancelada y el precio haya cambiado.
    await page.goto(`/subscriptions/${subscription.id}`);
    const history = page.getByRole("main").getByRole("list", { name: "Pagos de Histórica", exact: true });
    await expect(history.getByRole("listitem")).toHaveCount(2);
    await expect(history).toContainText(eur(1000));
    await expect(history).toContainText(eur(1250));
    const { data: payments } = await client.from("payments").select("amount").eq("subscription_id", subscription.id);
    expect((payments ?? []).map((payment) => Number(payment.amount)).sort()).toEqual([10, 12.5]);

    // Dashboard: gasto registrado incluye la cancelada; el estimado no.
    await goToSection(page, "Dashboard", "Dashboard");
    await expectIndicator(page, "Pagado este mes", 2250);
    await expectIndicator(page, "Gasto mensual estimado", 0);
    await expectIndicator(page, "Canceladas", "1");
  });

  test("Escenario 4: aislamiento entre dos cuentas (UI, ids ajenos y estado real de la BD)", async ({ page }) => {
    const a = await newAccount("audit-s4-a");
    const b = await newAccount("audit-s4-b");
    const { data: categoryA } = await a.client
      .from("categories")
      .insert({ name: "Privada de A", color: "#ef4444" })
      .select()
      .single();
    const subA = await addSubscription(a.client, {
      name: "Secreta de A",
      amountCents: 4321,
      categoryId: categoryA?.id ?? null,
      startDate: addDays(today, -10),
      nextBillingDate: getRenewalDate(addDays(today, -10), "monthly", 1),
    });
    const { paymentId } = await addPayment(a.client, subA);
    await addSubscription(b.client, { name: "Propia de B", amountCents: 500 });

    await loginAs(page, b.account);
    await expectIndicator(page, "Gasto mensual estimado", 500);
    await expectIndicator(page, "Pagado este mes", 0);
    await goToSection(page, "Suscripciones", "Suscripciones");
    await expect.poll(() => visibleSubscriptionNames(page)).toEqual(["Propia de B"]);
    await page.goto(`/subscriptions/${subA.id}`);
    await expect(page.getByRole("heading", { name: "Suscripción no encontrada" })).toBeVisible();
    await expect(page.getByText("Secreta de A")).toHaveCount(0);
    await page.goto(`/payments/${paymentId}`);
    await expect(page.getByRole("heading", { name: "Pago no encontrado" })).toBeVisible();
    await page.goto("/categories");
    await expect(page.getByText("Privada de A")).toHaveCount(0);

    // B intenta consultar, modificar y eliminar los registros de A por id con su sesión real.
    expect((await b.client.from("subscriptions").select("id").eq("id", subA.id)).data).toEqual([]);
    expect((await b.client.from("payments").select("id").eq("id", paymentId)).data).toEqual([]);
    await b.client.from("subscriptions").update({ name: "Robada" }).eq("id", subA.id);
    await b.client.from("subscriptions").delete().eq("id", subA.id);
    await b.client
      .from("categories")
      .delete()
      .eq("id", categoryA?.id ?? "");
    const rpc = await b.client.rpc("register_subscription_payment", {
      p_subscription_id: subA.id,
      p_billing_period: nextBillingDateAfter(subA.next_billing_date, "monthly", subA.billing_anchor_day),
      p_amount: 1,
      p_payment_date: today,
    });
    expect(rpc.error).not.toBeNull();

    // Estado real (cliente de A): nada ha cambiado.
    const after = await a.client.from("subscriptions").select("name, next_billing_date").eq("id", subA.id).single();
    expect(after.data).toEqual({
      name: "Secreta de A",
      next_billing_date: nextBillingDateAfter(subA.next_billing_date, "monthly", subA.billing_anchor_day),
    });
    expect((await a.client.from("payments").select("id").eq("subscription_id", subA.id)).data).toHaveLength(1);
    expect(
      (
        await a.client
          .from("categories")
          .select("id")
          .eq("id", categoryA?.id ?? "")
      ).data,
    ).toHaveLength(1);
  });

  test("Escenario 5: móvil (login, menú, categoría, suscripción, pago, dashboard, tema oscuro y logout)", async ({
    page,
  }) => {
    test.slow();
    await page.setViewportSize({ width: 375, height: 812 });
    const { account } = await newAccount("audit-s5");
    await loginAs(page, account);
    expect(await hasHorizontalOverflow(page)).toBe(false);

    await goToSection(page, "Categorías", "Categorías", true);
    await createCategoryUI(page, "Móvil", "Rosa");
    expect(await hasHorizontalOverflow(page)).toBe(false);

    await goToSection(page, "Suscripciones", "Suscripciones", true);
    await createSubscriptionUI(page, { name: "En el móvil", amount: "4,99", category: "Móvil", cycle: "Mensual" });
    await registerPaymentUI(page, "En el móvil");
    expect(await hasHorizontalOverflow(page)).toBe(false);

    await goToSection(page, "Dashboard", "Dashboard", true);
    await expectIndicator(page, "Gasto mensual estimado", 499);
    await expectIndicator(page, "Pagado este mes", 499);
    expect(await hasHorizontalOverflow(page)).toBe(false);

    await page.getByRole("button", { name: "Cambiar tema" }).click();
    await page.getByRole("menuitemradio", { name: "Oscuro" }).click();
    await expect(page.locator("html")).toHaveClass(/\bdark\b/);
    expect(await hasHorizontalOverflow(page)).toBe(false);
    await expect(page.getByRole("main").getByText(formatEUR(499)).first()).toBeVisible();

    await signOut(page);
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login$/);
  });
});
