/**
 * E2E de pagos (etapa 6, RF-04, RN-10 a RN-12): registro desde el listado, el detalle y el
 * historial (valores por defecto, validación, previsualización, cancelación, confirmación,
 * conflicto y doble clic), historial general con indicadores, filtros, orden y URL,
 * detalle del pago, historial por suscripción (cancelada, cambio de precio), seguridad y
 * responsive. Cada test usa su propia cuenta (registro + confirmación real con Mailpit),
 * que el globalSetup/globalTeardown borra. Los datos auxiliares se crean con el cliente
 * del propio usuario (sin service_role; los pagos con la misma RPC que la app) y las
 * fechas se calculan con las funciones de dominio a partir del "hoy" real en Madrid.
 */
import { expect, test, type Page } from "@playwright/test";

import { paymentDateBeforeStartMessage } from "@/features/payments/schemas";
import { getRenewalDate, nextBillingDateAfter } from "@/lib/domain/billing";
import { addDays, formatDate, todayInMadrid } from "@/lib/domain/dates";
import { formatEUR } from "@/lib/domain/money";
import type { Tables } from "@/types/database";

import { createConfirmedAccount, hasHorizontalOverflow, loginAs, type E2EAccount } from "./helpers/auth";
import { findCategory, signInClient, type UserClient } from "./helpers/categories";
import {
  addPayment,
  addSubscription,
  chooseSubscriptionAction,
  eur,
  findSubscription,
  subscriptionItem,
  type SubscriptionFixture,
} from "./helpers/subscriptions";

const today = todayInMadrid();

async function newAccount(label: string): Promise<{ account: E2EAccount; client: UserClient }> {
  const account = await createConfirmedAccount(label);
  return { account, client: await signInClient(account) };
}

/** Suscripción mensual iniciada hace `daysAgo` días con su PRIMERA renovación pendiente. */
async function addPastSubscription(
  client: UserClient,
  fixture: SubscriptionFixture & { daysAgo: number },
): Promise<Tables<"subscriptions">> {
  const startDate = addDays(today, -fixture.daysAgo);
  return addSubscription(client, {
    name: fixture.name,
    amountCents: fixture.amountCents,
    categoryId: fixture.categoryId,
    startDate,
    nextBillingDate: getRenewalDate(startDate, "monthly", 1),
  });
}

/** Registra (fixture) pagos consecutivos con las fechas e importes dados, en orden. */
async function payInOrder(
  client: UserClient,
  subscription: Tables<"subscriptions">,
  payments: readonly { date: string; cents?: number; notes?: string }[],
): Promise<void> {
  let current = subscription;
  for (const payment of payments) {
    const { nextBillingDate } = await addPayment(client, current, {
      paymentDate: payment.date,
      amount: payment.cents === undefined ? undefined : payment.cents / 100,
      notes: payment.notes,
    });
    current = { ...current, next_billing_date: nextBillingDate };
  }
}

async function paymentsOf(client: UserClient, subscriptionId: string) {
  const { data, error } = await client.from("payments").select("*").eq("subscription_id", subscriptionId);
  if (error) throw new Error(`No se pudieron leer los pagos: ${error.message}`);
  return data;
}

function dialog(page: Page) {
  return page.getByRole("dialog");
}

function successMessage(page: Page, text: string) {
  // Éxito: solo en el toast de Sonner (región «Notificaciones», etapa 8).
  return page.getByRole("region", { name: /Notificaciones/ }).getByText(text);
}

function paymentList(page: Page, name = "Pagos") {
  return page.getByRole("main").getByRole("list", { name, exact: true });
}

/** Pagos visibles («<suscripción> del <fecha>», de los enlaces «Ver detalle»), en orden. */
async function visiblePayments(page: Page): Promise<string[]> {
  const links = paymentList(page).getByRole("link", { name: /^Ver detalle del pago de / });
  const labels = await links.evaluateAll((elements) => elements.map((element) => element.getAttribute("aria-label")));
  return labels.map((label) => (label ?? "").replace("Ver detalle del pago de ", ""));
}

/** Espera a que la lista muestre exactamente esos pagos (en ese orden). */
async function expectVisiblePayments(page: Page, expected: string[]): Promise<void> {
  await expect.poll(() => visiblePayments(page)).toEqual(expected);
}

function paymentKey(name: string, date: string): string {
  return `${name} del ${formatDate(date)}`;
}

