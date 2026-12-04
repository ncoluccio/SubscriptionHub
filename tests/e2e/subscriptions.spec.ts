/**
 * E2E de suscripciones (etapa 5, RF-03, RF-06): listado, totales, creación con validación
 * y cálculo de la próxima renovación, edición, estados, eliminación (también con pagos),
 * búsqueda, filtros y orden en la URL, detalle, seguridad y responsive. Cada test usa su
 * propia cuenta (registro + confirmación real con Mailpit), que el globalSetup/
 * globalTeardown borra. Los datos auxiliares se crean con el cliente del propio usuario
 * (sin service_role) y las fechas esperadas se calculan con las funciones de dominio a
 * partir del "hoy" real en Europe/Madrid.
 */
import { expect, test, type Page } from "@playwright/test";

import { annualCostCents, getRenewalDate, proposeNextBillingDate } from "@/lib/domain/billing";
import { addDays, formatDate, todayInMadrid } from "@/lib/domain/dates";

import { createConfirmedAccount, hasHorizontalOverflow, loginAs, type E2EAccount } from "./helpers/auth";
import { findCategory, signInClient, type UserClient } from "./helpers/categories";
import {
  addPayment,
  addSubscription,
  chooseSubscriptionAction,
  eur,
  expectSubscriptionCount,
  expectSummary,
  findSubscription,
  subscriptionItem,
  subscriptionList,
  visibleSubscriptionNames,
} from "./helpers/subscriptions";

async function openSubscriptions(page: Page, account: E2EAccount, path = "/subscriptions"): Promise<void> {
  await loginAs(page, account);
  await page.goto(path);
  await expect(page.getByRole("heading", { level: 1, name: "Suscripciones" })).toBeVisible();
  await expect(
    subscriptionList(page).or(page.getByRole("main").getByText("Todavía no tienes suscripciones")),
  ).toBeVisible();
}

/** Cuenta nueva con su cliente de datos. */
async function newAccount(label: string): Promise<{ account: E2EAccount; client: UserClient }> {
  const account = await createConfirmedAccount(label);
  return { account, client: await signInClient(account) };
}

/**
 * Fecha de inicio (anterior a hoy) de una suscripción mensual cuya próxima renovación
 * propuesta es exactamente `next` (válido también en fin de mes y en bisiestos).
 */
