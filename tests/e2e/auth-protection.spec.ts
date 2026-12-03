import { expect, test } from "@playwright/test";

import { AUTH_NAVIGATION_TIMEOUT, createConfirmedAccount, loginAs, submitLogin, type E2EAccount } from "./helpers/auth";

const PRIVATE_PAGES = [
  { path: "/dashboard", heading: "Dashboard" },
  { path: "/subscriptions", heading: "Suscripciones" },
  { path: "/categories", heading: "Categorías" },
  { path: "/payments", heading: "Historial de pagos" },
] as const;

test.describe("Protección de rutas", () => {
  let account: E2EAccount;

  test.beforeAll(async () => {
    account = await createConfirmedAccount("protect");
  });

  test("un usuario anónimo no accede a /dashboard: se le lleva a /login", async ({ page }) => {
    const response = await page.goto("/dashboard");

    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole("heading", { level: 1, name: "Iniciar sesión" })).toBeVisible();
    expect(response?.request().redirectedFrom()?.url()).toMatch(/\/dashboard$/);
  });

  test("la raíz redirige a /login sin sesión y a /dashboard con sesión", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveURL(/\/login$/);

    await loginAs(page, account);
    await page.goto("/");
    await expect(page).toHaveURL(/\/dashboard$/);
  });

  test("conserva el destino interno: tras el login vuelve a la página solicitada", async ({ page }) => {
    await page.goto("/categories");
    await expect(page).toHaveURL(/\/login\?next=%2Fcategories$/);

    await submitLogin(page, account);
    await expect(page).toHaveURL(/\/categories$/, { timeout: AUTH_NAVIGATION_TIMEOUT });
    await expect(page.getByRole("heading", { level: 1, name: "Categorías" })).toBeVisible();
  });

  test("un usuario autenticado accede a todas las páginas privadas y a la navegación", async ({ page }) => {
    await loginAs(page, account);

    for (const { path, heading } of PRIVATE_PAGES) {
      await page.goto(path);
      await expect(page).toHaveURL(new RegExp(`${path}$`));
      await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
    }

    const nav = page.getByRole("navigation", { name: "Navegación principal" });
    await nav.getByRole("link", { name: "Suscripciones" }).click();
    await expect(page).toHaveURL(/\/subscriptions$/);
    await expect(nav.getByRole("link", { name: "Suscripciones" })).toHaveAttribute("aria-current", "page");
    // Desde la etapa 5, /subscriptions ya no es una página provisional.
    await expect(page.getByRole("heading", { name: "Totales generales" })).toBeVisible();
  });

  test("un usuario autenticado que visita /login o /register va al dashboard", async ({ page }) => {
    await loginAs(page, account);

    await page.goto("/login");
    await expect(page).toHaveURL(/\/dashboard$/);
    await page.goto("/register");
    await expect(page).toHaveURL(/\/dashboard$/);
  });

  for (const next of [
    "//evil.example",
    "/\\evil.example",
    "https://evil.example",
    "javascript:alert(1)",
    "/%2F%2Fevil.example",
    "/dashboard/../login",
  ]) {
    test(`rechaza el destino externo o malicioso next=${next} y lleva al dashboard`, async ({ page }) => {
      await page.goto(`/login?next=${encodeURIComponent(next)}`);
      await submitLogin(page, account);

      await expect(page).toHaveURL(/^http:\/\/(localhost|127\.0\.0\.1):\d+\/dashboard$/, {
        timeout: AUTH_NAVIGATION_TIMEOUT,
      });
    });
  }

  test("las páginas privadas se sirven con cabeceras que impiden almacenarlas en caché", async ({ page }) => {
    await loginAs(page, account);

    const response = await page.goto("/dashboard");
    const cacheControl = response?.headers()["cache-control"] ?? "";
    expect(cacheControl).toContain("private");
    expect(cacheControl).toContain("no-store");
  });
});
