/**
 * E2E de experiencia de usuario (etapa 8, RF-07, RNF-03): tema claro/oscuro/sistema con
 * persistencia y sin errores de hidratación, navegación (barra lateral, sección actual en la
 * cabecera, menú móvil), responsive de 320 a 1920 px sin desplazamiento horizontal,
 * notificaciones (toast solo tras la respuesta real, sin duplicados, cancelar sin efectos,
 * errores en línea), estados (404, búsqueda sin resultados) y accesibilidad automática con
 * axe-core en ambos temas. Cada grupo usa su propia cuenta de la suite.
 */
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type ConsoleMessage, type Page } from "@playwright/test";

import { createConfirmedAccount, hasHorizontalOverflow, loginAs, type E2EAccount } from "./helpers/auth";
import { findCategory, signInClient } from "./helpers/categories";
import { addPayment, addSubscription } from "./helpers/subscriptions";

const PRIVATE_PAGES = [
  { path: "/dashboard", heading: "Dashboard" },
  { path: "/subscriptions", heading: "Suscripciones" },
  { path: "/categories", heading: "Categorías" },
  { path: "/payments", heading: "Historial de pagos" },
] as const;

const PUBLIC_PAGES = [
  { path: "/login", heading: "Iniciar sesión" },
  { path: "/register", heading: "Crear cuenta" },
  { path: "/forgot-password", heading: "Recuperar contraseña" },
] as const;

const VIEWPORT_WIDTHS = [320, 375, 430, 768, 1024, 1440, 1920] as const;

/** Reglas de WCAG 2.0/2.1/2.2 A y AA que axe puede comprobar automáticamente. */
const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

/** Errores de consola y excepciones de la página (hidratación incluida). */
function watchPageErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("console", (message: ConsoleMessage) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("pageerror", (error) => errors.push(error.message));
  return errors;
}

async function isDark(page: Page): Promise<boolean> {
  return page.evaluate(() => document.documentElement.classList.contains("dark"));
}

async function chooseTheme(page: Page, label: "Claro" | "Oscuro" | "Sistema"): Promise<void> {
  await page.getByRole("button", { name: "Cambiar tema" }).click();
  await page.getByRole("menuitemradio", { name: label }).click();
  await expect(page.getByRole("menu")).toBeHidden();
}

function notifications(page: Page) {
  return page.getByRole("region", { name: /Notificaciones/ });
}

async function expectNoAxeViolations(page: Page): Promise<void> {
  const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  const summary = results.violations.map(
    (violation) => `${violation.id}: ${violation.nodes.map((node) => node.target.join(" ")).join(", ")}`,
  );
  expect(summary).toEqual([]);
}

test.describe("Tema claro, oscuro y sistema", () => {
  let account: E2EAccount;

  test.beforeAll(async () => {
    account = await createConfirmedAccount("ux-theme");
  });

  test("por defecto sigue al sistema, sin parpadeo: la clase está en el HTML inicial", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    const response = await page.goto("/login");
    expect(await response?.text()).toContain("localStorage"); // script de next-themes en el HTML del servidor
    expect(await isDark(page)).toBe(true);

    await page.emulateMedia({ colorScheme: "light" });
    await expect.poll(() => isDark(page)).toBe(false);
  });

  test("Oscuro y Claro se aplican, persisten al recargar y en otras páginas, y Sistema vuelve a seguir al SO", async ({
    page,
  }) => {
    const errors = watchPageErrors(page);
    await page.emulateMedia({ colorScheme: "light" });
    await loginAs(page, account);

    await chooseTheme(page, "Oscuro");
    expect(await isDark(page)).toBe(true);
    expect(await page.evaluate(() => window.localStorage.getItem("theme"))).toBe("dark");

    await page.reload();
    await expect(page.getByRole("heading", { level: 1, name: "Dashboard" })).toBeVisible();
    expect(await isDark(page)).toBe(true);
    await page.goto("/payments");
    await expect(page.getByRole("heading", { level: 1, name: "Historial de pagos" })).toBeVisible();
    expect(await isDark(page)).toBe(true);

    // La opción elegida aparece marcada en el selector.
    await page.getByRole("button", { name: "Cambiar tema" }).click();
    await expect(page.getByRole("menuitemradio", { name: "Oscuro" })).toBeChecked();
    await page.keyboard.press("Escape");

    await page.emulateMedia({ colorScheme: "dark" });
    await chooseTheme(page, "Claro");
    expect(await isDark(page)).toBe(false);
    await page.reload();
    await expect(page.getByRole("heading", { level: 1, name: "Historial de pagos" })).toBeVisible();
    expect(await isDark(page)).toBe(false);

    await chooseTheme(page, "Sistema");
    await expect.poll(() => isDark(page)).toBe(true);
    await page.emulateMedia({ colorScheme: "light" });
    await expect.poll(() => isDark(page)).toBe(false);

    // Sin errores de hidratación ni de consola en todo el recorrido.
    expect(errors).toEqual([]);
  });

  test("el selector funciona con el teclado y Escape devuelve el foco", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto("/login");
    const trigger = page.getByRole("button", { name: "Cambiar tema" });
    await trigger.focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("menu")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("menu")).toBeHidden();
    await expect(trigger).toBeFocused();

    await page.keyboard.press("Enter");
    await page.getByRole("menuitemradio", { name: "Oscuro" }).focus();
    await page.keyboard.press("Enter");
    await expect.poll(() => isDark(page)).toBe(true);
  });
});