function startWithRenewalOn(next: string, today: string): string {
  for (let days = 1; days <= 400; days += 1) {
    const start = addDays(today, -days);
    if (proposeNextBillingDate(start, "monthly", today) === next) return start;
  }
  throw new Error(`No hay un inicio mensual con renovación el ${next}`);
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

test.describe("Suscripciones: listado y totales", () => {
  test("estado vacío con totales a cero", async ({ page }) => {
    const { account } = await newAccount("sub-empty");
    await openSubscriptions(page, account);

    await expect(
      page.getByRole("main").getByRole("heading", { name: "Todavía no tienes suscripciones" }),
    ).toBeVisible();
    await expectSubscriptionCount(page, "0 suscripciones");
    await expectSummary(page, "Suscripciones", "0");
    await expectSummary(page, "Gasto mensual equivalente", 0);
    await expect(page.getByRole("searchbox", { name: "Buscar suscripciones por nombre" })).toHaveCount(0);
  });

  test("muestra los datos traducidos, importes en es-ES, renovación con indicador y «—» si no está activa", async ({
    page,
  }) => {
    const { account, client } = await newAccount("sub-list");
    const today = todayInMadrid();
    const music = await findCategory(client, "Música");
    await addSubscription(client, { name: "Spotify", amountCents: 1299, categoryId: music?.id ?? null });
    await addSubscription(client, { name: "Seguro hogar", amountCents: 123_456, cycle: "yearly" });
    await addSubscription(client, { name: "Revista", amountCents: 3000, cycle: "quarterly" });
    await addSubscription(client, { name: "Gimnasio", amountCents: 4000, cycle: "semiannual", status: "paused" });
    await addSubscription(client, { name: "Antigua", amountCents: 500, status: "cancelled" });
    // Activa con la renovación almacenada vencida (no se avanza al mostrarla).
    const overdueStart = addDays(today, -400);
    await addSubscription(client, {
      name: "Atrasada",
      amountCents: 100,
      startDate: overdueStart,
      nextBillingDate: getRenewalDate(overdueStart, "monthly", 1),
    });

    await openSubscriptions(page, account);

    await expectSubscriptionCount(page, "6 suscripciones");
    const spotify = subscriptionItem(page, "Spotify");
    await expect(spotify).toContainText(`${eur(1299)} / mes`);
    await expect(spotify).toContainText("Mensual");
    await expect(spotify).toContainText("Activa");
    await expect(spotify).toContainText("Música");
    await expect(spotify).toContainText(formatDate(proposeNextBillingDate(today, "monthly", today)));
    await expect(subscriptionItem(page, "Seguro hogar")).toContainText(`${eur(123_456)} / año`);
    await expect(subscriptionItem(page, "Seguro hogar")).toContainText("1234,56");
    await expect(subscriptionItem(page, "Revista")).toContainText("Trimestral");
    await expect(subscriptionItem(page, "Revista")).toContainText(`Equivalente mensual${eur(1000)}`);
    await expect(subscriptionItem(page, "Gimnasio")).toContainText("Semestral");
    await expect(subscriptionItem(page, "Gimnasio")).toContainText("Pausada");
    await expect(subscriptionItem(page, "Gimnasio")).toContainText("Próxima renovación—");
    await expect(subscriptionItem(page, "Antigua")).toContainText("Cancelada");
    await expect(subscriptionItem(page, "Antigua")).toContainText("Próxima renovación—");
    await expect(subscriptionItem(page, "Antigua")).toContainText("Sin categoría");
    await expect(subscriptionItem(page, "Atrasada")).toContainText("Vencida");
    await expect(subscriptionItem(page, "Atrasada")).toContainText(
      formatDate(getRenewalDate(overdueStart, "monthly", 1)),
    );

    // Totales generales: solo las activas (RN-02); mensual = anual total / 12 (RN-04).
    const annual =
      annualCostCents(1299, "monthly") +
      annualCostCents(123_456, "yearly") +
      annualCostCents(3000, "quarterly") +
      annualCostCents(100, "monthly");
    await expectSummary(page, "Suscripciones", "6");
    await expectSummary(page, "Activas", "4");
    await expectSummary(page, "Gasto anual equivalente", annual);
    await expectSummary(page, "Gasto mensual equivalente", Math.floor((annual + 6) / 12));

    // Orden por defecto: próxima renovación ascendente, pausadas y canceladas al final.
    const names = await visibleSubscriptionNames(page);
    expect(names[0]).toBe("Atrasada");
    expect(names.slice(-2)).toEqual(["Antigua", "Gimnasio"]);
  });

  test("indicadores Hoy, Próxima (7 días) y Futura (8 días) según la fecha de Madrid", async ({ page }) => {
    const { account, client } = await newAccount("sub-indicators");
    const today = todayInMadrid();
    for (const [name, days] of [
      ["Renueva hoy", 0],
      ["Renueva en 7 días", 7],
      ["Renueva en 8 días", 8],
    ] as const) {
      const next = addDays(today, days);
      await addSubscription(client, { name, startDate: startWithRenewalOn(next, today), nextBillingDate: next });
    }

    await openSubscriptions(page, account);

    await expect(subscriptionItem(page, "Renueva hoy")).toContainText(`${formatDate(today)}Hoy`);
    await expect(subscriptionItem(page, "Renueva en 7 días")).toContainText("Próxima");
    await expect(subscriptionItem(page, "Renueva en 8 días")).toContainText("Futura");
  });
});

test.describe("Suscripciones: creación", () => {
  test("valida en el cliente, propone la próxima renovación, crea y persiste al recargar", async ({ page }) => {
    const { account } = await newAccount("sub-create");
    const today = todayInMadrid();
    await openSubscriptions(page, account);

    await page.getByRole("button", { name: "Nueva suscripción" }).click();
    const form = dialog(page);
    await expect(form.getByRole("heading", { name: "Nueva suscripción" })).toBeVisible();
    await expect(form.getByLabel("Nombre")).toBeFocused();
    // Valores por defecto: hoy, mensual, activa y la primera renovación del calendario.
    await expect(form.getByLabel("Fecha de inicio")).toHaveValue(today);
    await expect(form.getByLabel("Periodicidad")).toHaveValue("monthly");
    await expect(form.getByLabel("Estado")).toHaveValue("active");
    await expect(form.getByLabel("Próxima renovación")).toHaveValue(proposeNextBillingDate(today, "monthly", today));

    // Obligatorios.
    await form.getByRole("button", { name: "Crear suscripción" }).click();
    await expect(form.getByRole("alert")).toContainText("Revisa los campos marcados.");
    await expect(form.getByText("Introduce un nombre para la suscripción.")).toBeVisible();
    await expect(form.getByText("Introduce el importe.")).toBeVisible();
    await expect(form.getByText("Elige una categoría o «Sin categoría».")).toBeVisible();
    await expect(form.getByLabel("Nombre")).toBeFocused();

    // Importe con 3 decimales y separador de miles.
    await form.getByLabel("Nombre").fill("Disney+");
    await form.getByLabel("Importe (€)").fill("12,999");
    await expect(form.getByText(/^Introduce un importe válido/)).toBeVisible();
    await form.getByLabel("Importe (€)").fill("1.234,56");
    await expect(form.getByText(/^Introduce un importe válido/)).toBeVisible();
    await form.getByLabel("Importe (€)").fill("0");
    await expect(form.getByText("El importe debe ser mayor que 0.")).toBeVisible();
    await form.getByLabel("Importe (€)").fill("8,99");
    await form.getByLabel("Categoría").selectOption({ label: "Entretenimiento" });

    // Cambiar la periodicidad recalcula la próxima renovación y lo avisa.
    await form.getByLabel("Periodicidad").selectOption({ label: "Anual" });
    const yearly = proposeNextBillingDate(today, "yearly", today);
    await expect(form.getByLabel("Próxima renovación")).toHaveValue(yearly);
    await expect(form.getByRole("status")).toContainText(`se ha recalculado a ${formatDate(yearly)}`);

    // Una fecha fuera del calendario se rechaza sugiriendo la válida más cercana.
    await form.getByLabel("Próxima renovación").fill(addDays(yearly, 3));
    await expect(form.getByText(`Fecha válida más cercana: ${formatDate(yearly)}.`)).toBeVisible();
    await form.getByLabel("Próxima renovación").fill(yearly);
    await form.getByLabel("Sitio web (opcional)").fill("javascript:alert(1)");
    await expect(form.getByText(/empiece por http:\/\/ o https:\/\//)).toBeVisible();
    await form.getByLabel("Sitio web (opcional)").fill("https://www.disneyplus.com");

    await form.getByRole("button", { name: "Crear suscripción" }).click();
    await expect(form).toBeHidden();
    await expect(successMessage(page, "Suscripción «Disney+» creada.")).toBeVisible();
    const card = subscriptionItem(page, "Disney+");
    await expect(card).toContainText(`${eur(899)} / año`);
    await expect(card).toContainText("Entretenimiento");
    await expect(card).toContainText(formatDate(yearly));
    await expectSummary(page, "Gasto anual equivalente", 899);

    await page.reload();
    await expect(subscriptionItem(page, "Disney+")).toContainText(formatDate(yearly));
    const client = await signInClient(account);
    expect(await findSubscription(client, "Disney+")).toMatchObject({
      amount: 8.99,
      currency: "EUR",
      billing_cycle: "yearly",
      start_date: today,
      billing_anchor_day: Number(today.slice(8)),
      next_billing_date: yearly,
      website_url: "https://www.disneyplus.com",
    });
  });

  test("permite «Sin categoría» y conserva lo escrito si el servidor rechaza la categoría", async ({ page }) => {
    const { account, client } = await newAccount("sub-create-server");
    const category = await client.from("categories").insert({ name: "Temporal", color: "#22c55e" }).select().single();
    await openSubscriptions(page, account);

    await page.getByRole("button", { name: "Nueva suscripción" }).click();
    const form = dialog(page);
    await form.getByLabel("Nombre").fill("Con categoría borrada");
    await form.getByLabel("Importe (€)").fill("5");
    await form.getByLabel("Categoría").selectOption({ label: "Temporal" });
    // Otra pestaña elimina la categoría antes de guardar.
    await client
      .from("categories")
      .delete()
      .eq("id", category.data?.id ?? "");
    await form.getByRole("button", { name: "Crear suscripción" }).click();

    await expect(form.getByRole("alert")).toContainText("La categoría elegida ya no existe o no es tuya.");
    await expect(form.getByLabel("Nombre")).toHaveValue("Con categoría borrada");
    await expect(form.getByLabel("Importe (€)")).toHaveValue("5");

    await form.getByLabel("Categoría").selectOption({ label: "Sin categoría" });
    await form.getByRole("button", { name: "Crear suscripción" }).click();
    await expect(form).toBeHidden();
    await expect(subscriptionItem(page, "Con categoría borrada")).toContainText("Sin categoría");
  });
});

test.describe("Suscripciones: edición", () => {
  test("muestra los valores actuales y guarda importe, categoría, periodicidad y renovación", async ({ page }) => {
    const { account, client } = await newAccount("sub-edit");
    const today = todayInMadrid();
    const music = await findCategory(client, "Música");
    await addSubscription(client, { name: "Tidal", amountCents: 999, categoryId: music?.id ?? null });
    await openSubscriptions(page, account);

    await chooseSubscriptionAction(page, "Tidal", "Editar");
    const form = dialog(page);
    await expect(form.getByRole("heading", { name: "Editar suscripción" })).toBeVisible();
    await expect(form.getByLabel("Nombre")).toHaveValue("Tidal");
    await expect(form.getByLabel("Importe (€)")).toHaveValue("9,99");
    await expect(form.getByLabel("Periodicidad")).toHaveValue("monthly");
    await expect(form.getByLabel("Categoría")).toHaveValue(music?.id ?? "");

    await form.getByLabel("Importe (€)").fill("15.5");
    await form.getByLabel("Categoría").selectOption({ label: "Software" });
    await form.getByLabel("Periodicidad").selectOption({ label: "Trimestral" });
    const quarterly = proposeNextBillingDate(today, "quarterly", today);
    await expect(form.getByRole("status")).toContainText(`se ha recalculado a ${formatDate(quarterly)}`);
    // El usuario puede elegir otra fecha del calendario (la segunda renovación).
    const second = getRenewalDate(today, "quarterly", 2);
    await form.getByLabel("Próxima renovación").fill(second);
    await form.getByRole("button", { name: "Guardar cambios" }).click();

    await expect(form).toBeHidden();
    await expect(successMessage(page, "Suscripción «Tidal» actualizada.")).toBeVisible();
    const card = subscriptionItem(page, "Tidal");
    await expect(card).toContainText(`${eur(1550)} / trimestre`);
    await expect(card).toContainText("Software");
    await expect(card).toContainText(formatDate(second));
    await expectSummary(page, "Gasto anual equivalente", 1550 * 4);

    await page.reload();
    await expect(subscriptionItem(page, "Tidal")).toContainText(`${eur(1550)} / trimestre`);
    expect(await findSubscription(client, "Tidal")).toMatchObject({ amount: 15.5, next_billing_date: second });
  });

  test("cambiar el estado en el formulario pide confirmación; «Volver» no guarda y conserva lo escrito", async ({
    page,
  }) => {
    const { account, client } = await newAccount("sub-edit-status");
    const today = todayInMadrid();
    const start = addDays(today, -200);
    const stored = getRenewalDate(start, "monthly", 1);
    await addSubscription(client, { name: "Deezer" });
    await addSubscription(client, { name: "Vencida", status: "paused", startDate: start, nextBillingDate: stored });
    await openSubscriptions(page, account);

    // Pausar desde la edición: confirmación; «Volver» no guarda nada.
    await chooseSubscriptionAction(page, "Deezer", "Editar");
    const form = dialog(page);
    await form.getByLabel("Nombre").fill("Deezer HiFi");
    await form.getByLabel("Estado", { exact: true }).selectOption({ label: "Pausada" });
    await form.getByRole("button", { name: "Guardar cambios" }).click();
    const confirm = alertDialog(page);
    await expect(confirm.getByRole("heading", { name: "Pausar suscripción" })).toBeVisible();
    await confirm.getByRole("button", { name: "Volver" }).click();
    await expect(confirm).toBeHidden();
    await expect(form.getByLabel("Nombre")).toHaveValue("Deezer HiFi");
    await expect(form.getByLabel("Estado", { exact: true })).toHaveValue("paused");
    expect(await findSubscription(client, "Deezer")).toMatchObject({ status: "active" });

    // Confirmar guarda todos los cambios.
    await form.getByRole("button", { name: "Guardar cambios" }).click();
    await alertDialog(page).getByRole("button", { name: "Pausar" }).click();
    await expect(form).toBeHidden();
    await expect(subscriptionItem(page, "Deezer HiFi")).toContainText("Pausada");
    expect(await findSubscription(client, "Deezer HiFi")).toMatchObject({ status: "paused", cancelled_at: null });

    // Reactivar desde la edición con la renovación vencida: se elige la fecha.
    await chooseSubscriptionAction(page, "Vencida", "Editar");
    await dialog(page).getByLabel("Estado", { exact: true }).selectOption({ label: "Activa" });
    await dialog(page).getByRole("button", { name: "Guardar cambios" }).click();
    const proposed = proposeNextBillingDate(start, "monthly", today);
    await expect(alertDialog(page)).toContainText(`(${formatDate(stored)}) ya ha pasado`);
    await expect(alertDialog(page).getByRole("radio", { name: /^Actualizar a/ })).toBeChecked();
    await alertDialog(page).getByRole("button", { name: "Reactivar" }).click();
    await expect(dialog(page)).toBeHidden();
    expect(await findSubscription(client, "Vencida")).toMatchObject({ status: "active", next_billing_date: proposed });
  });
});

test.describe("Suscripciones: estados", () => {
  test("pausar, reactivar y cancelar con confirmación actualizan la tarjeta y los totales", async ({ page }) => {
    const { account, client } = await newAccount("sub-status");
    const today = todayInMadrid();
    await addSubscription(client, { name: "Netflix", amountCents: 1200 });
    await openSubscriptions(page, account);
    await expectSummary(page, "Gasto mensual equivalente", 1200);

    await chooseSubscriptionAction(page, "Netflix", "Pausar");
    await expect(alertDialog(page)).toContainText("¿Pausar «Netflix»?");
    await alertDialog(page).getByRole("button", { name: "Pausar" }).click();
    await expect(alertDialog(page)).toBeHidden();
    await expect(successMessage(page, "Suscripción «Netflix» pausada.")).toBeVisible();
    await expect(subscriptionItem(page, "Netflix")).toContainText("Pausada");
    await expect(subscriptionItem(page, "Netflix")).toContainText("Próxima renovación—");
    await expectSummary(page, "Activas", "0");
    await expectSummary(page, "Gasto mensual equivalente", 0);

    await chooseSubscriptionAction(page, "Netflix", "Reactivar");
    await alertDialog(page).getByRole("button", { name: "Reactivar" }).click();
    await expect(successMessage(page, "Suscripción «Netflix» reactivada.")).toBeVisible();
    await expect(subscriptionItem(page, "Netflix")).toContainText("Activa");
    await expect(subscriptionItem(page, "Netflix")).toContainText(
      formatDate(proposeNextBillingDate(today, "monthly", today)),
    );
    await expectSummary(page, "Gasto mensual equivalente", 1200);

    await chooseSubscriptionAction(page, "Netflix", "Cancelar");
    // «Volver» cierra sin cambios.
    await alertDialog(page).getByRole("button", { name: "Volver" }).click();
    await expect(subscriptionItem(page, "Netflix")).toContainText("Activa");
    await chooseSubscriptionAction(page, "Netflix", "Cancelar");
    await alertDialog(page).getByRole("button", { name: "Cancelar suscripción" }).click();
    await expect(successMessage(page, "Suscripción «Netflix» cancelada.")).toBeVisible();
    await expect(subscriptionItem(page, "Netflix")).toContainText("Cancelada");
    expect((await findSubscription(client, "Netflix"))?.cancelled_at).not.toBeNull();

    await chooseSubscriptionAction(page, "Netflix", "Reactivar");
    await alertDialog(page).getByRole("button", { name: "Reactivar" }).click();
    await expect(subscriptionItem(page, "Netflix")).toContainText("Activa");
    expect(await findSubscription(client, "Netflix")).toMatchObject({ status: "active", cancelled_at: null });
  });

  test("al reactivar con la renovación vencida se elige entre actualizarla o mantenerla", async ({ page }) => {
    const { account, client } = await newAccount("sub-reactivate");
    const today = todayInMadrid();
    const start = addDays(today, -200);
    const stored = getRenewalDate(start, "monthly", 1);
    await addSubscription(client, { name: "Actualizar", status: "paused", startDate: start, nextBillingDate: stored });
    await addSubscription(client, { name: "Mantener", status: "paused", startDate: start, nextBillingDate: stored });
    await openSubscriptions(page, account);
    const proposed = proposeNextBillingDate(start, "monthly", today);

    await chooseSubscriptionAction(page, "Actualizar", "Reactivar");
    const confirm = alertDialog(page);
    await expect(confirm).toContainText(`(${formatDate(stored)}) ya ha pasado`);
    await expect(
      confirm.getByRole("radio", { name: new RegExp(`Actualizar a ${formatDate(proposed)}`) }),
    ).toBeChecked();
    await confirm.getByRole("button", { name: "Reactivar" }).click();
    await expect(subscriptionItem(page, "Actualizar")).toContainText(formatDate(proposed));
    expect((await findSubscription(client, "Actualizar"))?.next_billing_date).toBe(proposed);

    await chooseSubscriptionAction(page, "Mantener", "Reactivar");
    await alertDialog(page)
      .getByRole("radio", { name: /Mantener/ })
      .check();
    await alertDialog(page).getByRole("button", { name: "Reactivar" }).click();
    await expect(subscriptionItem(page, "Mantener")).toContainText("Vencida");
    expect((await findSubscription(client, "Mantener"))?.next_billing_date).toBe(stored);
  });
});

test.describe("Suscripciones: eliminación", () => {
  test("cancelar conserva la suscripción y confirmar la elimina y devuelve el foco", async ({ page }) => {
    const { account, client } = await newAccount("sub-delete");
    await addSubscription(client, { name: "Prescindible" });
    await openSubscriptions(page, account);

    await chooseSubscriptionAction(page, "Prescindible", "Eliminar");
    await expect(alertDialog(page)).toContainText("¿Seguro que quieres eliminar «Prescindible»?");
    await expect(alertDialog(page)).toContainText("no se puede deshacer");
    await alertDialog(page).getByRole("button", { name: "Cancelar" }).click();
    await expect(subscriptionItem(page, "Prescindible")).toBeVisible();

    await chooseSubscriptionAction(page, "Prescindible", "Eliminar");
    await alertDialog(page).getByRole("button", { name: "Eliminar" }).click();
    await expect(successMessage(page, "Suscripción «Prescindible» eliminada.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Nueva suscripción" })).toBeFocused();
    await expect(
      page.getByRole("main").getByRole("heading", { name: "Todavía no tienes suscripciones" }),
    ).toBeVisible();
    expect(await findSubscription(client, "Prescindible")).toBeNull();
  });

  test("con pagos no se puede eliminar y se ofrece cancelarla", async ({ page }) => {
    const { account, client } = await newAccount("sub-delete-payments");
    const subscription = await addSubscription(client, { name: "Con historial" });
    await addPayment(client, subscription);
    await openSubscriptions(page, account);

    await chooseSubscriptionAction(page, "Con historial", "Eliminar");
    const confirm = alertDialog(page);
    await expect(confirm).toContainText("No se puede eliminar «Con historial» porque tiene 1 pago registrado");
    await expect(confirm.getByRole("button", { name: "Eliminar" })).toHaveCount(0);
    await confirm.getByRole("button", { name: "Cancelar la suscripción" }).click();
    await expect(confirm).toBeHidden();
    await expect(subscriptionItem(page, "Con historial")).toContainText("Cancelada");
    expect(await findSubscription(client, "Con historial")).toMatchObject({ status: "cancelled" });
  });

  test("si se registra un pago tras abrir la confirmación, el servidor impide el borrado", async ({ page }) => {
    const { account, client } = await newAccount("sub-delete-race");
    const subscription = await addSubscription(client, { name: "Carrera" });
    await openSubscriptions(page, account);

    await chooseSubscriptionAction(page, "Carrera", "Eliminar");
    await addPayment(client, subscription);
    await alertDialog(page).getByRole("button", { name: "Eliminar" }).click();

    await expect(alertDialog(page)).toContainText("No se puede eliminar «Carrera» porque tiene pagos registrados");
    await expect(alertDialog(page).getByRole("button", { name: "Cancelar la suscripción" })).toBeVisible();
    expect(await findSubscription(client, "Carrera")).not.toBeNull();
  });
});

test.describe("Suscripciones: búsqueda, filtros y orden", () => {
  test("filtros combinables reflejados en la URL, limpiar y orden", async ({ page }) => {
    const { account, client } = await newAccount("sub-filters");
    const music = await findCategory(client, "Música");
    await addSubscription(client, { name: "Spotify", amountCents: 1099, categoryId: music?.id ?? null });
    await addSubscription(client, {
      name: "Música clásica",
      amountCents: 3000,
      cycle: "quarterly",
      categoryId: music?.id ?? null,
    });
    await addSubscription(client, { name: "iCloud", amountCents: 99 });
    await addSubscription(client, { name: "Ábaco", amountCents: 12_000, cycle: "yearly", status: "paused" });
    await openSubscriptions(page, account);
    await expectSubscriptionCount(page, "4 suscripciones");
    const main = page.getByRole("main");

    // Búsqueda sin mayúsculas ni acentos, en la URL y conservada al recargar.
    await page.getByRole("searchbox", { name: "Buscar suscripciones por nombre" }).fill("MUSICA");
    await expectSubscriptionCount(page, "1 de 4 suscripciones");
    expect(await visibleSubscriptionNames(page)).toEqual(["Música clásica"]);
    await expect(page).toHaveURL(/\/subscriptions\?q=MUSICA$/);
    await page.reload();
    await expect(page.getByRole("searchbox", { name: "Buscar suscripciones por nombre" })).toHaveValue("MUSICA");
    await expectSubscriptionCount(page, "1 de 4 suscripciones");

    // Limpiar filtros.
    await main.getByRole("button", { name: "Limpiar filtros" }).click();
    await expectSubscriptionCount(page, "4 suscripciones");
    await expect(page).toHaveURL(/\/subscriptions$/);

    // Cada filtro por separado.
    await main.getByLabel("Categoría").selectOption({ label: "Música" });
    await expectSubscriptionCount(page, "2 de 4 suscripciones");
    await main.getByLabel("Categoría").selectOption({ label: "Sin categoría" });
    expect((await visibleSubscriptionNames(page)).sort()).toEqual(["iCloud", "Ábaco"].sort());
    await main.getByLabel("Categoría").selectOption({ label: "Todas" });
    await main.getByLabel("Estado").selectOption({ label: "Pausada" });
    expect(await visibleSubscriptionNames(page)).toEqual(["Ábaco"]);
    await main.getByLabel("Estado").selectOption({ label: "Todos" });
    await main.getByLabel("Periodicidad").selectOption({ label: "Trimestral" });
    expect(await visibleSubscriptionNames(page)).toEqual(["Música clásica"]);

    // Combinación: categoría + periodicidad + estado, en la URL.
    await main.getByLabel("Periodicidad").selectOption({ label: "Mensual" });
    await main.getByLabel("Categoría").selectOption({ label: "Música" });
    await main.getByLabel("Estado").selectOption({ label: "Activa" });
    expect(await visibleSubscriptionNames(page)).toEqual(["Spotify"]);
    await expect(page).toHaveURL(new RegExp(`category=${music?.id}&status=active&cycle=monthly`));
    await page.reload();
    await expectSubscriptionCount(page, "1 de 4 suscripciones");
    expect(await visibleSubscriptionNames(page)).toEqual(["Spotify"]);

    // Sin resultados (distinto del estado vacío).
    await page.getByRole("searchbox", { name: "Buscar suscripciones por nombre" }).fill("zzz");
    await expect(main.getByRole("heading", { name: "Ninguna suscripción coincide con los filtros" })).toBeVisible();
    await expectSubscriptionCount(page, "0 de 4 suscripciones");
    await main.getByRole("button", { name: "Limpiar filtros" }).click();
    await expectSubscriptionCount(page, "4 suscripciones");

    // Orden.
    await main.getByLabel("Ordenar por").selectOption({ label: "Nombre (A-Z)" });
    expect(await visibleSubscriptionNames(page)).toEqual(["Ábaco", "iCloud", "Música clásica", "Spotify"]);
    await expect(page).toHaveURL(/sort=name-asc/);
    await main.getByLabel("Ordenar por").selectOption({ label: "Importe (mayor a menor)" });
    expect(await visibleSubscriptionNames(page)).toEqual(["Ábaco", "Música clásica", "Spotify", "iCloud"]);
    await main.getByLabel("Ordenar por").selectOption({ label: "Coste mensual (menor a mayor)" });
    // Música clásica y Ábaco cuestan lo mismo al año (120 €): desempate por nombre.
    expect(await visibleSubscriptionNames(page)).toEqual(["iCloud", "Ábaco", "Música clásica", "Spotify"]);

    // Parámetros inválidos en la URL: se ignoran.
    await page.goto("/subscriptions?status=deleted&sort=precio&category=otra");
    await expectSubscriptionCount(page, "4 suscripciones");
  });
});

test.describe("Suscripciones: detalle", () => {
  test("muestra todos los campos, enlace seguro y permite eliminar volviendo al listado", async ({ page }) => {
    const { account, client } = await newAccount("sub-detail");
    const subscription = await addSubscription(client, {
      name: "Detallada",
      amountCents: 1000,
      cycle: "quarterly",
      status: "paused",
      description: "Plan anual de prueba",
      websiteUrl: "https://example.com/plan",
    });
    await openSubscriptions(page, account);

    await subscriptionItem(page, "Detallada").getByRole("link", { name: "Detallada" }).click();
    await expect(page).toHaveURL(new RegExp(`/subscriptions/${subscription.id}$`));
    await expect(page.getByRole("heading", { level: 1, name: "Detallada" })).toBeVisible();
    const main = page.getByRole("main");
    // Solo la sección del detalle: el listado visitado antes sigue oculto en el DOM (<Activity>).
    const data = main.getByRole("region", { name: "Datos de la suscripción" });
    await expect(data).toContainText(`${eur(1000)} / trimestre`);
    await expect(data).toContainText("Trimestral");
    await expect(data).toContainText(`Equivalente mensual${eur(333)}`);
    await expect(data).toContainText(`Coste anual${eur(4000)}`);
    await expect(data).toContainText("Próxima renovación—");
    await expect(data).toContainText("Plan anual de prueba");
    // El estado aparece en la cabecera y (desde la etapa 6) en el resumen del historial de pagos.
    await expect(main.getByText("Pausada", { exact: true }).filter({ visible: true })).toHaveCount(2);
    const link = data.getByRole("link", { name: /https:\/\/example\.com\/plan/ });
    await expect(link).toHaveAttribute("rel", "noopener noreferrer");
    await expect(link).toHaveAttribute("target", "_blank");

    await main.getByRole("button", { name: "Reactivar" }).click();
    await alertDialog(page).getByRole("button", { name: "Reactivar" }).click();
    await expect(main.getByText("Activa", { exact: true }).filter({ visible: true })).toHaveCount(2);
    await expect(data).not.toContainText("Próxima renovación—");

    await main.getByRole("button", { name: "Eliminar" }).click();
    await alertDialog(page).getByRole("button", { name: "Eliminar" }).click();
    await expect(page).toHaveURL(/\/subscriptions$/);
    await expect(page.getByRole("heading", { level: 1, name: "Suscripciones" })).toBeVisible();
    expect(await findSubscription(client, "Detallada")).toBeNull();
  });
});

test.describe("Suscripciones: seguridad", () => {
  test("un usuario anónimo no accede a /subscriptions ni al detalle", async ({ page }) => {
    await page.goto("/subscriptions");
    await expect(page).toHaveURL(/\/login\?next=%2Fsubscriptions$/);
    const id = "00000000-0000-4000-8000-000000000000";
    await page.goto(`/subscriptions/${id}`);
    await expect(page).toHaveURL(
      (url) => url.pathname === "/login" && url.searchParams.get("next") === `/subscriptions/${id}`,
    );
  });

  test("la suscripción de otra cuenta se trata como inexistente y no se puede modificar manipulando el id", async ({
    page,
  }) => {
    const [owner, attacker] = await Promise.all([newAccount("sub-owner"), newAccount("sub-attacker")]);
    const target = await addSubscription(owner.client, { name: "Ajena", amountCents: 1500 });
    const own = await addSubscription(attacker.client, { name: "Propia", amountCents: 700 });

    await loginAs(page, attacker.account);
    // Misma respuesta que una id inexistente: la página «no encontrada» (con Cache Components
    // la respuesta ya ha empezado a enviarse, así que el estado HTTP es 200 + noindex).
    await page.goto(`/subscriptions/${target.id}`);
    await expect(page.getByRole("heading", { name: "Suscripción no encontrada" })).toBeVisible();
    await expect(page.locator('meta[name="robots"][content="noindex"]')).toHaveCount(1);
    await page.goto("/subscriptions/00000000-0000-4000-8000-000000000000");
    await expect(page.getByRole("heading", { name: "Suscripción no encontrada" })).toBeVisible();
    await page.goto("/subscriptions/no-es-un-id");
    await expect(page.getByRole("heading", { name: "Suscripción no encontrada" })).toBeVisible();
    await expect(page.getByText("Ajena")).toHaveCount(0);

    await page.goto("/subscriptions");
    await expect(subscriptionItem(page, "Propia")).toBeVisible();
    await expect(page.getByText("Ajena")).toHaveCount(0);
    // Sustituye el id propio por el ajeno en las peticiones de las Server Actions.
    await page.route("**/subscriptions**", async (route) => {
      const request = route.request();
      const body = request.postData();
      if (request.method() === "POST" && request.headers()["next-action"] && body) {
        await route.continue({ postData: body.replaceAll(own.id, target.id) });
        return;
      }
      await route.continue();
    });

    await chooseSubscriptionAction(page, "Propia", "Editar");
    await dialog(page).getByLabel("Nombre").fill("Hackeada");
    await dialog(page).getByRole("button", { name: "Guardar cambios" }).click();
    await expect(dialog(page).getByRole("alert")).toContainText("No se encontró la suscripción");
    await page.keyboard.press("Escape");
    await expect(dialog(page)).toBeHidden();

    await chooseSubscriptionAction(page, "Propia", "Pausar");
    await alertDialog(page).getByRole("button", { name: "Pausar" }).click();
    await expect(alertDialog(page).getByRole("alert")).toContainText("No se encontró la suscripción");
    await page.keyboard.press("Escape");

    await chooseSubscriptionAction(page, "Propia", "Eliminar");
    await alertDialog(page).getByRole("button", { name: "Eliminar" }).click();
    await expect(alertDialog(page).getByRole("alert")).toContainText("No se encontró la suscripción");

    expect(await findSubscription(owner.client, "Ajena")).toEqual(target);
    expect(await findSubscription(attacker.client, "Propia")).toEqual(own);
  });
});

test.describe("Suscripciones: accesibilidad y responsive", () => {
  test("el foco entra en el formulario, Escape lo cierra y vuelve al botón", async ({ page }) => {
    const { account } = await newAccount("sub-focus");
    await openSubscriptions(page, account);

    const newButton = page.getByRole("button", { name: "Nueva suscripción" });
    await newButton.click();
    await expect(dialog(page).getByLabel("Nombre")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(dialog(page)).toBeHidden();
    await expect(newButton).toBeFocused();
  });

  test.describe("móvil (375 px)", () => {
    test.use({ viewport: { width: 375, height: 740 } });

    test("el listado y el formulario se usan sin desbordamiento horizontal", async ({ page }) => {
      const { account, client } = await newAccount("sub-mobile");
      await addSubscription(client, { name: "Una suscripción con un nombre bastante largo", amountCents: 123_456 });
      await openSubscriptions(page, account);

      await expect(subscriptionItem(page, "Una suscripción con un nombre bastante largo")).toBeVisible();
      expect(await hasHorizontalOverflow(page)).toBe(false);

      await page.getByRole("button", { name: "Nueva suscripción" }).click();
      await expect(dialog(page).getByLabel("Nombre")).toBeVisible();
      expect(await hasHorizontalOverflow(page)).toBe(false);
      await dialog(page).getByLabel("Nombre").fill("Móvil");
      await dialog(page).getByLabel("Importe (€)").fill("3,50");
      await dialog(page).getByLabel("Categoría").selectOption({ label: "Sin categoría" });
      await dialog(page).getByRole("button", { name: "Crear suscripción" }).click();
      await expect(dialog(page)).toBeHidden();
      await expect(subscriptionItem(page, "Móvil")).toBeVisible();
      expect(await hasHorizontalOverflow(page)).toBe(false);
    });
  });
});
