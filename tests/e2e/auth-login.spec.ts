import { expect, test } from "@playwright/test";

import { createConfirmedAccount, e2eEmail, fillSecret, loginAs, submitLogin, type E2EAccount } from "./helpers/auth";

test.describe("Login", () => {
  let account: E2EAccount;

  test.beforeAll(async () => {
    account = await createConfirmedAccount("login");
  });

  test("muestra la pantalla de inicio de sesión en español con enlaces a registro y recuperación", async ({ page }) => {
    await page.goto("/login");

    await expect(page).toHaveTitle("Iniciar sesión · SubscriptionHub");
    await expect(page.locator("html")).toHaveAttribute("lang", "es");
    await expect(page.getByRole("heading", { level: 1, name: "Iniciar sesión" })).toBeVisible();
    await expect(page.getByLabel("Correo electrónico").filter({ visible: true })).toBeVisible();
    await expect(page.getByLabel("Contraseña", { exact: true }).filter({ visible: true })).toHaveAttribute(
      "type",
      "password",
    );
    await expect(page.getByRole("link", { name: "Regístrate" })).toHaveAttribute("href", "/register");
    await expect(page.getByRole("link", { name: "¿Has olvidado tu contraseña?" })).toHaveAttribute(
      "href",
      "/forgot-password",
    );
  });

  test("valida los campos obligatorios antes de enviar y marca los inválidos", async ({ page }) => {
    await page.goto("/login");
    await page.getByRole("button", { name: "Iniciar sesión" }).click();

    const email = page.getByLabel("Correo electrónico").filter({ visible: true });
    const password = page.getByLabel("Contraseña", { exact: true }).filter({ visible: true });
    await expect(page.getByText("Introduce tu correo electrónico.").filter({ visible: true })).toBeVisible();
    await expect(page.getByText("Introduce tu contraseña.").filter({ visible: true })).toBeVisible();
    await expect(email).toHaveAttribute("aria-invalid", "true");
    await expect(password).toHaveAttribute("aria-invalid", "true");
    await expect(email).toHaveAccessibleDescription("Introduce tu correo electrónico.");
    await expect(email).toBeFocused();
    await expect(page).toHaveURL(/\/login$/);

    // Validación en línea: al corregir el campo desaparece su error.
    await email.fill("no-es-un-email");
    await expect(page.getByText("Introduce un correo electrónico válido.").filter({ visible: true })).toBeVisible();
    await email.fill(account.email);
    await expect(email).not.toHaveAttribute("aria-invalid", "true");
  });

  test("rechaza credenciales incorrectas con un mensaje genérico", async ({ page }) => {
    await page.goto("/login");
    await submitLogin(page, { email: account.email, password: `${account.password}-mal` });

    await expect(page.getByRole("main").getByRole("alert")).toHaveText("Email o contraseña incorrectos.");
    await expect(page).toHaveURL(/\/login$/);
    // El email escrito se conserva tras el error.
    await expect(page.getByLabel("Correo electrónico").filter({ visible: true })).toHaveValue(account.email);
  });

  test("un email no registrado recibe el mismo mensaje que una contraseña incorrecta", async ({ page }) => {
    await page.goto("/login");
    await submitLogin(page, { email: e2eEmail("nadie"), password: "contraseña-cualquiera" });

    await expect(page.getByRole("main").getByRole("alert")).toHaveText("Email o contraseña incorrectos.");
  });

  test("permite mostrar y ocultar la contraseña", async ({ page }) => {
    await page.goto("/login");
    const password = page.getByLabel("Contraseña", { exact: true }).filter({ visible: true });
    await password.fill("secreta-123");

    await page.getByRole("button", { name: "Mostrar contraseña" }).click();
    await expect(password).toHaveAttribute("type", "text");
    await expect(page.getByRole("button", { name: "Ocultar contraseña" })).toHaveAttribute("aria-pressed", "true");

    await page.getByRole("button", { name: "Ocultar contraseña" }).click();
    await expect(password).toHaveAttribute("type", "password");
  });

  test("con credenciales válidas lleva al dashboard e identifica al usuario", async ({ page }) => {
    await loginAs(page, account);

    await expect(page.getByText(account.email).filter({ visible: true }).first()).toBeVisible();
  });

  test("se puede iniciar sesión solo con el teclado", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Correo electrónico").filter({ visible: true }).focus();
    await page.keyboard.type(account.email);
    await page.keyboard.press("Tab");
    const password = page.getByLabel("Contraseña", { exact: true }).filter({ visible: true });
    await expect(password).toBeFocused();
    await fillSecret(password, account.password);
    await page.keyboard.press("Enter");

    await expect(page).toHaveURL(/\/dashboard$/);
  });

  test("desactiva el botón mientras se envía (sin envíos duplicados)", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Correo electrónico").filter({ visible: true }).fill(account.email);
    await fillSecret(page.getByLabel("Contraseña", { exact: true }).filter({ visible: true }), account.password);

    // Se retiene la respuesta de la Server Action para observar el estado de carga.
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    let posts = 0;
    await page.route("**/login", async (route) => {
      if (route.request().method() === "POST") {
        posts += 1;
        await held;
      }
      await route.continue();
    });

    const button = page.getByRole("button", { name: "Iniciar sesión" });
    await button.click();
    const pending = page.getByRole("button", { name: "Iniciando sesión…" });
    await expect(pending).toBeDisabled();
    await pending.click({ force: true });
    await page.getByLabel("Contraseña", { exact: true }).filter({ visible: true }).press("Enter");
    release();

    await expect(page).toHaveURL(/\/dashboard$/);
    expect(posts).toBe(1);
  });
});
