/**
 * Regresiones de Testing (etapa 7, iteración 1) del dashboard:
 * - Revalidación real (navegación en cliente, sin recargar) tras las operaciones que los E2E
 *   de Develop no cubren: cambiar la periodicidad, reactivar, eliminar una suscripción y
 *   editar o crear una categoría.
 * - El dashboard que `<Activity>` deja montado y oculto tras navegar no es accesible (no
 *   aparece en el árbol de accesibilidad) ni duplica ids en el documento.
 * - Escritorio con 4 tarjetas en una fila; tema oscuro sin desbordamiento; selector 6/12 por
 *   teclado; colores de la dona; sin errores de consola ni de hidratación.
 */
import { expect, test, type Locator, type Page } from "@playwright/test";

import { addDays, todayInMadrid } from "@/lib/domain/dates";

import { createConfirmedAccount, hasHorizontalOverflow, loginAs, type E2EAccount } from "./helpers/auth";
import { chooseCategoryAction, findCategory, signInClient, type UserClient } from "./helpers/categories";
import { addSubscriptionDue, dashboardRegion, expectIndicator, payInOrder } from "./helpers/dashboard";
import { addSubscription, chooseSubscriptionAction, eur, subscriptionItem } from "./helpers/subscriptions";

const today = todayInMadrid();

async function newAccount(label: string): Promise<{ account: E2EAccount; client: UserClient }> {
  const account = await createConfirmedAccount(label);
  return { account, client: await signInClient(account) };
}

function sidebar(page: Page) {
  return page.getByRole("navigation", { name: "Navegación principal" });
}

