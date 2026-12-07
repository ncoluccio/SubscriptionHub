import { expect, test } from "@playwright/test";

import {
  RECOVERY_SUBJECT,
  createConfirmedAccount,
  e2eEmail,
  e2ePassword,
  fillSecret,
  loginAs,
  openEmailLink,
  submitLogin,
  takeAuthEmailLink,
} from "./helpers/auth";

const SUCCESS = "Si existe una cuenta con ese correo, recibirás un enlace";

test.describe("Recuperación de contraseña", () => {
  test("la solicitud valida el email y muestra un mensaje neutro", async ({ page }) => {
    await page.goto("/login");
    await page.getByRole("link", { name: "¿Has olvidado tu contraseña?" }).click();
    await expect(page).toHaveURL(/\/forgot-password$/);
    await expect(page.getByRole("heading", { level: 1, name: "Recuperar contraseña" })).toBeVisible();

    await page.getByRole("button", { name: "Enviar enlace de recuperación" }).click();
    await expect(page.getByText("Introduce tu correo electrónico.").filter({ visible: true })).toBeVisible();

    // Un email no registrado recibe la misma respuesta (sin enumeración de cuentas).
    await page.getByLabel("Correo electrónico").filter({ visible: true }).fill(e2eEmail("forgot-nadie"));
    await page.getByRole("button", { name: "Enviar enlace de recuperación" }).click();
    await expect(page.getByRole("main").getByRole("status")).toContainText(SUCCESS);
  });

  test("un enlace de recuperación inválido se gestiona con un mensaje y sin sesión", async ({ page }) => {
    await page.goto("/auth/confirm?token_hash=enlace-inventado&type=recovery");

    await expect(page).toHaveURL(/\/forgot-password\?notice=link-invalid$/);
    await expect(page.getByRole("main").getByRole("alert")).toContainText(
      "El enlace no es válido, ya se ha utilizado o ha caducado",
    );

    await page.goto("/reset-password");
    await expect(page.getByRole("main").getByRole("alert")).toContainText("El enlace no es válido");
    await expect(page.getByLabel("Nueva contraseña", { exact: true }).filter({ visible: true })).toHaveCount(0);
  });

  test("cambia la contraseña con el enlace real del correo y solo sirve una vez", async ({ page }) => {
    const account = await createConfirmedAccount("recover");
    const newPassword = e2ePassword();

    await page.goto("/forgot-password");
    await page.getByLabel("Correo electrónico").filter({ visible: true }).fill(account.email);
    await page.getByRole("button", { name: "Enviar enlace de recuperación" }).click();
    await expect(page.getByRole("main").getByRole("status")).toContainText(SUCCESS);

    const link = await takeAuthEmailLink(account.email, RECOVERY_SUBJECT);
    await openEmailLink(page, link);
    await expect(page).toHaveURL(/\/reset-password$/);
    await expect(page.getByRole("heading", { level: 1, name: "Elige una nueva contraseña" })).toBeVisible();

    // Validación: confirmación distinta.
    await fillSecret(page.getByLabel("Nueva contraseña", { exact: true }).filter({ visible: true }), newPassword);
    await fillSecret(page.getByLabel("Confirmar nueva contraseña").filter({ visible: true }), `${newPassword}x`);
    await page.getByRole("button", { name: "Guardar nueva contraseña" }).click();
    await expect(page.getByText("Las contraseñas no coinciden.").filter({ visible: true })).toBeVisible();

    await fillSecret(page.getByLabel("Confirmar nueva contraseña").filter({ visible: true }), newPassword);
    await page.getByRole("button", { name: "Guardar nueva contraseña" }).click();
    await expect(page).toHaveURL(/\/login\?notice=password-updated$/);
    await expect(page.getByRole("main").getByRole("status")).toContainText("Tu contraseña se ha actualizado");

    // La contraseña antigua ya no sirve; la nueva sí.
    await submitLogin(page, account);
    await expect(page.getByRole("main").getByRole("alert")).toHaveText("Email o contraseña incorrectos.");
    await loginAs(page, { email: account.email, password: newPassword });

    // El enlace ya usado no vuelve a abrir el cambio de contraseña.
    await page.context().clearCookies();
    await openEmailLink(page, link);
    await expect(page).toHaveURL(/\/forgot-password\?notice=link-invalid$/);
  });
});