async function openPage(page: Page, account: E2EAccount, path: string, heading: string): Promise<void> {
  await loginAs(page, account);
  await page.goto(path);
  await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
}

async function expectPaymentsSummary(page: Page, title: string, value: string): Promise<void> {
  const summary = page.getByRole("main").getByRole("region", { name: "Gasto real registrado" });
  await expect(summary.getByRole("listitem", { name: `${title}: ${value}`, exact: true })).toBeVisible();
}

test.describe("Pagos: registro desde suscripciones", () => {
  test("valores por defecto, cancelar no registra, importe distinto con aviso y confirmación persistente", async ({
    page,
  }) => {
    const { account, client } = await newAccount("pay-register");
    const subscription = await addPastSubscription(client, { name: "Netflix", amountCents: 1299, daysAgo: 20 });
    const period = subscription.next_billing_date;
    const next = nextBillingDateAfter(period, "monthly", subscription.billing_anchor_day);
    await openPage(page, account, "/subscriptions", "Suscripciones");

    // Valores por defecto: importe actual, hoy y la renovación pendiente (solo lectura).
    await chooseSubscriptionAction(page, "Netflix", "Registrar pago");
    await expect(dialog(page).getByRole("heading", { name: "Registrar pago" })).toBeVisible();
    await expect(dialog(page)).toContainText("Netflix");
    await expect(dialog(page).getByLabel("Importe (€)")).toHaveValue("12,99");
    await expect(dialog(page).getByLabel("Fecha de pago")).toHaveValue(today);
    const periodField = dialog(page).getByLabel("Renovación que se abona");
    await expect(periodField).toHaveValue(formatDate(period));
    await expect(periodField).toHaveAttribute("readonly", "");
    await expect(dialog(page)).toContainText(`la próxima renovación pasará al ${formatDate(next)}`);

    // Cancelar no registra nada.
    await dialog(page).getByRole("button", { name: "Cancelar" }).click();
    await expect(dialog(page)).toBeHidden();
    expect(await paymentsOf(client, subscription.id)).toEqual([]);

    // Importe distinto: la confirmación lo resume y avisa de que el precio no cambia.
    await chooseSubscriptionAction(page, "Netflix", "Registrar pago");
    await dialog(page).getByLabel("Importe (€)").fill("6,50");
    await dialog(page).getByLabel("Observaciones (opcional)").fill("Mes con descuento");
    await dialog(page).getByRole("button", { name: "Continuar" }).click();
    await expect(dialog(page).getByRole("heading", { name: "Confirmar pago" })).toBeVisible();
    await expect(dialog(page)).toContainText(eur(650));
    await expect(dialog(page)).toContainText(formatDate(period));
    await expect(dialog(page)).toContainText(formatDate(today));
    await expect(dialog(page)).toContainText(formatDate(next));
    await expect(dialog(page)).toContainText("Mes con descuento");
    await expect(dialog(page).getByRole("note")).toContainText("el precio habitual no cambia");

    // «Volver» conserva lo escrito y no registra.
    await dialog(page).getByRole("button", { name: "Volver" }).click();
    await expect(dialog(page).getByLabel("Importe (€)")).toHaveValue("6,50");
    expect(await paymentsOf(client, subscription.id)).toEqual([]);
    await dialog(page).getByRole("button", { name: "Continuar" }).click();
    await dialog(page).getByRole("button", { name: "Confirmar pago" }).click();

    await expect(dialog(page)).toBeHidden();
    await expect(
      successMessage(page, `Pago de «Netflix» registrado. Próxima renovación: ${formatDate(next)}.`),
    ).toBeVisible();
    await expect(subscriptionItem(page, "Netflix")).toContainText(formatDate(next));
    await expect(subscriptionItem(page, "Netflix")).toContainText(eur(1299));

    expect(await paymentsOf(client, subscription.id)).toEqual([
      expect.objectContaining({ amount: 6.5, payment_date: today, billing_period: period, notes: "Mes con descuento" }),
    ]);
    expect(await findSubscription(client, "Netflix")).toMatchObject({ amount: 12.99, next_billing_date: next });

    await page.reload();
    await expect(subscriptionItem(page, "Netflix")).toContainText(formatDate(next));
  });

  // Regresión H6 etapa 6: el «hoy» del diálogo es el del servidor (Madrid), no el reloj del navegador.
  test("con el reloj del navegador adelantado, la fecha por defecto y el máximo son el hoy del servidor", async ({
    page,
  }) => {
    const { account, client } = await newAccount("pay-server-today");
    const subscription = await addPastSubscription(client, { name: "Reloj", amountCents: 400, daysAgo: 10 });
    await loginAs(page, account);
    await page.clock.setSystemTime(new Date(`${addDays(today, 20)}T12:00:00Z`));

    for (const path of ["/subscriptions", `/subscriptions/${subscription.id}`, "/payments"]) {
      await page.goto(path);
      if (path === "/subscriptions") {
        await chooseSubscriptionAction(page, "Reloj", "Registrar pago");
      } else {
        await page.getByRole("main").getByRole("button", { name: "Registrar pago" }).click();
      }
      const date = dialog(page).getByLabel("Fecha de pago");
      await expect(date).toHaveValue(today);
      await expect(date).toHaveAttribute("max", today);
      await page.keyboard.press("Escape");
      await expect(dialog(page)).toBeHidden();
    }
  });

  test("valida en el cliente (importe, fecha futura y anterior al inicio) sin registrar", async ({ page }) => {
    const { account, client } = await newAccount("pay-validation");
    const subscription = await addPastSubscription(client, { name: "Validada", amountCents: 500, daysAgo: 10 });
    await openPage(page, account, "/subscriptions", "Suscripciones");
    await chooseSubscriptionAction(page, "Validada", "Registrar pago");

    const amount = dialog(page).getByLabel("Importe (€)");
    await amount.fill("");
    await dialog(page).getByRole("button", { name: "Continuar" }).click();
    await expect(dialog(page)).toContainText("Introduce el importe.");
    await expect(amount).toBeFocused();
    await expect(amount).toHaveAttribute("aria-invalid", "true");
    await amount.fill("0");
    await expect(dialog(page)).toContainText("El importe debe ser mayor que 0.");
    await amount.fill("5");

    const date = dialog(page).getByLabel("Fecha de pago");
    await date.fill(addDays(today, 1));
    await dialog(page).getByRole("button", { name: "Continuar" }).click();
    await expect(dialog(page)).toContainText("La fecha de pago no puede ser posterior a hoy.");
    await date.fill(addDays(subscription.start_date, -1));
    await expect(dialog(page)).toContainText(paymentDateBeforeStartMessage(subscription.start_date));
    await expect(dialog(page).getByRole("heading", { name: "Registrar pago" })).toBeVisible();

    await date.fill(subscription.start_date);
    await dialog(page).getByRole("button", { name: "Continuar" }).click();
    await expect(dialog(page).getByRole("heading", { name: "Confirmar pago" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog(page)).toBeHidden();
    expect(await paymentsOf(client, subscription.id)).toEqual([]);
  });

  test("desde el detalle: doble clic en confirmar registra un único pago y avanza una sola renovación", async ({
    page,
  }) => {
    const { account, client } = await newAccount("pay-double");
    const subscription = await addPastSubscription(client, { name: "Doble", amountCents: 999, daysAgo: 40 });
    const next = nextBillingDateAfter(subscription.next_billing_date, "monthly", subscription.billing_anchor_day);
    await openPage(page, account, `/subscriptions/${subscription.id}`, "Doble");

    await page.getByRole("main").getByRole("button", { name: "Registrar pago" }).click();
    await dialog(page).getByRole("button", { name: "Continuar" }).click();
    await dialog(page).getByRole("button", { name: "Confirmar pago" }).dblclick();

    await expect(dialog(page)).toBeHidden();
    await expect(successMessage(page, "Pago de «Doble» registrado.")).toBeVisible();
    expect(await paymentsOf(client, subscription.id)).toHaveLength(1);
    expect((await findSubscription(client, "Doble"))?.next_billing_date).toBe(next);

    // El historial de la suscripción se actualiza.
    await expect(paymentList(page, "Pagos de Doble").getByRole("listitem")).toHaveCount(1);
    await expect(paymentList(page, "Pagos de Doble")).toContainText(eur(999));
  });

  test("conflicto: si la renovación se paga en otra pestaña, avisa, no duplica y actualiza los datos", async ({
    page,
  }) => {
    const { account, client } = await newAccount("pay-conflict");
    const subscription = await addPastSubscription(client, { name: "Carrera", amountCents: 700, daysAgo: 40 });
    await openPage(page, account, "/subscriptions", "Suscripciones");

    await chooseSubscriptionAction(page, "Carrera", "Registrar pago");
    await dialog(page).getByRole("button", { name: "Continuar" }).click();
    const { nextBillingDate } = await addPayment(client, subscription);
    await dialog(page).getByRole("button", { name: "Confirmar pago" }).click();

    await expect(dialog(page).getByRole("alert")).toContainText("Esta renovación ya se registró o cambió");
    await expect(dialog(page).getByRole("button", { name: "Confirmar pago" })).toHaveCount(0);
    await dialog(page).getByRole("button", { name: "Entendido" }).click();
    await expect(dialog(page)).toBeHidden();
    await expect(subscriptionItem(page, "Carrera")).toContainText(formatDate(nextBillingDate));
    expect(await paymentsOf(client, subscription.id)).toHaveLength(1);
  });

  test("las suscripciones pausadas y canceladas no ofrecen registrar pago", async ({ page }) => {
    const { account, client } = await newAccount("pay-inactive");
    await addSubscription(client, { name: "Pausada", status: "paused" });
    const cancelled = await addSubscription(client, { name: "Cancelada", status: "cancelled" });
    await openPage(page, account, "/subscriptions", "Suscripciones");

    for (const name of ["Pausada", "Cancelada"]) {
      await page.getByRole("button", { name: `Acciones de ${name}`, exact: true }).click();
      await expect(page.getByRole("menuitem", { name: "Ver historial" })).toBeVisible();
      await expect(page.getByRole("menuitem", { name: "Registrar pago" })).toHaveCount(0);
      await page.keyboard.press("Escape");
      await expect(page.getByRole("menuitem", { name: "Ver historial" })).toBeHidden();
    }

    await page.goto(`/subscriptions/${cancelled.id}`);
    await expect(page.getByRole("heading", { level: 1, name: "Cancelada" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Registrar pago" })).toHaveCount(0);
  });
});

test.describe("Pagos: historial general", () => {
  test("registro con selector de suscripciones activas, indicadores y estado vacío", async ({ page }) => {
    const { account, client } = await newAccount("pay-history-register");
    await addPastSubscription(client, { name: "Alfa", amountCents: 500, daysAgo: 5 });
    const beta = await addPastSubscription(client, { name: "Beta", amountCents: 800, daysAgo: 5 });
    await addSubscription(client, { name: "Dormida", status: "paused" });
    await openPage(page, account, "/payments", "Historial de pagos");

    await expect(page.getByRole("main").getByText("Todavía no has registrado pagos")).toBeVisible();
    await expectPaymentsSummary(page, "Pagos registrados", "0");

    await page.getByRole("main").getByRole("button", { name: "Registrar pago" }).click();
    const select = dialog(page).getByLabel("Suscripción", { exact: true });
    const options = await select.locator("option").allInnerTexts();
    expect(options.map((option) => option.trim()).sort()).toEqual(["Alfa", "Beta"]);
    await select.selectOption({ label: "Beta" });
    await expect(dialog(page).getByLabel("Importe (€)")).toHaveValue("8,00");
    await expect(dialog(page).getByLabel("Renovación que se abona")).toHaveValue(formatDate(beta.next_billing_date));
    await dialog(page).getByRole("button", { name: "Continuar" }).click();
    await dialog(page).getByRole("button", { name: "Confirmar pago" }).click();

    await expect(dialog(page)).toBeHidden();
    await expect(successMessage(page, "Pago de «Beta» registrado.")).toBeVisible();
    await expectVisiblePayments(page, [paymentKey("Beta", today)]);
    await expect(page.getByRole("main").getByText("1 pago", { exact: true })).toBeVisible();
    await expectPaymentsSummary(page, "Pagado este mes", formatEUR(800));
    await expectPaymentsSummary(page, "Pagado este año", formatEUR(800));
    await expectPaymentsSummary(page, "Total histórico", formatEUR(800));
    await expectPaymentsSummary(page, "Pagos registrados", "1");
    expect(await findSubscription(client, "Beta")).toMatchObject({
      next_billing_date: nextBillingDateAfter(beta.next_billing_date, "monthly", beta.billing_anchor_day),
    });
  });

  test("sin suscripciones activas, el diálogo lo explica", async ({ page }) => {
    const { account, client } = await newAccount("pay-no-active");
    await addSubscription(client, { name: "Solo pausada", status: "paused" });
    await openPage(page, account, "/payments", "Historial de pagos");

    await page.getByRole("main").getByRole("button", { name: "Registrar pago" }).click();
    await expect(dialog(page)).toContainText("No tienes suscripciones activas");
    await expect(dialog(page).getByLabel("Importe (€)")).toHaveCount(0);
    await dialog(page).getByRole("button", { name: "Entendido" }).click();
    await expect(dialog(page)).toBeHidden();
  });

  test("indicadores de mes, año y total con pagos de distintas fechas", async ({ page }) => {
    const { account, client } = await newAccount("pay-indicators");
    const subscription = await addPastSubscription(client, { name: "Antigua", amountCents: 1000, daysAgo: 500 });
    const payments = [
      { date: addDays(today, -400), cents: 1000 },
      { date: addDays(today, -40), cents: 2000 },
      { date: today, cents: 300 },
    ];
    await payInOrder(client, subscription, payments);
    const sum = (filter: (date: string) => boolean) =>
      payments.filter((payment) => filter(payment.date)).reduce((total, payment) => total + payment.cents, 0);

    await openPage(page, account, "/payments", "Historial de pagos");

    await expectPaymentsSummary(
      page,
      "Pagado este mes",
      formatEUR(sum((date) => date.slice(0, 7) === today.slice(0, 7))),
    );
    await expectPaymentsSummary(
      page,
      "Pagado este año",
      formatEUR(sum((date) => date.slice(0, 4) === today.slice(0, 4))),
    );
    await expectPaymentsSummary(page, "Total histórico", formatEUR(3300));
    await expectPaymentsSummary(page, "Pagos registrados", "3");
  });

  test("búsqueda, filtros y orden reflejados en la URL, subtotal y «Limpiar filtros»", async ({ page }) => {
    const { account, client } = await newAccount("pay-filters");
    const music = await findCategory(client, "Música");
    const spotify = await addPastSubscription(client, {
      name: "Spotify",
      amountCents: 1099,
      daysAgo: 150,
      categoryId: music?.id ?? null,
    });
    const netflix = await addPastSubscription(client, { name: "Netflix", amountCents: 1599, daysAgo: 150 });
    const d1 = addDays(today, -120);
    const d2 = addDays(today, -60);
    const d3 = addDays(today, -90);
    await payInOrder(client, spotify, [{ date: d1 }, { date: d2, cents: 500, notes: "Descuento de bienvenida" }]);
    await payInOrder(client, netflix, [{ date: d3 }]);
    const s1 = paymentKey("Spotify", d1);
    const s2 = paymentKey("Spotify", d2);
    const n3 = paymentKey("Netflix", d3);

    await openPage(page, account, "/payments", "Historial de pagos");
    const main = page.getByRole("main");
    const search = main.getByLabel("Buscar pagos por suscripción u observaciones");
    const subtotal = main.getByText("Subtotal de los resultados filtrados:");
    await expectVisiblePayments(page, [s2, n3, s1]);

    await search.fill("descuento");
    await expect(page).toHaveURL(/[?&]q=descuento/);
    await expectVisiblePayments(page, [s2]);
    await expect(main.getByText("1 de 3 pagos", { exact: true })).toBeVisible();
    await expect(subtotal).toContainText(eur(500));

    await main.getByRole("button", { name: "Limpiar filtros" }).click();
    await expect(main.getByText("3 pagos", { exact: true })).toBeVisible();
    await expect(subtotal).toHaveCount(0);
    await expect(search).toHaveValue("");

    await main.getByLabel("Suscripción", { exact: true }).selectOption({ label: "Netflix" });
    await expectVisiblePayments(page, [n3]);
    await main.getByLabel("Suscripción", { exact: true }).selectOption({ label: "Todas" });

    await main.getByLabel("Categoría", { exact: true }).selectOption({ label: "Música" });
    await expectVisiblePayments(page, [s2, s1]);
    await main.getByLabel("Categoría", { exact: true }).selectOption({ label: "Sin categoría" });
    await expect(page).toHaveURL(/[?&]category=none/);
    await expectVisiblePayments(page, [n3]);
    await main.getByLabel("Categoría", { exact: true }).selectOption({ label: "Todas" });

    await main.getByLabel("Pagado desde", { exact: true }).fill(d3);
    await expectVisiblePayments(page, [s2, n3]);
    await main.getByLabel("Pagado hasta", { exact: true }).fill(d3);
    await expectVisiblePayments(page, [n3]);
    await main.getByRole("button", { name: "Limpiar filtros" }).click();
    await expectVisiblePayments(page, [s2, n3, s1]);

    const year = d2.slice(0, 4);
    await main.getByLabel("Año", { exact: true }).selectOption(year);
    await expect(page).toHaveURL(new RegExp(`[?&]year=${year}`));
    const byDate: [string, string][] = [
      [s2, d2],
      [n3, d3],
      [s1, d1],
    ];
    await expectVisiblePayments(
      page,
      byDate.filter(([, date]) => date.startsWith(year)).map(([key]) => key),
    );
    await main.getByRole("button", { name: "Limpiar filtros" }).click();

    await main.getByLabel("Ordenar por", { exact: true }).selectOption({ label: "Importe (menor a mayor)" });
    await expect(page).toHaveURL(/[?&]sort=amount-asc/);
    await expectVisiblePayments(page, [s2, s1, n3]);
    await main.getByLabel("Ordenar por", { exact: true }).selectOption({ label: "Suscripción (A-Z)" });
    await expectVisiblePayments(page, [n3, s2, s1]);

    // La URL es recargable y compartible.
    await page.goto("/payments?q=spotify&sort=date-asc");
    await expect(search).toHaveValue("spotify");
    await expectVisiblePayments(page, [s1, s2]);
    await expect(subtotal).toContainText(eur(1599));

    await search.fill("no existe");
    await expect(main.getByText("Ningún pago coincide con los filtros")).toBeVisible();
  });

  test("detalle del pago con todos sus datos y vuelta al historial", async ({ page }) => {
    const { account, client } = await newAccount("pay-detail");
    const music = await findCategory(client, "Música");
    const subscription = await addPastSubscription(client, {
      name: "Tidal",
      amountCents: 1099,
      daysAgo: 30,
      categoryId: music?.id ?? null,
    });
    const paidOn = addDays(today, -2);
    const { paymentId } = await addPayment(client, subscription, {
      paymentDate: paidOn,
      amount: 9.5,
      notes: "Cobro con cupón",
    });
    await openPage(page, account, "/payments", "Historial de pagos");

    await paymentList(page)
      .getByRole("link", { name: `Ver detalle del pago de ${paymentKey("Tidal", paidOn)}` })
      .click();
    await expect(page).toHaveURL(new RegExp(`/payments/${paymentId}$`));
    await expect(page.getByRole("heading", { level: 1, name: "Pago de Tidal" })).toBeVisible();
    const main = page.getByRole("main");
    await expect(main).toContainText(eur(950));
    await expect(main).toContainText(formatDate(paidOn));
    await expect(main).toContainText(formatDate(subscription.next_billing_date));
    await expect(main).toContainText("Música");
    await expect(main).toContainText("Cobro con cupón");
    await expect(main.getByRole("link", { name: "Tidal", exact: true })).toHaveAttribute(
      "href",
      `/subscriptions/${subscription.id}`,
    );

    await main.getByRole("link", { name: "Volver al historial de pagos" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Historial de pagos" })).toBeVisible();
  });
});

test.describe("Pagos: historial de una suscripción", () => {
  test("se conserva tras cambiar el precio y cancelar, y «Ver historial» lleva a él", async ({ page }) => {
    const { account, client } = await newAccount("pay-sub-history");
    const subscription = await addPastSubscription(client, { name: "Disney+", amountCents: 899, daysAgo: 60 });
    await payInOrder(client, subscription, [{ date: addDays(today, -30) }]);
    const raised = await client.from("subscriptions").update({ amount: 9.99 }).eq("id", subscription.id);
    expect(raised.error).toBeNull();
    const cancel = await client
      .from("subscriptions")
      .update({ status: "cancelled", cancelled_at: new Date().toISOString() })
      .eq("id", subscription.id);
    expect(cancel.error).toBeNull();
    await openPage(page, account, "/subscriptions", "Suscripciones");

    await chooseSubscriptionAction(page, "Disney+", "Ver historial");
    await expect(page).toHaveURL(new RegExp(`/subscriptions/${subscription.id}#historial$`));
    const history = page.getByRole("main").getByRole("region", { name: "Historial de pagos" });
    await expect(history).toBeVisible();
    await expect(history).toContainText("Cancelada");
    await expect(history).toContainText(eur(999));
    const list = paymentList(page, "Pagos de Disney+");
    await expect(list.getByRole("listitem")).toHaveCount(1);
    await expect(list).toContainText(eur(899));
    await expect(page.getByRole("main").getByRole("button", { name: "Registrar pago" })).toHaveCount(0);
  });

  test("sin pagos muestra el estado vacío del historial", async ({ page }) => {
    const { account, client } = await newAccount("pay-sub-empty");
    const subscription = await addSubscription(client, { name: "Nueva" });
    await openPage(page, account, `/subscriptions/${subscription.id}`, "Nueva");

    await expect(page.getByRole("main").getByText("No hay pagos registrados de esta suscripción.")).toBeVisible();
  });
});

test.describe("Pagos: seguridad", () => {
  test("un usuario anónimo no accede al historial ni al detalle de un pago", async ({ page }) => {
    await page.goto("/payments");
    await expect(page).toHaveURL(/\/login\?next=%2Fpayments$/);
    const id = "00000000-0000-4000-8000-000000000000";
    await page.goto(`/payments/${id}`);
    await expect(page).toHaveURL(
      (url) => url.pathname === "/login" && url.searchParams.get("next") === `/payments/${id}`,
    );
  });

  test("el pago de otra cuenta se trata como inexistente", async ({ page }) => {
    const [owner, attacker] = await Promise.all([newAccount("pay-owner"), newAccount("pay-attacker")]);
    const target = await addPastSubscription(owner.client, { name: "Ajena", amountCents: 1500, daysAgo: 10 });
    const { paymentId } = await addPayment(owner.client, target);

    await loginAs(page, attacker.account);
    await page.goto(`/payments/${paymentId}`);
    await expect(page.getByRole("heading", { name: "Pago no encontrado" })).toBeVisible();
    await expect(page.locator('meta[name="robots"][content="noindex"]')).toHaveCount(1);
    await page.goto("/payments/no-es-un-id");
    await expect(page.getByRole("heading", { name: "Pago no encontrado" })).toBeVisible();

    await page.goto("/payments");
    await expect(page.getByRole("heading", { level: 1, name: "Historial de pagos" })).toBeVisible();
    await expect(page.getByText("Ajena")).toHaveCount(0);
    expect(await paymentsOf(owner.client, target.id)).toHaveLength(1);
  });
});

test.describe("Pagos: responsive (375 px)", () => {
  test.use({ viewport: { width: 375, height: 740 } });

  test("historial, diálogo y detalle se usan sin desbordamiento horizontal", async ({ page }) => {
    const { account, client } = await newAccount("pay-mobile");
    const subscription = await addPastSubscription(client, {
      name: "Una suscripción con un nombre bastante largo",
      amountCents: 123_456,
      daysAgo: 40,
    });
    await payInOrder(client, subscription, [{ date: addDays(today, -5), notes: "Observación ".repeat(20) }]);
    await openPage(page, account, "/payments", "Historial de pagos");

    await expect(paymentList(page).getByRole("listitem")).toHaveCount(1);
    expect(await hasHorizontalOverflow(page)).toBe(false);

    await page.getByRole("main").getByRole("button", { name: "Registrar pago" }).click();
    await expect(dialog(page).getByLabel("Importe (€)")).toBeVisible();
    expect(await hasHorizontalOverflow(page)).toBe(false);
    await dialog(page).getByRole("button", { name: "Continuar" }).click();
    await expect(dialog(page).getByRole("heading", { name: "Confirmar pago" })).toBeVisible();
    expect(await hasHorizontalOverflow(page)).toBe(false);
    await dialog(page).getByRole("button", { name: "Confirmar pago" }).click();
    await expect(dialog(page)).toBeHidden();
    await expect(paymentList(page).getByRole("listitem")).toHaveCount(2);
    expect(await hasHorizontalOverflow(page)).toBe(false);

    await paymentList(page)
      .getByRole("link", { name: /^Ver detalle del pago de / })
      .first()
      .click();
    await expect(page.getByRole("heading", { level: 1, name: /^Pago de / })).toBeVisible();
    expect(await hasHorizontalOverflow(page)).toBe(false);
  });
});