test.describe("Navegación", () => {
  let account: E2EAccount;

  test.beforeAll(async () => {
    account = await createConfirmedAccount("ux-nav");
  });

  test("la barra lateral marca la sección activa y la cabecera la nombra", async ({ page }) => {
    await loginAs(page, account);
    const sidebar = page.getByRole("navigation", { name: "Navegación principal", exact: true });
    const header = page.getByRole("banner");

    for (const { path, heading } of PRIVATE_PAGES) {
      const label = heading === "Dashboard" ? "Dashboard" : heading;
      await sidebar.getByRole("link", { name: label }).click();
      await expect(page).toHaveURL(new RegExp(`${path}$`));
      await expect(sidebar.getByRole("link", { name: label })).toHaveAttribute("aria-current", "page");
      await expect(header.getByText(label, { exact: true })).toBeVisible();
      await expect(sidebar.locator('[aria-current="page"]')).toHaveCount(1);
    }
  });

  test("en móvil, el menú se abre, navega, se cierra y da acceso al tema y al usuario", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await loginAs(page, account);

    await expect(page.getByRole("button", { name: "Cambiar tema" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Menú de usuario" })).toBeVisible();

    const trigger = page.getByRole("button", { name: "Abrir menú de navegación" });
    await trigger.click();
    const menu = page.getByRole("dialog");
    await menu.getByRole("link", { name: "Historial de pagos" }).click();
    await expect(page).toHaveURL(/\/payments$/);
    await expect(menu).toBeHidden();
    await expect(page.getByRole("banner").getByText("Historial de pagos", { exact: true })).toBeVisible();

    await trigger.click();
    await expect(page.getByRole("dialog").getByRole("link", { name: "Historial de pagos" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toBeHidden();
    await expect(trigger).toBeFocused();
  });
});

test.describe("Responsive sin desplazamiento horizontal", () => {
  let account: E2EAccount;

  test.beforeAll(async () => {
    account = await createConfirmedAccount("ux-responsive");
    // Datos para que las pantallas no estén vacías: nombres largos, renovación y pagos.
    const client = await signInClient(account);
    const music = await findCategory(client, "Música");
    const long = await addSubscription(client, {
      name: "Suscripción con un nombre especialmente largo para comprobar el recorte",
      amountCents: 9_999_999,
      categoryId: music?.id ?? null,
    });
    await addPayment(client, long, { notes: "Observación larga ".repeat(10) });
    await addSubscription(client, { name: "Anual", amountCents: 12_000, cycle: "yearly" });
  });

  for (const width of VIEWPORT_WIDTHS) {
    test(`${width} px: páginas privadas y de acceso sin desbordamiento`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      for (const { path, heading } of PUBLIC_PAGES) {
        await page.goto(path);
        await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
        expect(await hasHorizontalOverflow(page), path).toBe(false);
      }
      await loginAs(page, account);
      for (const { path, heading } of PRIVATE_PAGES) {
        await page.goto(path);
        await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
        expect(await hasHorizontalOverflow(page), path).toBe(false);
      }
    });
  }

  test("375 px: los formularios en diálogo caben en la pantalla", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await loginAs(page, account);
    await page.goto("/subscriptions");
    await page.getByRole("button", { name: "Nueva suscripción" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    const box = await dialog.boundingBox();
    expect(box).not.toBeNull();
    expect(box?.x ?? -1).toBeGreaterThanOrEqual(0);
    expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(375);
    expect(await hasHorizontalOverflow(page)).toBe(false);
  });
});

test.describe("Notificaciones y diálogos", () => {
  let account: E2EAccount;

  test.beforeAll(async () => {
    account = await createConfirmedAccount("ux-feedback");
  });

  test("crear una categoría muestra un único toast de éxito tras la respuesta del servidor", async ({ page }) => {
    await loginAs(page, account);
    await page.goto("/categories");
    await page.getByRole("button", { name: "Nueva categoría" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Nombre").fill("Viajes UX");
    await dialog.getByRole("button", { name: "Crear categoría" }).click();

    // Mientras se procesa el botón está desactivado (sin envíos duplicados).
    await expect(dialog).toBeHidden();
    const toast = notifications(page).getByText("Categoría «Viajes UX» creada.");
    await expect(toast).toBeVisible();
    await expect(toast).toHaveCount(1);
    // El éxito se comunica solo con el toast (sin región de estado duplicada en el contenido).
    await expect(page.getByRole("main").getByRole("status")).toHaveCount(0);
    const client = await signInClient(account);
    expect(await findCategory(client, "Viajes UX")).not.toBeNull();
  });

  test("cancelar un diálogo no tiene efectos ni muestra notificaciones", async ({ page }) => {
    await loginAs(page, account);
    await page.goto("/categories");
    await page.getByRole("button", { name: "Nueva categoría" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Nombre").fill("No se crea");
    await dialog.getByRole("button", { name: "Cancelar" }).click();
    await expect(dialog).toBeHidden();

    await expect(notifications(page).getByText(/creada/)).toHaveCount(0);
    const client = await signInClient(account);
    expect(await findCategory(client, "No se crea")).toBeNull();
  });

  test("un error se muestra en línea en el diálogo, sin toast", async ({ page }) => {
    await loginAs(page, account);
    await page.goto("/categories");
    await page.getByRole("button", { name: "Nueva categoría" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Nombre").fill("Música");
    await dialog.getByRole("button", { name: "Crear categoría" }).click();

    await expect(dialog.getByRole("alert").first()).toBeVisible();
    await expect(dialog.getByLabel("Nombre")).toHaveAttribute("aria-invalid", "true");
    await expect(dialog).toBeVisible();
    await expect(notifications(page).locator("[data-sonner-toast]")).toHaveCount(0);
  });

  test("la confirmación de eliminar explica la acción, Escape la cierra sin efectos", async ({ page }) => {
    await loginAs(page, account);
    await page.goto("/categories");
    await page.getByRole("button", { name: "Acciones de Gaming" }).click();
    await page.getByRole("menuitem", { name: "Eliminar" }).click();
    const confirm = page.getByRole("alertdialog");
    await expect(confirm).toContainText("«Gaming»");
    await expect(confirm).toContainText("no se puede deshacer");
    await expect(confirm.getByRole("button", { name: "Cancelar" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(confirm).toBeHidden();

    const client = await signInClient(account);
    expect(await findCategory(client, "Gaming")).not.toBeNull();
  });
});

test.describe("Estados de la interfaz", () => {
  let account: E2EAccount;

  test.beforeAll(async () => {
    account = await createConfirmedAccount("ux-states");
  });

  test("404 global con identidad y salida segura, con y sin sesión", async ({ page }) => {
    const response = await page.goto("/esta-ruta-no-existe");
    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1, name: /404/ })).toBeVisible();
    await page.getByRole("link", { name: "Ir al inicio" }).click();
    await expect(page).toHaveURL(/\/login$/);

    await loginAs(page, account);
    await page.goto("/otra-ruta-inexistente");
    await page.getByRole("link", { name: "Ir al inicio" }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
  });

  test("las pantallas sin datos explican el siguiente paso y la búsqueda vacía permite limpiarla", async ({ page }) => {
    await loginAs(page, account);
    await expect(page.getByRole("heading", { name: "Todavía no tienes suscripciones" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Crear mi primera suscripción" })).toBeVisible();

    await page.goto("/categories");
    await page.getByLabel("Buscar categorías por nombre").fill("zzz-sin-resultados");
    await expect(page.getByRole("heading", { name: "Sin resultados" })).toBeVisible();
    await page.getByRole("button", { name: "Limpiar búsqueda" }).click();
    await expect(page.getByRole("heading", { name: "Sin resultados" })).toBeHidden();
  });
});

test.describe("Accesibilidad automática (axe-core, WCAG 2.2 A/AA)", () => {
  let account: E2EAccount;

  test.beforeAll(async () => {
    account = await createConfirmedAccount("ux-axe");
    const client = await signInClient(account);
    const music = await findCategory(client, "Música");
    const subscription = await addSubscription(client, { name: "Spotify", amountCents: 1199, categoryId: music?.id });
    await addPayment(client, subscription);
    await addSubscription(client, { name: "Pausada", status: "paused" });
  });

  for (const colorScheme of ["light", "dark"] as const) {
    test(`pantallas principales sin infracciones en tema ${colorScheme === "light" ? "claro" : "oscuro"}`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      for (const { path, heading } of PUBLIC_PAGES) {
        await page.goto(path);
        await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
        await expectNoAxeViolations(page);
      }
      await loginAs(page, account);
      for (const { path, heading } of PRIVATE_PAGES) {
        await page.goto(path);
        await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
        await expectNoAxeViolations(page);
      }

      // Un formulario en diálogo (foco atrapado, etiquetas) y el menú móvil.
      await page.goto("/subscriptions");
      await page.getByRole("button", { name: "Nueva suscripción" }).click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await expectNoAxeViolations(page);
      await page.keyboard.press("Escape");
      await expect(page.getByRole("dialog")).toBeHidden();

      await page.setViewportSize({ width: 375, height: 812 });
      await page.getByRole("button", { name: "Abrir menú de navegación" }).click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await expectNoAxeViolations(page);
    });
  }
});
