import { expect, test } from "@playwright/test";

import { createConfirmedAccount, hasHorizontalOverflow, loginAs, type E2EAccount } from "./helpers/auth";

test.describe("Responsive (375 px)", () => {
  test.use({ viewport: { width: 375, height: 812 } });

  let account: E2EAccount;

  test.beforeAll(async () => {
    account = await createConfirmedAccount("mobile");
  });

  for (const { path, heading, button } of [
    { path: "/login", heading: "Iniciar sesión", button: "Iniciar sesión" },
    { path: "/register", heading: "Crear cuenta", button: "Crear cuenta" },
  ]) {
    test(`${path} es usable sin desbordamiento horizontal`, async ({ page }) => {
      await page.goto(path);

      await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
      await expect(page.getByLabel("Correo electrónico").filter({ visible: true })).toBeInViewport();
      await expect(page.getByRole("button", { name: button })).toBeVisible();
      expect(await hasHorizontalOverflow(page)).toBe(false);
    });
  }

  test("el menú del dashboard es accesible en móvil", async ({ page }) => {
    await loginAs(page, account);
    expect(await hasHorizontalOverflow(page)).toBe(false);

    // La barra lateral de escritorio no se muestra; el menú se abre con su botón.
    await expect(page.getByRole("navigation", { name: "Navegación principal", exact: true })).toBeHidden();
    const trigger = page.getByRole("button", { name: "Abrir menú de navegación" });
    await trigger.click();

    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    const mobileNav = dialog.getByRole("navigation", { name: "Navegación principal (móvil)" });
    for (const name of ["Dashboard", "Suscripciones", "Categorías", "Historial de pagos"]) {
      await expect(mobileNav.getByRole("link", { name })).toBeVisible();
    }

    // Se cierra con Escape y el foco vuelve al botón.
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();

    await trigger.click();
    await page.getByRole("dialog").getByRole("link", { name: "Categorías" }).click();
    await expect(page).toHaveURL(/\/categories$/);
    await expect(page.getByRole("dialog")).toBeHidden();
    await expect(page.getByRole("heading", { level: 1, name: "Categorías" })).toBeVisible();

    await trigger.click();
    await page.getByRole("dialog").getByRole("button", { name: "Cerrar sesión" }).click();
    await expect(page).toHaveURL(/\/login\?notice=signed-out$/);
  });
});
