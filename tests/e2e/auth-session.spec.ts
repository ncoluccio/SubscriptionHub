import { expect, test } from "@playwright/test";

import { createConfirmedAccount, loginAs, type E2EAccount } from "./helpers/auth";

function isSupabaseSessionCookie(name: string): boolean {
  return /^sb-.+-auth-token(\.\d+)?$/.test(name);
}

test.describe("Sesión", () => {
  let account: E2EAccount;

  test.beforeAll(async () => {
    account = await createConfirmedAccount("session");
  });

  test("la sesión persiste al recargar y se guarda solo en cookies (no en localStorage)", async ({ page }) => {
    await loginAs(page, account);

    await page.reload();
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByRole("heading", { level: 1, name: "Dashboard" })).toBeVisible();

    const cookies = await page.context().cookies();
    expect(cookies.some((cookie) => isSupabaseSessionCookie(cookie.name))).toBe(true);
    const storage = await page.evaluate(() => JSON.stringify({ ...window.localStorage }));
    expect(storage).not.toContain(account.password);
    expect(storage).not.toMatch(/access_token|refresh_token/);
  });

  test("cerrar sesión lleva a /login, borra la cookie y no permite volver al dashboard", async ({ page }) => {
    await loginAs(page, account);
    await page.goto("/subscriptions");
    await expect(page.getByRole("heading", { level: 1, name: "Suscripciones" })).toBeVisible();

    await page.getByRole("button", { name: "Cerrar sesión" }).click();
    await expect(page).toHaveURL(/\/login\?notice=signed-out$/);
    await expect(page.getByRole("main").getByRole("status")).toHaveText("Has cerrado la sesión.");

    const cookies = await page.context().cookies();
    expect(cookies.some((cookie) => isSupabaseSessionCookie(cookie.name))).toBe(false);

    // "Atrás" no muestra contenido privado.
    await page.goBack();
    await expect(page).toHaveURL(/\/login/);
    await expect(page.getByRole("heading", { level: 1, name: "Suscripciones" })).toHaveCount(0);
    await expect(page.getByText(account.email)).toHaveCount(0);

    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login$/);
  });

  test("el menú de usuario muestra la identidad y permite cerrar sesión", async ({ page }) => {
    await loginAs(page, account);

    await page.getByRole("button", { name: "Menú de usuario" }).click();
    const menu = page.getByRole("menu");
    await expect(menu).toContainText(account.email);
    await menu.getByRole("menuitem", { name: "Cerrar sesión" }).click();

    await expect(page).toHaveURL(/\/login\?notice=signed-out$/);
    await page.goto("/payments");
    await expect(page).toHaveURL(/\/login\?next=%2Fpayments$/);
  });

  test("si se borran las cookies de sesión, la siguiente navegación privada va a /login", async ({ page }) => {
    await loginAs(page, account);

    await page.context().clearCookies();
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login$/);
  });

  test("una cookie de sesión manipulada no autentica y redirige a /login", async ({ page }) => {
    await loginAs(page, account);

    const context = page.context();
    const cookies = await context.cookies();
    const session = cookies.filter((cookie) => isSupabaseSessionCookie(cookie.name));
    expect(session.length).toBeGreaterThan(0);
    await context.clearCookies();
    await context.addCookies(session.map((cookie) => ({ ...cookie, value: `${cookie.value.slice(0, 30)}manipulada` })));

    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole("heading", { level: 1, name: "Iniciar sesión" })).toBeVisible();
  });
});
