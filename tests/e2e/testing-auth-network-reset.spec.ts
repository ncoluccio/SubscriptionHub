import { expect, test } from "@playwright/test";

import {
  AUTH_NAVIGATION_TIMEOUT,
  RECOVERY_SUBJECT,
  createConfirmedAccount,
  e2ePassword,
  fillSecret,
  loginAs,
  openEmailLink,
  takeAuthEmailLink,
} from "./helpers/auth";

// Testing, issue #47: el cuarto formulario de acceso (restablecer contraseña) también
// muestra el mensaje genérico en línea si su Server Action no llega a responder, conserva
// lo escrito y el reintento cambia la contraseña y redirige al login (el `redirect()` de
// `updatePassword` no queda capturado por `callAction`).

const GENERIC_ERROR = "No se pudo completar la operación. Inténtalo nuevamente.";

test("restablecer contraseña: con la petición abortada muestra el error en línea y el reintento cambia la contraseña", async ({
  page,
}) => {
  const account = await createConfirmedAccount("reset-network");
  const newPassword = e2ePassword();

  await page.goto("/forgot-password");
  await page.getByLabel("Correo electrónico").filter({ visible: true }).fill(account.email);
  await page.getByRole("button", { name: "Enviar enlace de recuperación" }).click();
  await expect(page.getByRole("main").getByRole("status")).toContainText("Si existe una cuenta con ese correo");

  const link = await takeAuthEmailLink(account.email, RECOVERY_SUBJECT);
  await openEmailLink(page, link);
  await expect(page).toHaveURL(/\/reset-password$/);

  let failing = true;
  await page.route("**/reset-password", (route) => {
    const request = route.request();
    const isServerAction = request.method() === "POST" && request.headers()["next-action"] !== undefined;
    return isServerAction && failing ? route.abort("failed") : route.continue();
  });

  const password = page.getByLabel("Nueva contraseña", { exact: true }).filter({ visible: true });
  const confirm = page.getByLabel("Confirmar nueva contraseña").filter({ visible: true });
  await fillSecret(password, newPassword);
  await fillSecret(confirm, newPassword);
  const submit = page.getByRole("button", { name: "Guardar nueva contraseña" });
  await submit.click();

  const main = page.getByRole("main");
  await expect(main.getByRole("alert")).toHaveText(GENERIC_ERROR);
  await expect(main.getByRole("form", { name: "Cambiar contraseña" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Algo no ha ido bien" })).toHaveCount(0);
  await expect(page).toHaveURL(/\/reset-password$/);
  expect(await password.inputValue()).toBe(newPassword);
  expect(await confirm.inputValue()).toBe(newPassword);
  await expect(submit).toBeEnabled();

  failing = false;
  await submit.click();
  await expect(page).toHaveURL(/\/login\?notice=password-updated$/, { timeout: AUTH_NAVIGATION_TIMEOUT });
  await expect(main.getByRole("status")).toContainText("Tu contraseña se ha actualizado");

  await loginAs(page, { email: account.email, password: newPassword });
});
