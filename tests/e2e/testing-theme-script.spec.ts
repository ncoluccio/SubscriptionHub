/**
 * E2E añadidos por Testing (issue #23, iteración 1), contra el build de producción.
 *
 * `ThemeProvider` declara el `<script>` de next-themes como `type="text/plain"` SOLO en el
 * cliente. Se comprueba que no rompe lo que ya funcionaba:
 * - el HTML del servidor lleva el script ejecutable (sin `type="text/plain"`);
 * - ese script aplica el tema antes de que cargue el JavaScript de la app (sin parpadeo):
 *   con los bundles de `/_next/static` bloqueados, la clase del tema ya está en `<html>`;
 * - con la app hidratada no hay avisos de hidratación ni errores en la consola, y el tema
 *   guardado se conserva.
 */
import { expect, test, type Page } from "@playwright/test";

function watchConsole(page: Page): string[] {
  const issues: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error" || message.type() === "warning") {
      issues.push(`console.${message.type()}: ${message.text().split("\n")[0]}`);
    }
  });
  page.on("pageerror", (error) => issues.push(`pageerror: ${error.message.split("\n")[0]}`));
  return issues;
}

test.describe("Testing issue #23: script del tema en producción", () => {
  test("el HTML del servidor lleva el script del tema ejecutable", async ({ request }) => {
    const response = await request.get("/login");
    expect(response.status()).toBe(200);
    const html = await response.text();

    const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)];
    const themeScripts = scripts.filter(([, , body]) => body?.includes('"theme"') && body.includes("localStorage"));
    expect(themeScripts).toHaveLength(1);
    expect(themeScripts[0]?.[1] ?? "").not.toMatch(/type=/);
    expect(html).not.toContain('type="text/plain"');
  });

  for (const { stored, colorScheme, expected } of [
    { stored: "dark", colorScheme: "light", expected: "dark" },
    { stored: "light", colorScheme: "dark", expected: "light" },
    { stored: null, colorScheme: "dark", expected: "dark" },
  ] as const) {
    test(`sin el JavaScript de la app, el script del servidor aplica el tema (guardado: ${stored ?? "ninguno"}, sistema: ${colorScheme})`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme });
      if (stored) {
        await page.addInitScript((theme) => window.localStorage.setItem("theme", theme), stored);
      }
      await page.route("**/_next/static/**/*.js", (route) => route.abort());

      await page.goto("/login");

      await expect(page.locator("html")).toHaveClass(new RegExp(`(^|\\s)${expected}(\\s|$)`));
      await expect(page.locator("html")).toHaveCSS("color-scheme", expected);
    });
  }

  test("hidratada: tema guardado conservado, sin avisos de hidratación ni errores de consola", async ({ page }) => {
    const issues = watchConsole(page);
    await page.emulateMedia({ colorScheme: "light" });
    await page.addInitScript(() => window.localStorage.setItem("theme", "dark"));

    await page.goto("/login");
    await expect(page.getByRole("button", { name: "Iniciar sesión" })).toBeVisible();
    await page.waitForLoadState("networkidle");

    await expect(page.locator("html")).toHaveClass(/(^|\s)dark(\s|$)/);
    expect(issues).toEqual([]);
  });
});
