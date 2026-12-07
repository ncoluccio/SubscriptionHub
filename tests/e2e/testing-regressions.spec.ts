/**
 * Tests de regresión añadidos por Testing (etapa 3, iteración 1).
 */
import { expect, test } from "@playwright/test";

import { createConfirmedAccount, e2eEmail, e2ePassword, fillSecret } from "./helpers/auth";

const REGISTER_SUCCESS = "Te hemos enviado un correo de confirmación";

test.describe("Registro sin enumeración de cuentas", () => {
  // Regresión H1 etapa 3: con la confirmación de correo activada, Supabase Auth responde
  // `user_already_exists` (422) a un email ya registrado y confirmado; la pantalla no debe
  // distinguirlo de un registro nuevo (RF-01.1: "no revela si el email ya estaba registrado").
  test("registrar un email ya confirmado responde igual que un registro nuevo", async ({ page }) => {
    const existing = await createConfirmedAccount("reg-existing");
    const password = e2ePassword();

    await page.goto("/register");
    await page.getByLabel("Correo electrónico").filter({ visible: true }).fill(existing.email);
    await fillSecret(page.getByLabel("Contraseña", { exact: true }).filter({ visible: true }), password);
    await fillSecret(page.getByLabel("Confirmar contraseña").filter({ visible: true }), password);
    await page.getByRole("button", { name: "Crear cuenta" }).click();

    await expect(page.getByRole("main").getByRole("status")).toContainText(REGISTER_SUCCESS);
    await expect(page.getByRole("main").getByRole("alert")).toHaveCount(0);
    await expect(page.getByText("Si ya tienes una cuenta").filter({ visible: true })).toHaveCount(0);
  });

  // Regresión H1 etapa 3 (iteración 2): repetir el registro de una cuenta pendiente de
  // confirmar, de inmediato (dentro de `max_frequency` Supabase responde 429
  // `over_email_send_rate_limit`) y después, debe verse igual que el primer registro:
  // mismo mensaje neutro, sin alerta, sin redirección.
  test("repetir el registro de una cuenta pendiente de confirmar responde igual (también con 429)", async ({
    page,
  }) => {
    const email = e2eEmail("reg-pending");
    const texts: string[] = [];

    for (let attempt = 0; attempt < 3; attempt += 1) {
      const password = e2ePassword();
      await page.goto("/register");
      await page.getByLabel("Correo electrónico").filter({ visible: true }).fill(email);
      await fillSecret(page.getByLabel("Contraseña", { exact: true }).filter({ visible: true }), password);
      await fillSecret(page.getByLabel("Confirmar contraseña").filter({ visible: true }), password);
      await page.getByRole("button", { name: "Crear cuenta" }).click();

      const status = page.getByRole("main").getByRole("status");
      await expect(status).toContainText(REGISTER_SUCCESS);
      await expect(page.getByRole("main").getByRole("alert")).toHaveCount(0);
      await expect(page).toHaveURL(/\/register$/);
      texts.push((await status.innerText()).trim());
    }

    expect(new Set(texts).size).toBe(1);
  });
});
