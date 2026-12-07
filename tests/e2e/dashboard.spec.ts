/**
 * E2E del dashboard (etapa 7, RF-05, RN-01 a RN-08): acceso con y sin sesión, indicadores
 * estimados y registrados con valores conocidos, gráficos verificados por su texto y su
 * tabla accesible (no por el SVG), selector 6/12 meses, renovaciones próximas y vencidas,
 * últimos pagos, enlaces, acciones rápidas, actualización tras crear, editar, pausar o
 * cancelar suscripciones y registrar pagos, datos ajenos ausentes y responsive (375 px y
 * tablet). Cada test usa su propia cuenta (registro + confirmación real con Mailpit), que el
 * globalSetup/globalTeardown borra. Los datos auxiliares se crean con el cliente del propio
 * usuario (sin service_role; los pagos con la RPC) y las fechas se calculan con el dominio a
 * partir del "hoy" real en Madrid.
 */
import { expect, test, type Page } from "@playwright/test";

import { formatMonthLong } from "@/features/dashboard/labels";
import { formatPercent, shiftMonth } from "@/lib/domain/dashboard";
import { addDays, formatDate, formatLongDate, parseIsoDate, todayInMadrid } from "@/lib/domain/dates";
import { formatEUR } from "@/lib/domain/money";

import { createConfirmedAccount, hasHorizontalOverflow, loginAs, type E2EAccount } from "./helpers/auth";
import { findCategory, signInClient, type UserClient } from "./helpers/categories";
import {
  addSubscriptionDue,
  cancelSubscription,
  dashboardRegion,
  dayOfMonthOffset,
  expectIndicator,
  listItemNames,
  payInOrder,
} from "./helpers/dashboard";
import { addSubscription, chooseSubscriptionAction, eur } from "./helpers/subscriptions";

const today = todayInMadrid();
const todayParts = parseIsoDate(today) ?? { year: 0, month: 0, day: 0 };

async function newAccount(label: string): Promise<{ account: E2EAccount; client: UserClient }> {
  const account = await createConfirmedAccount(label);
  return { account, client: await signInClient(account) };
}

function dialog(page: Page) {
  return page.getByRole("dialog");
}

function alertDialog(page: Page) {
  return page.getByRole("alertdialog");
}

function successMessage(page: Page, text: string) {
  // Éxito: solo en el toast de Sonner (región «Notificaciones», etapa 8).
  return page.getByRole("region", { name: /Notificaciones/ }).getByText(text);
}

/** Nombre del mes natural desplazado `delta` meses respecto al actual («julio de 2026»). */
function monthName(delta: number): string {
  return formatMonthLong(shiftMonth(todayParts, delta));
}

test.describe("Dashboard: acceso", () => {
  test("sin sesión lleva a /login", async ({ page }) => {
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole("heading", { level: 1, name: "Iniciar sesión" })).toBeVisible();
  });

  test("cuenta vacía: bienvenida, fecha, indicadores a 0 y estados vacíos", async ({ page }) => {
    const { account } = await newAccount("dash-empty");
    await loginAs(page, account);
    const main = page.getByRole("main");

    await expect(page.getByRole("heading", { level: 1, name: "Dashboard" })).toBeVisible();
    const local = account.email.split("@")[0] ?? "";
    await expect(main.getByText(`Hola, ${local}.`)).toBeVisible();
    await expect(main.getByText(formatLongDate(today))).toBeVisible();

    await expectIndicator(page, "Gasto mensual estimado", 0);
    await expectIndicator(page, "Gasto anual estimado", 0);
    await expectIndicator(page, "Pagado este mes", 0);
    await expectIndicator(page, "Suscripciones activas", "0");
    await expect(main.getByText("de 0 suscripciones")).toBeVisible();
    await expectIndicator(page, "Pagado este año", 0);
    await expectIndicator(page, "Pausadas", "0");
    await expectIndicator(page, "Canceladas", "0");

    await expect(main.getByRole("heading", { level: 2, name: "Todavía no tienes suscripciones" })).toBeVisible();
    await expect(main.getByRole("button", { name: "Crear mi primera suscripción" })).toBeVisible();
    await expect(dashboardRegion(page, "Gasto mensual por categoría")).toContainText("No tienes suscripciones activas");
    await expect(dashboardRegion(page, "Próximas renovaciones")).toContainText(
      "No tienes renovaciones en los próximos 30 días.",
    );
    await expect(dashboardRegion(page, "Últimos pagos")).toContainText("Todavía no has registrado pagos.");
    await expect(main.getByText("Sin renovaciones vencidas: tus suscripciones activas están al día.")).toBeVisible();
    const evolution = dashboardRegion(page, "Evolución de pagos registrados");
    await expect(evolution.getByRole("table")).toContainText(`${monthName(0)} (en curso)`);
    await expect(evolution.getByRole("row")).toHaveCount(7);
    for (const status of ["Activas", "Pausadas", "Canceladas"]) {
      await expect(
        dashboardRegion(page, "Suscripciones por estado").getByRole("listitem", {
          name: `${status}: 0 (${formatPercent(0)})`,
          exact: true,
        }),
      ).toBeVisible();
    }
  });
});

