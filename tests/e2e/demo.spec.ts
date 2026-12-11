/**
 * Modo demo (etapa 12, ADR-15): «Probar demo» abre una sesión anónima con datos de ejemplo y
 * lleva al dashboard con el aviso de modo demo. Cada test que pulsa el botón crea su propio
 * usuario anónimo (aislado por RLS); la limpieza del globalSetup/globalTeardown los borra
 * (solo en el Supabase local).
 */
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { formatEUR } from "@/lib/domain/money";

import { AUTH_NAVIGATION_TIMEOUT, hasHorizontalOverflow } from "./helpers/auth";
import { dashboardRegion } from "./helpers/dashboard";

const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const DEMO_NOTICE_TEXT = "Estás en modo demo: los datos son de ejemplo y se eliminarán en 24 h.";

/** Pulsa «Probar demo» en la página indicada y espera al dashboard. */
async function startDemo(page: Page, from: "/login" | "/register" = "/login"): Promise<void> {
  await page.goto(from);
  await page.getByRole("button", { name: "Probar demo" }).click();
  await expect(page).toHaveURL(/\/dashboard$/, { timeout: AUTH_NAVIGATION_TIMEOUT });
  await expect(page.getByRole("heading", { level: 1, name: "Dashboard" })).toBeVisible();
}

function demoNotice(page: Page) {
  return page.getByRole("region", { name: "Modo demo" });
}

async function expectNoAxeViolations(page: Page): Promise<void> {
  const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  const summary = results.violations.map(
    (violation) => `${violation.id}: ${violation.nodes.map((node) => node.target.join(" ")).join(", ")}`,
  );
  expect(summary).toEqual([]);
}

test.describe("Modo demo", () => {
  test("«Probar demo» en el login lleva al dashboard con datos de ejemplo y el aviso de modo demo", async ({
    page,
  }) => {
    await page.goto("/login");
    await expect(page.getByText("Sin registro: una cuenta temporal con datos de ejemplo")).toBeVisible();
    await startDemo(page);

    // Aviso visible y accesible (región con nombre) con la acción para crear una cuenta.
    await expect(demoNotice(page)).toBeVisible();
    await expect(demoNotice(page)).toContainText(DEMO_NOTICE_TEXT);
    await expect(demoNotice(page).getByRole("button", { name: "Crear una cuenta" })).toBeVisible();

    // Indicadores con los datos de ejemplo: 7 activas de 9, gasto mensual y anual estimados.
    const main = page.getByRole("main");
    await expect(
      main.getByRole("listitem", { name: `Gasto mensual estimado: ${formatEUR(8_421)}`, exact: true }),
    ).toBeVisible();
    await expect(
      main.getByRole("listitem", { name: `Gasto anual estimado: ${formatEUR(101_052)}`, exact: true }),
    ).toBeVisible();

    // Próximas renovaciones, gráficos y últimos pagos con contenido.
    await expect(main.getByRole("list", { name: "Próximas renovaciones" }).getByRole("listitem").first()).toBeVisible();
    await expect(dashboardRegion(page, "Gasto mensual por categoría")).toBeVisible();
    await expect(main.getByRole("list", { name: "Últimos pagos" }).getByRole("listitem").first()).toBeVisible();

    // Identidad: «Usuario demo» en lugar de un email.
    await expect(page.getByRole("banner").getByText("Usuario demo", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Menú de usuario" }).click();
    await expect(page.getByRole("menu")).toContainText("Sesión de demostración");
    await expect(page.getByRole("menu")).toContainText("Usuario demo");
    await page.keyboard.press("Escape");

    // El aviso y los datos siguen en las demás páginas y tras recargar.
    await page.goto("/subscriptions");
    await expect(page.getByRole("heading", { level: 1, name: "Suscripciones" })).toBeVisible();
    await expect(demoNotice(page)).toBeVisible();
    await expect(page.getByRole("main").getByText("Netflix").filter({ visible: true }).first()).toBeVisible();
    await page.reload();
    await expect(demoNotice(page)).toBeVisible();
  });

  test("«Probar demo» también está en el registro", async ({ page }) => {
    await startDemo(page, "/register");
    await expect(demoNotice(page)).toBeVisible();
  });

  test("con una sesión demo, /login lleva al dashboard sin crear otra sesión", async ({ page }) => {
    await startDemo(page);
    await page.goto("/login");
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(demoNotice(page)).toBeVisible();
  });

  test("«Crear una cuenta» cierra la sesión demo y lleva al registro", async ({ page }) => {
    await startDemo(page);
    await demoNotice(page).getByRole("button", { name: "Crear una cuenta" }).click();
    await expect(page).toHaveURL(/\/register$/);
    await expect(page.getByRole("heading", { level: 1, name: "Crear cuenta" })).toBeVisible();

    // La sesión demo ya no existe.
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login$/);
  });

  test("cerrar sesión en la demo vuelve al login", async ({ page }) => {
    await startDemo(page);
    await page.getByRole("complementary").getByRole("button", { name: "Cerrar sesión" }).click();
    await expect(page).toHaveURL(/\/login\?notice=signed-out$/);
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login$/);
  });

  test("si la petición falla, muestra un error en línea y se queda en el login", async ({ page }) => {
    await page.goto("/login");
    await page.route("**/login", (route) =>
      route.request().method() === "POST" ? route.abort("failed") : route.continue(),
    );
    await page.getByRole("button", { name: "Probar demo" }).click();

    await expect(page.getByRole("main").getByRole("alert")).toHaveText(
      "No se pudo completar la operación. Inténtalo nuevamente.",
    );
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole("button", { name: "Probar demo" })).toBeEnabled();
  });

  for (const colorScheme of ["light", "dark"] as const) {
    test(`login y dashboard de la demo sin infracciones de accesibilidad en tema ${
      colorScheme === "light" ? "claro" : "oscuro"
    }`, async ({ page }) => {
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      await page.goto("/login");
      await expect(page.getByRole("button", { name: "Probar demo" })).toBeVisible();
      await expectNoAxeViolations(page);

      await startDemo(page);
      const dark = await page.evaluate(() => document.documentElement.classList.contains("dark"));
      expect(dark).toBe(colorScheme === "dark");
      await expect(demoNotice(page)).toBeVisible();
      await expectNoAxeViolations(page);
    });
  }

  test("en móvil (375 px) el aviso y el acceso a la demo caben sin desplazamiento horizontal", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/login");
    await expect(page.getByRole("button", { name: "Probar demo" })).toBeVisible();
    expect(await hasHorizontalOverflow(page)).toBe(false);

    await startDemo(page);
    await expect(demoNotice(page)).toBeVisible();
    await expect(demoNotice(page).getByRole("button", { name: "Crear una cuenta" })).toBeVisible();
    expect(await hasHorizontalOverflow(page)).toBe(false);
  });
});
