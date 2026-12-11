/**
 * Testing etapa 12, iteración 3 (CI del PR #46, run 48626097319): regresión del contraste
 * intermitente de «Probar demo».
 *
 * Causa: el botón se renderizaba desactivado en el servidor (`disabled:opacity-50`) y se
 * activaba al hidratar. Si axe analizaba la página justo en ese cambio, medía el botón ya
 * activo con la opacidad todavía al 50 % (contraste 3,29-3,78 en `.border-border`), y los
 * tests de axe fallaban de forma intermitente.
 *
 * Comprobación determinista (sin depender de la velocidad de la máquina): sin JavaScript se ve
 * exactamente el HTML del servidor, y el botón debe llegar ya activo, de modo que no cambia de
 * estado visual al hidratar. Sin JavaScript, un clic no hace nada (es `type="button"`): no
 * envía nada, no navega y no crea ninguna sesión.
 */
import { expect, test, type Page } from "@playwright/test";

const ACCESS_FORMS = [{ path: "/register", form: "Crear cuenta" }] as const;

function submitButton(page: Page, form: string) {
  return page.getByRole("form", { name: form }).locator('button[type="submit"]');
}

/**
 * Testing etapa 12, iteración 4 (H1 de la iteración 3): el `SubmitButton` de los formularios
 * de acceso sigue DESACTIVADO hasta hidratar (no hay envío nativo sin validar, tampoco con
 * Intro), pero con su aspecto normal (opacidad 1), así que no cambia de estado visual al
 * hidratar. Solo un envío en curso lo atenúa.
 *
 * Sin JS solo se comprueba `/register`: los formularios de `/login` y `/forgot-password` leen
 * `useSearchParams` dentro de un `Suspense`, así que el servidor envía su esqueleto y el
 * formulario solo existe en el cliente; sin JS no hay nada que enviar.
 */
test.describe("Testing etapa 12: botón de envío antes de hidratar (sin JS)", () => {
  test.use({ javaScriptEnabled: false });

  for (const { path, form } of ACCESS_FORMS) {
    test(`en ${path}, desactivado con opacidad 1, y ni un clic ni Intro envían el formulario`, async ({ page }) => {
      await page.goto(path);
      const button = submitButton(page, form);
      await expect(button).toBeVisible();
      await expect(button).toBeDisabled();
      await expect(button).toHaveCSS("opacity", "1");

      const email = page.getByLabel("Correo electrónico", { exact: true });
      await email.fill("shub-it-sin-js+envio@example.test");
      // Envío implícito: con el botón por defecto desactivado, el navegador no envía.
      const navigated = page.waitForEvent("framenavigated", { timeout: 1_500 }).then(
        () => true,
        () => false,
      );
      await email.press("Enter");
      expect(await navigated).toBe(false);
      await expect(page).toHaveURL(new RegExp(`${path}$`));
      await expect(email).toHaveValue("shub-it-sin-js+envio@example.test");
    });
  }
});

test.describe("Testing etapa 12: botón de envío con un envío en curso", () => {
  test("en /login, mientras se envía, el botón está desactivado y atenuado (opacidad 0,5)", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/login");
    const button = submitButton(page, "Iniciar sesión");
    await expect(button).toBeEnabled();
    await expect(button).toHaveCSS("opacity", "1");

    // Retiene la petición de la Server Action para observar el estado «enviando».
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route("**/login", async (route) => {
      if (route.request().method() !== "POST") return route.continue();
      await held;
      return route.continue();
    });

    await page.getByLabel("Correo electrónico", { exact: true }).fill("shub-it-pendiente+envio@example.test");
    await page.getByLabel("Contraseña", { exact: true }).fill("Contrasena-de-prueba-1");
    await button.click();

    await expect(button).toBeDisabled();
    await expect(button).toContainText("Iniciando sesión…");
    await expect(button).toHaveCSS("opacity", "0.5");
    release();
    await expect(button).toBeEnabled();
  });
});

test.describe("Testing etapa 12: «Probar demo» llega activo desde el servidor", () => {
  test.use({ javaScriptEnabled: false });

  for (const path of ["/login", "/register"] as const) {
    test(`en ${path}, el HTML del servidor trae el botón activo y sin JS un clic no hace nada`, async ({
      page,
      context,
    }) => {
      await page.goto(path);
      const button = page.getByRole("button", { name: "Probar demo" });
      await expect(button).toBeVisible();
      await expect(button).toBeEnabled();
      await expect(button).toHaveAttribute("type", "button");

      await button.click();
      await expect(page).toHaveURL(new RegExp(`${path}$`));
      const cookies = await context.cookies();
      expect(cookies.filter((cookie) => cookie.name.includes("auth-token"))).toEqual([]);
    });
  }
});