test.describe("Dashboard: indicadores y gráficos", () => {
  test("indicadores con valores conocidos (RN-04) y distribución por estado", async ({ page }) => {
    const { account, client } = await newAccount("dash-indicators");
    const music = await findCategory(client, "Música");
    for (const name of ["Trimestral A", "Trimestral B", "Trimestral C"]) {
      await addSubscription(client, { name, amountCents: 1000, cycle: "quarterly", categoryId: music?.id });
    }
    await addSubscription(client, { name: "Pausada", amountCents: 9900, status: "paused" });
    await addSubscription(client, { name: "Cancelada", amountCents: 5000, status: "cancelled" });
    await loginAs(page, account);

    // Tres de 10,00 € trimestral → 120,00 €/año y 10,00 €/mes (no 9,99 €).
    await expectIndicator(page, "Gasto mensual estimado", 1000);
    await expectIndicator(page, "Gasto anual estimado", 12_000);
    await expectIndicator(page, "Pagado este mes", 0);
    await expectIndicator(page, "Suscripciones activas", "3");
    await expect(page.getByRole("main").getByText("de 5 suscripciones")).toBeVisible();
    await expectIndicator(page, "Pausadas", "1");
    await expectIndicator(page, "Canceladas", "1");
    await expectIndicator(page, "Renovaciones vencidas", "0");
    await expect(page.getByRole("main").getByText("Todavía no tienes suscripciones")).toHaveCount(0);

    const statuses = dashboardRegion(page, "Suscripciones por estado");
    await expect(statuses).toContainText("Total: 5 suscripciones.");
    for (const [status, count, share] of [
      ["Activas", 3, 0.6],
      ["Pausadas", 1, 0.2],
      ["Canceladas", 1, 0.2],
    ] as const) {
      await expect(
        statuses.getByRole("listitem", { name: `${status}: ${count} (${formatPercent(share)})`, exact: true }),
      ).toBeVisible();
    }
  });

  test("gasto por categoría: tabla con nombre, mensual, anual y porcentaje, «Sin categoría» y total", async ({
    page,
  }) => {
    const { account, client } = await newAccount("dash-categories");
    const music = await findCategory(client, "Música");
    const software = await findCategory(client, "Software");
    await addSubscription(client, { name: "Spotify", amountCents: 1000, cycle: "quarterly", categoryId: music?.id });
    await addSubscription(client, { name: "Tidal", amountCents: 1000, cycle: "quarterly", categoryId: music?.id });
    await addSubscription(client, { name: "Suelta", amountCents: 1000, cycle: "quarterly" });
    await addSubscription(client, { name: "Pausada", amountCents: 5000, categoryId: software?.id, status: "paused" });
    await loginAs(page, account);

    const section = dashboardRegion(page, "Gasto mensual por categoría");
    const table = section.getByRole("table", { name: "Gasto mensual estimado por categoría" });
    await expect(table).toBeVisible();
    const rows = table.getByRole("row");
    // Cabecera, Música, Sin categoría y Total; la categoría solo con pausadas no aparece.
    await expect(rows).toHaveCount(4);
    // Columnas: Categoría, Mensual, Anual y % (H2 etapa 7).
    await expect(rows.nth(0).getByRole("columnheader")).toHaveText(["Categoría", "Mensual", "Anual", "%"]);
    await expect(rows.nth(1)).toContainText("Música");
    await expect(rows.nth(1)).toContainText(eur(667));
    await expect(rows.nth(1).getByRole("cell").nth(1)).toHaveText(eur(8000));
    await expect(rows.nth(1)).toContainText(formatPercent(2 / 3).replace(/[  ]/g, " "));
    await expect(rows.nth(2)).toContainText("Sin categoría");
    await expect(rows.nth(2)).toContainText(eur(333));
    await expect(rows.nth(2).getByRole("cell").nth(1)).toHaveText(eur(4000));
    await expect(rows.nth(2)).toContainText(formatPercent(1 / 3).replace(/[  ]/g, " "));
    await expect(rows.nth(3)).toContainText("Total");
    await expect(rows.nth(3)).toContainText(eur(1000));
    await expect(rows.nth(3).getByRole("cell").nth(1)).toHaveText(eur(12000));
    await expect(table).not.toContainText("Software");
    await expect(section).toContainText("El total (");
    await expect(section).toContainText("es la referencia");
  });

  test("evolución de pagos: 6 meses por defecto, selector de 12 meses, mes en curso y pagos de canceladas", async ({
    page,
  }) => {
    const { account, client } = await newAccount("dash-evolution");
    // Mensual desde hace 8 meses (día 10): 7 pagos de los meses -7 a -1, con importes distintos.
    const start = dayOfMonthOffset(today, -8, 10);
    const history = await addSubscription(client, {
      name: "Histórico",
      amountCents: 1000,
      startDate: start,
      nextBillingDate: dayOfMonthOffset(today, -7, 10),
    });
    const amounts = new Map<number, number>();
    const payments = [];
    for (let delta = -7; delta <= -1; delta += 1) {
      const cents = 1000 + (delta + 8) * 100;
      amounts.set(delta, cents);
      payments.push({ date: dayOfMonthOffset(today, delta, 10), cents });
    }
    await payInOrder(client, history, payments);
    // Cancelada después: sus pagos siguen contando con su importe histórico.
    await cancelSubscription(client, history.id);
    await loginAs(page, account);

    const section = dashboardRegion(page, "Evolución de pagos registrados");
    const group = section.getByRole("group", { name: "Periodo de la evolución" });
    await expect(group.getByRole("button", { name: "6 meses" })).toHaveAttribute("aria-pressed", "true");
    await expect(group.getByRole("button", { name: "12 meses" })).toHaveAttribute("aria-pressed", "false");

    const table = section.getByRole("table");
    await expect(table).toContainText("últimos 6 meses");
    await expect(table.getByRole("row")).toHaveCount(7);
    for (let delta = -5; delta <= 0; delta += 1) {
      const row = table.getByRole("row", { name: new RegExp(`^${monthName(delta)}`) });
      await expect(row).toContainText(eur(amounts.get(delta) ?? 0));
    }
    await expect(table.getByRole("row", { name: new RegExp(`^${monthName(0)} \\(en curso\\)`) })).toBeVisible();
    await expect(table).not.toContainText(monthName(-6));
    const sixTotal = [-5, -4, -3, -2, -1].reduce((total, delta) => total + (amounts.get(delta) ?? 0), 0);
    await expect(section).toContainText(`Total de los últimos 6 meses: ${eur(sixTotal)}.`);

    await group.getByRole("button", { name: "12 meses" }).click();
    await expect(group.getByRole("button", { name: "12 meses" })).toHaveAttribute("aria-pressed", "true");
    await expect(group.getByRole("button", { name: "6 meses" })).toHaveAttribute("aria-pressed", "false");
    await expect(table).toContainText("últimos 12 meses");
    await expect(table.getByRole("row")).toHaveCount(13);
    await expect(table.getByRole("row", { name: new RegExp(`^${monthName(-7)}`) })).toContainText(
      eur(amounts.get(-7) ?? 0),
    );
    await expect(table.getByRole("row", { name: new RegExp(`^${monthName(-11)}`) })).toContainText(eur(0));

    // El selector no cambia los indicadores (cancelada: sin gasto estimado).
    await expectIndicator(page, "Gasto mensual estimado", 0);
    await expectIndicator(page, "Canceladas", "1");
    const year = [...amounts].filter(([delta]) => shiftMonth(todayParts, delta).year === todayParts.year);
    await expectIndicator(
      page,
      "Pagado este año",
      year.reduce((total, [, cents]) => total + cents, 0),
    );
  });
});