async function goDashboard(page: Page) {
  await sidebar(page).getByRole("link", { name: "Dashboard" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole("heading", { level: 1, name: "Dashboard" })).toBeVisible();
}

async function goSubscriptions(page: Page) {
  await sidebar(page).getByRole("link", { name: "Suscripciones" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Suscripciones" })).toBeVisible();
}

test.describe("Testing · dashboard: revalidación sin recargar", () => {
  test("cambiar la periodicidad, reactivar y eliminar actualizan el dashboard", async ({ page }) => {
    const { account, client } = await newAccount("t-dash-reval");
    await addSubscription(client, { name: "Cambiante", amountCents: 1200, cycle: "monthly" });
    await addSubscription(client, { name: "Dormida", amountCents: 2400, cycle: "yearly", status: "paused" });
    await addSubscription(client, { name: "Prescindible", amountCents: 600, cycle: "monthly" });
    await loginAs(page, account);
    // 12,00 × 12 + 6,00 × 12 = 216,00 €/año.
    await expectIndicator(page, "Gasto anual estimado", 21_600);

    // Periodicidad mensual → trimestral: 12,00 × 4 + 72,00 = 120,00 €/año.
    await goSubscriptions(page);
    await chooseSubscriptionAction(page, "Cambiante", "Editar");
    const form = page.getByRole("dialog");
    await form.getByLabel("Periodicidad").selectOption({ label: "Trimestral" });
    await form.getByRole("button", { name: "Guardar cambios" }).click();
    await expect(form).toBeHidden();
    await goDashboard(page);
    await expectIndicator(page, "Gasto anual estimado", 12_000);

    // Reactivar la pausada: + 24,00 €/año.
    await goSubscriptions(page);
    await chooseSubscriptionAction(page, "Dormida", "Reactivar");
    await page.getByRole("alertdialog").getByRole("button", { name: "Reactivar" }).click();
    await expect(page.getByRole("alertdialog")).toBeHidden();
    await goDashboard(page);
    await expectIndicator(page, "Gasto anual estimado", 14_400);
    await expectIndicator(page, "Pausadas", "0");
    await expectIndicator(page, "Suscripciones activas", "3");

    // Eliminar: − 72,00 €/año y una suscripción menos.
    await goSubscriptions(page);
    await chooseSubscriptionAction(page, "Prescindible", "Eliminar");
    await page.getByRole("alertdialog").getByRole("button", { name: "Eliminar" }).click();
    await expect(page.getByRole("alertdialog")).toBeHidden();
    await goDashboard(page);
    await expectIndicator(page, "Gasto anual estimado", 7_200);
    await expectIndicator(page, "Suscripciones activas", "2");
    await expect(page.getByRole("main").getByText("de 2 suscripciones")).toBeVisible();
  });

  test("editar el nombre de una categoría actualiza la tabla y las listas del dashboard", async ({ page }) => {
    const { account, client } = await newAccount("t-dash-cat");
    const music = await findCategory(client, "Música");
    await addSubscriptionDue(client, {
      name: "Spotify",
      amountCents: 1000,
      nextBillingDate: addDays(today, 3),
      categoryId: music?.id,
    });
    await loginAs(page, account);
    const table = () => dashboardRegion(page, "Gasto mensual por categoría").getByRole("table");
    await expect(table().getByRole("row", { name: /^Música/ })).toBeVisible();

    await sidebar(page).getByRole("link", { name: "Categorías" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Categorías" })).toBeVisible();
    await chooseCategoryAction(page, "Música", "Editar");
    await page.getByRole("dialog").getByLabel("Nombre", { exact: true }).fill("Audio");
    await page.getByRole("dialog").getByRole("button", { name: "Guardar cambios" }).click();
    await expect(page.getByRole("dialog")).toBeHidden();

    await goDashboard(page);
    await expect(table().getByRole("row", { name: /^Audio/ })).toContainText(eur(1000));
    await expect(table()).not.toContainText("Música");
    await expect(
      dashboardRegion(page, "Próximas renovaciones").getByRole("listitem", { name: "Spotify" }),
    ).toContainText("Audio");

    // Nota de Develop: las acciones de categorías no revalidan /subscriptions (preexistente).
    // Con la navegación en cliente el listado también debe mostrar el nombre nuevo.
    await goSubscriptions(page);
    await expect(subscriptionItem(page, "Spotify")).toContainText("Audio");
  });
});

test.describe("Testing · dashboard: conflicto al registrar un pago", () => {
  test("si la vencida se paga en otra pestaña, el dashboard se actualiza al cerrar el aviso (sin recargar)", async ({
    page,
  }) => {
    const { account, client } = await newAccount("t-dash-conflict");
    const overdue = await addSubscriptionDue(client, {
      name: "Carrera",
      amountCents: 700,
      nextBillingDate: addDays(today, -4),
    });
    await loginAs(page, account);
    const item = dashboardRegion(page, "Renovaciones vencidas (1)").getByRole("listitem", { name: "Carrera" });
    await item.getByRole("button", { name: "Registrar pago de Carrera" }).click();
    const form = page.getByRole("dialog");
    await form.getByRole("button", { name: "Continuar" }).click();
    // Otra pestaña registra el mismo periodo.
    await payInOrder(client, overdue, [{ date: today, cents: 700 }]);
    await form.getByRole("button", { name: "Confirmar pago" }).click();
    await expect(form.getByRole("alert")).toContainText("Esta renovación ya se registró o cambió");
    await form.getByRole("button", { name: "Entendido" }).click();
    await expect(form).toBeHidden();

    // Sin recargar: la vencida ya no aparece y el pago cuenta en lo pagado este mes.
    await expect(page.getByText("Sin renovaciones vencidas: tus suscripciones activas están al día.")).toBeVisible();
    await expectIndicator(page, "Pagado este mes", 700);
  });
});

test.describe("Testing · dashboard: accesibilidad y presentación", () => {
  test("el dashboard oculto por <Activity> no es accesible ni duplica ids tras navegar", async ({ page }) => {
    const { account, client } = await newAccount("t-dash-activity");
    await addSubscriptionDue(client, { name: "Netflix", amountCents: 1299, nextBillingDate: addDays(today, 2) });
    await loginAs(page, account);
    await expect(dashboardRegion(page, "Próximas renovaciones")).toBeVisible();

    for (const [link, heading] of [
      ["Suscripciones", "Suscripciones"],
      ["Categorías", "Categorías"],
      ["Historial de pagos", "Historial de pagos"],
    ] as const) {
      await sidebar(page).getByRole("link", { name: link }).click();
      await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
      // Solo un h1 visible/accesible: el del dashboard oculto no cuenta.
      await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
      await expect(page.getByRole("region", { name: "Próximas renovaciones" })).toHaveCount(0);
      await expect(page.getByRole("listitem", { name: /^Gasto mensual estimado:/ })).toHaveCount(0);
      const duplicates = await page.evaluate(() => {
        const seen = new Map<string, number>();
        for (const element of document.querySelectorAll("[id]")) {
          seen.set(element.id, (seen.get(element.id) ?? 0) + 1);
        }
        return [...seen].filter(([, count]) => count > 1).map(([id]) => id);
      });
      expect(duplicates).toEqual([]);
    }
  });

  test.describe("escritorio (1440 px)", () => {
    test.use({ viewport: { width: 1440, height: 900 } });

    test("4 tarjetas principales en una fila", async ({ page }) => {
      const { account } = await newAccount("t-dash-desktop");
      await loginAs(page, account);
      const titles = ["Gasto mensual estimado", "Gasto anual estimado", "Pagado este mes", "Suscripciones activas"];
      const boxes = await Promise.all(
        titles.map((title) =>
          page
            .getByRole("main")
            .getByRole("listitem", { name: new RegExp(`^${title}:`) })
            .boundingBox(),
        ),
      );
      const ys = boxes.map((box) => box?.y);
      expect(new Set(ys).size).toBe(1);
      expect(await hasHorizontalOverflow(page)).toBe(false);
    });
  });

  test.describe("tema oscuro", () => {
    test.use({ colorScheme: "dark", viewport: { width: 375, height: 812 } });

    test("se pinta con el tema oscuro y sin desbordamiento", async ({ page }) => {
      const { account, client } = await newAccount("t-dash-dark");
      await addSubscriptionDue(client, { name: "Vencida", amountCents: 450, nextBillingDate: addDays(today, -2) });
      await loginAs(page, account);
      await expect(page.getByRole("heading", { level: 1, name: "Dashboard" })).toBeVisible();
      await expect(page.locator("html")).toHaveClass(/dark/);
      expect(await hasHorizontalOverflow(page)).toBe(false);
    });
  });

  test("selector 6/12 meses por teclado, sin cambiar los indicadores", async ({ page }) => {
    const { account, client } = await newAccount("t-dash-keyboard");
    await addSubscription(client, { name: "Base", amountCents: 1000 });
    await loginAs(page, account);
    const group = dashboardRegion(page, "Evolución de pagos registrados").getByRole("group", {
      name: "Periodo de la evolución",
    });
    const twelve = group.getByRole("button", { name: "12 meses" });
    await twelve.focus();
    await expect(twelve).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(twelve).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("Shift+Tab");
    await expect(group.getByRole("button", { name: "6 meses" })).toBeFocused();
    await page.keyboard.press("Space");
    await expect(group.getByRole("button", { name: "6 meses" })).toHaveAttribute("aria-pressed", "true");
    await expectIndicator(page, "Gasto mensual estimado", 1000);
  });

  test("la dona usa el color de cada categoría y la consola queda limpia", async ({ page }) => {
    const errors: string[] = [];
    page.on("console", (message) => {
      if (message.type() === "error" || message.type() === "warning") errors.push(message.text());
    });
    page.on("pageerror", (error) => errors.push(error.message));

    const { account, client } = await newAccount("t-dash-colors");
    const music = await findCategory(client, "Música");
    const sub = await addSubscriptionDue(client, {
      name: "Spotify",
      amountCents: 1000,
      nextBillingDate: today,
      categoryId: music?.id,
    });
    await addSubscription(client, { name: "Suelta", amountCents: 500 });
    await payInOrder(client, sub, [{ date: today, cents: 1000 }]);
    await loginAs(page, account);

    const section = dashboardRegion(page, "Gasto mensual por categoría");
    await expect(section.getByRole("table")).toBeVisible();
    const fills = await section
      .locator(".recharts-pie-sector path")
      .evaluateAll((paths) => paths.map((path) => (path.getAttribute("fill") ?? "").toLowerCase()));
    expect(fills.sort()).toEqual([music?.color.toLowerCase() ?? "", "#94a3b8"].sort());

    await dashboardRegion(page, "Evolución de pagos registrados").getByRole("button", { name: "12 meses" }).click();
    await page.reload();
    await expect(page.getByRole("heading", { level: 1, name: "Dashboard" })).toBeVisible();
    expect(errors).toEqual([]);
  });
});

test.describe("Testing · dashboard: tabla de categorías con 4 columnas (375 px, H2 iteración 2)", () => {
  test.use({ viewport: { width: 375, height: 812 } });

  const longName = "Categoría con un nombre larguísimo para el móvil X";

  async function prepare(page: Page, label: string, amountCents: number) {
    const { account, client } = await newAccount(label);
    const { data: category, error } = await client
      .from("categories")
      .insert({ name: longName, color: "#123abc" })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    await addSubscription(client, { name: "Con categoría", amountCents, categoryId: category.id });
    await addSubscription(client, { name: "Sin categoría", amountCents });
    await loginAs(page, account);
    const table = dashboardRegion(page, "Gasto mensual por categoría").getByRole("table");
    await expect(table.getByRole("columnheader")).toHaveText(["Categoría", "Mensual", "Anual", "%"]);
    return table;
  }

  /**
   * Independiente de las fuentes del sistema (el ancho del texto cambia entre Windows y el
   * runner de Linux de la CI): no exige que la tabla quepa entera. Exige que la página no se
   * desplace en horizontal, que, si la tabla desborda, su contenedor sea desplazable, y que las
   * 4 cabeceras y los importes se puedan alcanzar desplazando ese contenedor.
   */
  async function expectReachable(page: Page, table: Locator, amounts: readonly string[]) {
    expect(await hasHorizontalOverflow(page)).toBe(false);
    const container = await table.evaluate((element) => {
      const parent = element.parentElement;
      if (!parent) return null;
      return {
        overflows: parent.scrollWidth > parent.clientWidth,
        overflowX: getComputedStyle(parent).overflowX,
      };
    });
    expect(container).not.toBeNull();
    if (container?.overflows) expect(["auto", "scroll"]).toContain(container.overflowX);

    for (const header of ["Categoría", "Mensual", "Anual", "%"]) {
      const cell = table.getByRole("columnheader", { name: header, exact: true });
      await cell.scrollIntoViewIfNeeded();
      await expect(cell).toBeInViewport();
    }
    for (const amount of amounts) {
      const cell = table.getByRole("cell", { name: amount, exact: true }).first();
      await cell.scrollIntoViewIfNeeded();
      await expect(cell).toBeInViewport();
    }
    // Desplazar el contenedor no desplaza la página.
    expect(await hasHorizontalOverflow(page)).toBe(false);
  }

  test("importes altos realistas (999,99 €/mes) y nombre de 50 caracteres: página sin desplazamiento y columnas alcanzables", async ({
    page,
  }) => {
    expect(longName.length).toBe(50);
    const table = await prepare(page, "t-dash-table375", 99_999);
    await expect(table.getByRole("row", { name: new RegExp(`^${longName}`) })).toContainText(eur(99_999 * 12));
    await expect(table.getByRole("row", { name: /^Total/ })).toContainText(eur(99_999 * 24));
    await expectReachable(page, table, [eur(99_999), eur(99_999 * 12), eur(99_999 * 2), eur(99_999 * 24)]);
  });

  test("importes máximos (99.999,99 €/mes): página sin desplazamiento y columnas alcanzables", async ({ page }) => {
    const table = await prepare(page, "t-dash-table375max", 9_999_999);
    await expect(table.getByRole("row", { name: new RegExp(`^${longName}`) })).toContainText(eur(9_999_999 * 12));
    await expect(table.getByRole("row", { name: /^Total/ })).toContainText(eur(9_999_999 * 24));
    await expectReachable(page, table, [eur(9_999_999), eur(9_999_999 * 12), eur(9_999_999 * 2), eur(9_999_999 * 24)]);
  });
});
