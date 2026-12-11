import { expect, test, type Page } from "@playwright/test";

import {
  AUTH_NAVIGATION_TIMEOUT,
  createConfirmedAccount,
  e2eEmail,
  e2ePassword,
  fillSecret,
  submitLogin,
  type E2EAccount,
} from "./helpers/auth";

// Regresión issue #47: si la Server Action de un formulario de acceso no llega a responder,
// el formulario muestra el mensaje genérico en línea (sin el error boundary), conserva lo
// escrito y permite reintentar.

const GENERIC_ERROR = "No se pudo completar la operación. Inténtalo nuevamente.";

/**
 * Aborta las peticiones de Server Action (POST con cabecera `next-action`) a `path`
 * mientras `failing()` sea `true`; el resto de peticiones pasa sin cambios.
 */
async function abortServerActions(page: Page, path: string, failing: () => boolean): Promise<void> {
  await page.route(`**${path}`, (route) => {
    const request = route.request();
    const isServerAction = request.method() === "POST" && request.headers()["next-action"] !== undefined;
    return isServerAction && failing() ? route.abort("failed") : route.continue();
  });
}

async function expectInlineGenericError(page: Page, formName: string): Promise<void> {
  const main = page.getByRole("main");
  await expect(main.getByRole("alert")).toHaveText(GENERIC_ERROR);
  await expect(main.getByRole("form", { name: formName })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Algo no ha ido bien" })).toHaveCount(0);
}

test.describe("Formularios de acceso sin respuesta del servidor", () => {
  let account: E2EAccount;

  test.beforeAll(async () => {
    account = await createConfirmedAccount("auth-network");
  });

  test("login: con la petición abortada muestra el error en línea, conserva lo escrito y el reintento entra al dashboard", async ({
    page,
  }) => {
    let failing = true;
    await abortServerActions(page, "/login", () => failing);
    await page.goto("/login");

    await submitLogin(page, account);

    await expectInlineGenericError(page, "Iniciar sesión");
    await expect(page).toHaveURL(/\/login$/);
    const email = page.getByLabel("Correo electrónico").filter({ visible: true });
    const password = page.getByLabel("Contraseña", { exact: true }).filter({ visible: true });
    await expect(email).toHaveValue(account.email);
    expect(await password.inputValue()).toBe(account.password);
    const submit = page.getByRole("button", { name: "Iniciar sesión" });
    await expect(submit).toBeEnabled();

    // Reintento con red: el login correcto sigue redirigiendo al dashboard.
    failing = false;
    await submit.click();
    await expect(page).toHaveURL(/\/dashboard$/, { timeout: AUTH_NAVIGATION_TIMEOUT });
    await expect(page.getByRole("heading", { level: 1, name: "Dashboard" })).toBeVisible();
  });

  test("login: tras el fallo de red, unas credenciales incorrectas muestran su mensaje habitual", async ({ page }) => {
    let failing = true;
    await abortServerActions(page, "/login", () => failing);
    await page.goto("/login");

    await submitLogin(page, { email: account.email, password: `${account.password}-mal` });
    await expectInlineGenericError(page, "Iniciar sesión");

    failing = false;
    await page.getByRole("button", { name: "Iniciar sesión" }).click();
    await expect(page.getByRole("main").getByRole("alert")).toHaveText("Email o contraseña incorrectos.");
    await expect(page).toHaveURL(/\/login$/);
  });

  test("registro: con la petición abortada muestra el error en línea, conserva lo escrito y el reintento registra", async ({
    page,
  }) => {
    const email = e2eEmail("reg-network");
    const password = e2ePassword();
    let failing = true;
    await abortServerActions(page, "/register", () => failing);
    await page.goto("/register");

    const emailField = page.getByLabel("Correo electrónico").filter({ visible: true });
    const passwordField = page.getByLabel("Contraseña", { exact: true }).filter({ visible: true });
    const confirmField = page.getByLabel("Confirmar contraseña").filter({ visible: true });
    await emailField.fill(email);
    await fillSecret(passwordField, password);
    await fillSecret(confirmField, password);
    const submit = page.getByRole("button", { name: "Crear cuenta" });
    await submit.click();

    await expectInlineGenericError(page, "Crear cuenta");
    await expect(page).toHaveURL(/\/register$/);
    await expect(emailField).toHaveValue(email);
    expect(await passwordField.inputValue()).toBe(password);
    expect(await confirmField.inputValue()).toBe(password);
    await expect(submit).toBeEnabled();

    failing = false;
    await submit.click();
    await expect(page.getByRole("main").getByRole("status")).toContainText(
      "Te hemos enviado un correo de confirmación",
    );
    await expect(page.getByRole("main").getByRole("alert")).toHaveCount(0);
  });

  test("recuperar contraseña: con la petición abortada muestra el error en línea y el reintento envía la solicitud", async ({
    page,
  }) => {
    const email = e2eEmail("forgot-network");
    let failing = true;
    await abortServerActions(page, "/forgot-password", () => failing);
    await page.goto("/forgot-password");

    const emailField = page.getByLabel("Correo electrónico").filter({ visible: true });
    await emailField.fill(email);
    const submit = page.getByRole("button", { name: "Enviar enlace de recuperación" });
    await submit.click();

    await expectInlineGenericError(page, "Recuperar contraseña");
    await expect(emailField).toHaveValue(email);
    await expect(submit).toBeEnabled();

    failing = false;
    await submit.click();
    await expect(page.getByRole("main").getByRole("status")).toContainText("Si existe una cuenta con ese correo");
  });
});