test.describe("Dashboard: renovaciones y pagos", () => {
  test("próximas renovaciones (0 a 30 días) y vencidas, sin inactivas; registrar el pago de una vencida", async ({
    page,
  }) => {
    const { account, client } = await newAccount("dash-renewals");
    const music = await findCategory(client, "Música");
    await addSubscriptionDue(client, { name: "Hoy", amountCents: 1299, nextBillingDate: today, categoryId: music?.id });
    await addSubscriptionDue(client, { name: "Semana", amountCents: 500, nextBillingDate: addDays(today, 7) });
    await addSubscriptionDue(client, {
      name: "Treinta",
      amountCents: 3000,
      cycle: "quarterly",
      nextBillingDate: addDays(today, 30),
    });
    await addSubscriptionDue(client, {
      name: "Treinta y uno",
      amountCents: 12_000,
      cycle: "yearly",
      nextBillingDate: addDays(today, 31),
    });
    await addSubscriptionDue(client, { name: "Vencida", amountCents: 450, nextBillingDate: addDays(today, -5) });
    await addSubscriptionDue(client, {
      name: "Pausada",
      amountCents: 100,
      nextBillingDate: addDays(today, 1),
      status: "paused",
    });
    await addSubscriptionDue(client, {
      name: "Cancelada",
      amountCents: 100,
      nextBillingDate: addDays(today, 2),
      status: "cancelled",
    });
    await loginAs(page, account);

    const upcoming = dashboardRegion(page, "Próximas renovaciones");
    const list = upcoming.getByRole("list", { name: "Próximas renovaciones" });
    await expect(list.getByRole("listitem")).toHaveCount(3);
    expect(await listItemNames(list)).toEqual(["Hoy", "Semana", "Treinta"]);
    await expect(list.getByRole("listitem", { name: "Hoy" })).toContainText("Renueva hoy");
    await expect(list.getByRole("listitem", { name: "Hoy" })).toContainText("Música");
    await expect(list.getByRole("listitem", { name: "Hoy" })).toContainText(eur(1299));
    await expect(list.getByRole("listitem", { name: "Hoy" })).toContainText("Mensual");
    await expect(list.getByRole("listitem", { name: "Semana" })).toContainText(
      `${formatDate(addDays(today, 7))} · En 7 días`,
    );
    await expect(list.getByRole("listitem", { name: "Semana" })).toContainText("Próximos 7 días");
    await expect(list.getByRole("listitem", { name: "Treinta" })).toContainText("En 30 días");
    await expect(list.getByRole("listitem", { name: "Treinta" })).toContainText("Próximos 30 días");
    await expect(upcoming).toContainText("3 renovaciones");
    await expectIndicator(page, "Próximas renovaciones (30 días)", 1299 + 500 + 3000);

    const overdue = dashboardRegion(page, "Renovaciones vencidas (1)");
    const overdueItem = overdue.getByRole("listitem", { name: "Vencida" });
    await expect(overdueItem).toContainText(`Vencida el ${formatDate(addDays(today, -5))} (hace 5 días)`);
    await expect(overdueItem).toContainText(`${eur(450)} / mes`);
    await expect(overdue).toContainText("no una deuda acumulada");
    await expectIndicator(page, "Renovaciones vencidas", "1");

    // Registrar el pago desde la vencida (diálogo de la etapa 6 con la suscripción fija).
    await overdueItem.getByRole("button", { name: "Registrar pago de Vencida" }).click();
    await expect(dialog(page).getByRole("heading", { name: "Registrar pago" })).toBeVisible();
    await expect(dialog(page).getByLabel("Importe (€)")).toHaveValue("4,50");
    await expect(dialog(page).getByLabel("Fecha de pago")).toHaveValue(today);
    await dialog(page).getByRole("button", { name: "Continuar" }).click();
    await dialog(page).getByRole("button", { name: "Confirmar pago" }).click();
    await expect(dialog(page)).toBeHidden();
    await expect(successMessage(page, "Pago de «Vencida» registrado.")).toBeVisible();

    await expect(page.getByText("Sin renovaciones vencidas: tus suscripciones activas están al día.")).toBeVisible();
    await expectIndicator(page, "Renovaciones vencidas", "0");
    await expectIndicator(page, "Pagado este mes", 450);
    await expect(
      dashboardRegion(page, "Últimos pagos").getByRole("listitem", {
        name: `Vencida: ${formatEUR(450)} el ${formatDate(today)}`,
      }),
    ).toBeVisible();

    // Persiste al recargar.
    await page.reload();
    await expectIndicator(page, "Pagado este mes", 450);
  });

  test("últimos pagos (5 más recientes) y enlaces del dashboard", async ({ page }) => {
    const { account, client } = await newAccount("dash-latest");
    const start = dayOfMonthOffset(today, -7, 10);
    const history = await addSubscription(client, {
      name: "Revista",
      amountCents: 500,
      startDate: start,
      nextBillingDate: dayOfMonthOffset(today, -6, 10),
    });
    const dates = [-6, -5, -4, -3, -2, -1].map((delta) => dayOfMonthOffset(today, delta, 10));
    await payInOrder(
      client,
      history,
      dates.map((date) => ({ date, cents: 500 })),
    );
    await loginAs(page, account);

    const latest = dashboardRegion(page, "Últimos pagos");
    const list = latest.getByRole("list", { name: "Últimos pagos" });
    await expect(list.getByRole("listitem")).toHaveCount(5);
    const expected = [...dates]
      .reverse()
      .slice(0, 5)
      .map((date) => `Revista: ${formatEUR(500)} el ${formatDate(date)}`);
    expect(await listItemNames(list)).toEqual(expected);

    // Detalle del pago más reciente.
    const newest = dates[dates.length - 1] ?? today;
    await list.getByRole("link", { name: `Ver detalle del pago de Revista del ${formatDate(newest)}` }).click();
    await expect(page).toHaveURL(/\/payments\/[0-9a-f-]{36}$/);
    await page.goBack();
    await expect(page.getByRole("heading", { level: 1, name: "Dashboard" })).toBeVisible();

    // Detalle de la suscripción desde el pago.
    await list.getByRole("link", { name: "Revista", exact: true }).first().click();
    await expect(page).toHaveURL(new RegExp(`/subscriptions/${history.id}$`));
    await page.goBack();

    await latest.getByRole("link", { name: "Ver todos los pagos" }).click();
    await expect(page).toHaveURL(/\/payments$/);
    await expect(page.getByRole("heading", { level: 1, name: "Historial de pagos" })).toBeVisible();
    await page.goBack();

    await dashboardRegion(page, "Próximas renovaciones")
      .getByRole("link", { name: "Ver todas las suscripciones activas por próxima renovación" })
      .click();
    await expect(page).toHaveURL(/\/subscriptions\?status=active&sort=renewal-asc$/);
    // El dashboard puede seguir en el DOM, oculto (Activity): solo el campo visible.
    await expect(page.getByRole("main").getByLabel("Estado", { exact: true }).filter({ visible: true })).toHaveValue(
      "active",
    );
  });
});

