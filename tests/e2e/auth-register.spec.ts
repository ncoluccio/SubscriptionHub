import { expect, test } from "@playwright/test";

import {
  CONFIRMATION_SUBJECT,
  e2eEmail,
  e2ePassword,
  fillSecret,
  openEmailLink,
  submitLogin,
  takeAuthEmailLink,
} from "./helpers/auth";

test.describe("Registro", () => {
  test("muestra el formulario de registro en español", async ({ page }) => {
    await page.goto("/register");

    await expect(page).toHaveTitle("Crear cuenta · SubscriptionHub");
    await expect(page.getByRole("heading", { level: 1, name: "Crear cuenta" })).toBeVisible();
    await expect(page.getByLabel("Correo electrónico").filter({ visible: true })).toBeVisible();
    await expect(page.getByLabel("Contraseña", { exact: true }).filter({ visible: true })).toHaveAccessibleDescription(
      "Al menos 8 caracteres.",
    );
    await expect(page.getByLabel("Confirmar contraseña").filter({ visible: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "Inicia sesión" })).toHaveAttribute("href", "/login");
  });

  test("valida email, longitud mínima y obligatorios", async ({ page }) => {
    await page.goto("/register");
    await page.getByLabel("Correo electrónico").filter({ visible: true }).fill("ana@");
    await page.getByLabel("Contraseña", { exact: true }).filter({ visible: true }).fill("corta");
    await page.getByRole("button", { name: "Crear cuenta" }).click();

    await expect(page.getByText("Introduce un correo electrónico válido.").filter({ visible: true })).toBeVisible();
    await expect(
      page.getByText("La contraseña debe tener al menos 8 caracteres.").filter({ visible: true }),
    ).toBeVisible();
    await expect(page.getByText("Repite la contraseña.").filter({ visible: true })).toBeVisible();
  });

  test("rechaza contraseñas que no coinciden", async ({ page }) => {
    await page.goto("/register");
    await page.getByLabel("Correo electrónico").filter({ visible: true }).fill(e2eEmail("reg-mismatch"));
    await page.getByLabel("Contraseña", { exact: true }).filter({ visible: true }).fill("contraseña-uno");
    await page.getByLabel("Confirmar contraseña").filter({ visible: true }).fill("contraseña-dos");
    await page.getByRole("button", { name: "Crear cuenta" }).click();

    await expect(page.getByText("Las contraseñas no coinciden.").filter({ visible: true })).toBeVisible();
    await expect(page.getByLabel("Confirmar contraseña").filter({ visible: true })).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    await expect(page.getByRole("main").getByRole("status")).toHaveCount(0);
  });

  test("un registro válido pide confirmar el correo, el enlace de Mailpit activa la cuenta y abre la sesión", async ({
    page,
  }) => {
    const email = e2eEmail("reg-ok");
    const password = e2ePassword();

    await page.goto("/register");
    // El email se normaliza (espacios y mayúsculas).
    await page.getByLabel("Correo electrónico").filter({ visible: true }).fill(`  ${email.toUpperCase()} `);
    await fillSecret(page.getByLabel("Contraseña", { exact: true }).filter({ visible: true }), password);
    await fillSecret(page.getByLabel("Confirmar contraseña").filter({ visible: true }), password);
    await page.getByRole("button", { name: "Crear cuenta" }).click();

    await expect(page.getByRole("main").getByRole("status")).toContainText(
      "Te hemos enviado un correo de confirmación",
    );

    // Antes de confirmar no se puede iniciar sesión.
    await page.goto("/login");
    await submitLogin(page, { email, password });
    await expect(page.getByRole("main").getByRole("alert")).toContainText("Debes confirmar tu correo electrónico");

    // Se abre el enlace real del correo de confirmación (Mailpit).
    const link = await takeAuthEmailLink(email, CONFIRMATION_SUBJECT);
    await openEmailLink(page, link);
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByText(email).filter({ visible: true }).first()).toBeVisible();

    // El enlace ya usado no vuelve a servir (sin sesión, termina en /login con aviso).
    await page.context().clearCookies();
    await openEmailLink(page, link);
    await expect(page).toHaveURL(/\/login\?notice=link-invalid$/);
    await expect(page.getByRole("main").getByRole("alert")).toContainText("El enlace no es válido");
  });
});
