/**
 * Modo demo (etapa 12, ADR-15): regresiones de seguridad añadidas por Testing (iteración 1).
 *
 * - `POST /auth/signout` con `next`: el destino es una lista cerrada (solo `register`, y solo
 *   desde el cuerpo del formulario); cualquier otro valor, incluidas URL absolutas o
 *   relativas al protocolo, lleva al login. Nunca un open redirect.
 * - La comprobación de `Origin` se mantiene con `next=register`: una petición de otro origen
 *   recibe 403 y no cierra la sesión demo.
 * - Una sesión demo (anónima) no es una sesión de recuperación: `/reset-password` no muestra
 *   el formulario de nueva contraseña.
 *
 * Cada test crea su propio usuario anónimo; la limpieza del globalSetup/globalTeardown los
 * borra (solo en el Supabase local).
 */
import { expect, test, type Page } from "@playwright/test";

import { AUTH_NAVIGATION_TIMEOUT } from "./helpers/auth";

const SIGNED_OUT_LOCATION = "/login?notice=signed-out";

async function startDemo(page: Page): Promise<void> {
  await page.goto("/login");
  await page.getByRole("button", { name: "Probar demo" }).click();
  await expect(page).toHaveURL(/\/dashboard$/, { timeout: AUTH_NAVIGATION_TIMEOUT });
  await expect(page.getByRole("region", { name: "Modo demo" })).toBeVisible();
}

/** Ruta (path + query) de la cabecera Location de una redirección. */
function locationPath(location: string | undefined, base: string): string {
  const url = new URL(location ?? "", base);
  expect(url.origin).toBe(new URL(base).origin);
  return `${url.pathname}${url.search}`;
}

test.describe("Modo demo: seguridad del cierre de sesión y de la recuperación", () => {
  test("una petición de otro origen con next=register recibe 403 y no cierra la sesión demo", async ({ page }) => {
    await startDemo(page);

    const response = await page.request.post("/auth/signout", {
      form: { next: "register" },
      headers: { Origin: "https://evil.example" },
      maxRedirects: 0,
    });
    expect(response.status()).toBe(403);

    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByRole("region", { name: "Modo demo" })).toBeVisible();
  });

  for (const next of [
    "https://evil.example/register",
    "//evil.example",
    "/register",
    "REGISTER",
    " register",
    "/dashboard",
  ]) {
    test(`next=${JSON.stringify(next)} no se usa como destino: lleva al login`, async ({ page, baseURL }) => {
      const base = baseURL ?? "";
      await startDemo(page);

      const response = await page.request.post("/auth/signout", {
        form: { next },
        headers: { Origin: new URL(base).origin },
        maxRedirects: 0,
      });
      expect(response.status()).toBe(303);
      expect(locationPath(response.headers().location, base)).toBe(SIGNED_OUT_LOCATION);

      // La sesión se cerró igualmente.
      await page.goto("/dashboard");
      await expect(page).toHaveURL(/\/login(\?|$)/);
    });
  }

  test("next=register en la query (no en el formulario) se ignora", async ({ page, baseURL }) => {
    const base = baseURL ?? "";
    await startDemo(page);

    const response = await page.request.post("/auth/signout?next=register", {
      headers: { Origin: new URL(base).origin },
      maxRedirects: 0,
    });
    expect(response.status()).toBe(303);
    expect(locationPath(response.headers().location, base)).toBe(SIGNED_OUT_LOCATION);
  });

  test("con next=register del mismo origen lleva al registro y cierra la sesión", async ({ page, baseURL }) => {
    const base = baseURL ?? "";
    await startDemo(page);

    const response = await page.request.post("/auth/signout", {
      form: { next: "register" },
      headers: { Origin: new URL(base).origin },
      maxRedirects: 0,
    });
    expect(response.status()).toBe(303);
    expect(locationPath(response.headers().location, base)).toBe("/register");
    expect(response.headers()["cache-control"]).toContain("no-store");

    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login(\?|$)/);
  });

  test("una sesión demo no puede usar /reset-password (no es una sesión de recuperación)", async ({ page }) => {
    await startDemo(page);

    await page.goto("/reset-password");
    await expect(page.getByRole("main").getByRole("alert")).toHaveText(
      "El enlace no es válido, ya se ha utilizado o ha caducado. Solicita uno nuevo.",
    );
    await expect(page.getByRole("form", { name: "Cambiar contraseña" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Guardar nueva contraseña" })).toHaveCount(0);
  });
});