test.describe("Dashboard: acciones y actualización", () => {
  test("crear desde el encabezado, editar, pausar y cancelar actualizan el dashboard", async ({ page }) => {
    const { account } = await newAccount("dash-updates");
    await loginAs(page, account);
    await expectIndicator(page, "Gasto mensual estimado", 0);

    // Crear con el botón «+ Suscripción» del encabezado (diálogo de la etapa 5).
    await page.getByRole("button", { name: "Añadir suscripción" }).click();
    const form = dialog(page);
    await expect(form.getByRole("heading", { name: "Nueva suscripción" })).toBeVisible();
    await form.getByLabel("Nombre").fill("Netflix");
    await form.getByLabel("Importe (€)").fill("12,00");
    await form.getByLabel("Categoría").selectOption({ label: "Entretenimiento" });
    await form.getByRole("button", { name: "Crear suscripción" }).click();
    await expect(form).toBeHidden();
    await expect(successMessage(page, "Suscripción «Netflix» creada.")).toBeVisible();
    await expectIndicator(page, "Gasto mensual estimado", 1200);
    await expectIndicator(page, "Suscripciones activas", "1");
    await expect(page.getByRole("main").getByText("Todavía no tienes suscripciones")).toHaveCount(0);
    await expect(
      dashboardRegion(page, "Gasto mensual por categoría").getByRole("row", { name: /^Entretenimiento/ }),
    ).toContainText(eur(1200));

    // Editar el importe en Suscripciones y volver al dashboard.
    const sidebar = page.getByRole("navigation", { name: "Navegación principal" });
    await sidebar.getByRole("link", { name: "Suscripciones" }).click();
    await chooseSubscriptionAction(page, "Netflix", "Editar");
    await dialog(page).getByLabel("Importe (€)").fill("15,00");
    await dialog(page).getByRole("button", { name: "Guardar cambios" }).click();
    await expect(dialog(page)).toBeHidden();
    await sidebar.getByRole("link", { name: "Dashboard" }).click();
    await expectIndicator(page, "Gasto mensual estimado", 1500);

    // Pausar.
    await sidebar.getByRole("link", { name: "Suscripciones" }).click();
    await chooseSubscriptionAction(page, "Netflix", "Pausar");
    await alertDialog(page).getByRole("button", { name: "Pausar" }).click();
    await expect(alertDialog(page)).toBeHidden();
    await sidebar.getByRole("link", { name: "Dashboard" }).click();
    await expectIndicator(page, "Gasto mensual estimado", 0);
    await expectIndicator(page, "Suscripciones activas", "0");
    await expectIndicator(page, "Pausadas", "1");

    // Reactivar y cancelar.
    await sidebar.getByRole("link", { name: "Suscripciones" }).click();
    await chooseSubscriptionAction(page, "Netflix", "Reactivar");
    await alertDialog(page).getByRole("button", { name: "Reactivar" }).click();
    await expect(alertDialog(page)).toBeHidden();
    await chooseSubscriptionAction(page, "Netflix", "Cancelar");
    await alertDialog(page).getByRole("button", { name: "Cancelar suscripción" }).click();
    await expect(alertDialog(page)).toBeHidden();
    await sidebar.getByRole("link", { name: "Dashboard" }).click();
    await expectIndicator(page, "Canceladas", "1");
    await expectIndicator(page, "Pausadas", "0");
    await expectIndicator(page, "Gasto anual estimado", 0);
  });

  test("acciones rápidas: nueva suscripción, registrar pago (sin activas y con selector) y enlaces", async ({
    page,
  }) => {
    const { account, client } = await newAccount("dash-quick");
    await loginAs(page, account);
    const quick = dashboardRegion(page, "Acciones rápidas");

    await quick.getByRole("button", { name: "Nueva suscripción" }).click();
    await expect(dialog(page).getByRole("heading", { name: "Nueva suscripción" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog(page)).toBeHidden();

    // Sin activas: el diálogo lo explica.
    await quick.getByRole("button", { name: "Registrar pago" }).click();
    await expect(dialog(page)).toContainText("No tienes suscripciones activas.");
    await dialog(page).getByRole("button", { name: "Entendido" }).click();
    await expect(dialog(page)).toBeHidden();

    // Con una activa: selector de suscripción y registro.
    await addSubscriptionDue(client, { name: "Gimnasio", amountCents: 2500, nextBillingDate: today });
    await page.reload();
    await quick.getByRole("button", { name: "Registrar pago" }).click();
    await expect(dialog(page).getByLabel("Suscripción")).toBeVisible();
    await dialog(page).getByRole("button", { name: "Continuar" }).click();
    await dialog(page).getByRole("button", { name: "Confirmar pago" }).click();
    await expect(dialog(page)).toBeHidden();
    await expectIndicator(page, "Pagado este mes", 2500);
    await expect(
      page.getByRole("main").getByText("1 pago este mes, de cualquier suscripción", { exact: false }),
    ).toBeVisible();

    for (const [label, path, heading] of [
      ["Ver suscripciones", "/subscriptions", "Suscripciones"],
      ["Ver categorías", "/categories", "Categorías"],
      ["Ver historial de pagos", "/payments", "Historial de pagos"],
    ] as const) {
      await quick.getByRole("link", { name: label }).click();
      await expect(page).toHaveURL(new RegExp(`${path}$`));
      await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
      await page.goBack();
      await expect(page.getByRole("heading", { level: 1, name: "Dashboard" })).toBeVisible();
    }
  });
});

test.describe("Dashboard: seguridad y responsive", () => {
  test("no muestra datos de otra cuenta", async ({ page }) => {
    const owner = await newAccount("dash-owner");
    const secret = await addSubscriptionDue(owner.client, {
      name: "Secreto ajeno",
      amountCents: 4321,
      nextBillingDate: today,
    });
    await payInOrder(owner.client, secret, [{ date: today, cents: 4321 }]);

    const { account } = await newAccount("dash-viewer");
    await loginAs(page, account);
    const main = page.getByRole("main");
    await expect(page.getByRole("heading", { level: 1, name: "Dashboard" })).toBeVisible();
    await expect(main).not.toContainText("Secreto ajeno");
    await expect(main).not.toContainText(eur(4321));
    await expectIndicator(page, "Pagado este mes", 0);
    await expectIndicator(page, "Suscripciones activas", "0");
  });

  test.describe("móvil (375 px)", () => {
    test.use({ viewport: { width: 375, height: 812 } });

    test("con datos y gráficos, sin desplazamiento horizontal", async ({ page }) => {
      const { account, client } = await newAccount("dash-mobile");
      const music = await findCategory(client, "Música");
      await addSubscriptionDue(client, {
        name: "Una suscripción con un nombre bastante largo para móvil",
        amountCents: 99_999,
        nextBillingDate: today,
        categoryId: music?.id,
      });
      await addSubscriptionDue(client, { name: "Vencida", amountCents: 450, nextBillingDate: addDays(today, -3) });
      await loginAs(page, account);

      await expect(page.getByRole("heading", { level: 1, name: "Dashboard" })).toBeVisible();
      await expect(dashboardRegion(page, "Gasto mensual por categoría").getByRole("table")).toBeVisible();
      expect(await hasHorizontalOverflow(page)).toBe(false);
      await dashboardRegion(page, "Evolución de pagos registrados").getByRole("button", { name: "12 meses" }).click();
      expect(await hasHorizontalOverflow(page)).toBe(false);
      const button = page.getByRole("button", { name: "Registrar pago de Vencida" });
      const box = await button.boundingBox();
      expect(box?.height ?? 0).toBeGreaterThanOrEqual(32);
    });
  });

  test.describe("tablet (768 px)", () => {
    test.use({ viewport: { width: 768, height: 1024 } });

    test("tarjetas en 2 columnas y sin desplazamiento horizontal", async ({ page }) => {
      const { account, client } = await newAccount("dash-tablet");
      await addSubscriptionDue(client, { name: "Netflix", amountCents: 1299, nextBillingDate: addDays(today, 2) });
      await loginAs(page, account);

      const first = page.getByRole("main").getByRole("listitem", { name: /^Gasto mensual estimado:/ });
      const second = page.getByRole("main").getByRole("listitem", { name: /^Gasto anual estimado:/ });
      const third = page.getByRole("main").getByRole("listitem", { name: /^Pagado este mes:/ });
      const [a, b, c] = await Promise.all([first.boundingBox(), second.boundingBox(), third.boundingBox()]);
      expect(a?.y).toBe(b?.y);
      expect((c?.y ?? 0) > (a?.y ?? 0)).toBe(true);
      expect(await hasHorizontalOverflow(page)).toBe(false);
    });
  });
});
