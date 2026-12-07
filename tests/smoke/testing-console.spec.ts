/**
 * Testing, etapa 10 (tarea 10.2, iteración 1): consola del navegador en las pantallas públicas
 * de producción sin violaciones de CSP ni errores (comprobación que PRODUCTION_CHECKLIST §5 y
 * SECURITY_REVIEW §11 dejaban como manual).
 *
 * NO destructiva, como el resto de la smoke: solo navega por `/login`, `/register` y
 * `/forgot-password` y abre el selector de tema (estado local del navegador). No envía ningún
 * formulario ni inicia sesión. Las pantallas privadas (dashboard con gráficos, etc.) necesitan
 * la cuenta demo y siguen siendo una comprobación manual.
 */
import { expect, test, type ConsoleMessage } from "@playwright/test";

const PUBLIC_ROUTES = ["/login", "/register", "/forgot-password"] as const;

test("las pantallas públicas no registran violaciones de CSP ni errores de consola", async ({ page }) => {
  const violations: string[] = [];
  const consoleErrors: string[] = [];
  await page.exposeFunction("__reportCspViolation", (text: string) => violations.push(text));
  await page.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", (event) => {
      (window as unknown as { __reportCspViolation: (text: string) => void }).__reportCspViolation(
        `${event.violatedDirective} ${event.blockedURI}`,
      );
    });
  });
  page.on("console", (message: ConsoleMessage) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  page.on("pageerror", (error) => consoleErrors.push(error.message));

  for (const route of PUBLIC_ROUTES) {
    const response = await page.goto(route);
    expect(response?.status(), route).toBe(200);
    await page.waitForLoadState("networkidle");
  }

  // Interacción solo en el cliente: abrir el selector de tema, elegir «Oscuro» y volver a «Sistema».
  await page.getByRole("button", { name: "Cambiar tema" }).click();
  await page.getByRole("menuitemradio", { name: "Oscuro" }).click();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.getByRole("button", { name: "Cambiar tema" }).click();
  await page.getByRole("menuitemradio", { name: "Sistema" }).click();
  await page.waitForLoadState("networkidle");

  expect(violations).toEqual([]);
  expect(consoleErrors).toEqual([]);
});
