/**
 * Smoke de producción (etapa 10): comprobaciones NO destructivas contra la URL pública
 * (`SMOKE_BASE_URL`), con `npm run test:smoke`. No forma parte de `test:e2e` ni de la CI.
 *
 * - Ninguna escritura: no se registra ninguna cuenta ni se crean, editan o borran datos. Solo
 *   peticiones GET y, si hay cuenta demo, el inicio y el cierre de sesión.
 * - Sin sesión: acceso público sin Vercel Authentication, HTTPS y HSTS, cabeceras de seguridad,
 *   login visible, rutas privadas → `/login`, 404 y ningún secreto en el HTML ni en el JS servido.
 * - Con sesión (solo si existen `SMOKE_DEMO_EMAIL` y `SMOKE_DEMO_PASSWORD` en el entorno local):
 *   dashboard con datos, listados de suscripciones, pagos y categorías, persistencia tras recargar
 *   y cierre de sesión. La contraseña se escribe sin que aparezca en el informe (como `fillSecret`).
 *
 * Los `test.skip` condicionales son intencionados: HTTPS/HSTS solo tienen sentido contra la URL
 * pública (no contra `http://localhost` al probar la suite) y los recorridos con sesión solo se
 * ejecutan si el usuario define la cuenta demo en su terminal.
 */
import { expect, test, type Locator, type Page } from "@playwright/test";

import { LOGIN_PATH, PRIVATE_SECTIONS, buildLoginPath } from "@/features/auth/routes";

import { findSecretLeaks, resolveSmokeBaseUrl, resolveSmokeDemoCredentials } from "./smoke-env";

const baseURL = resolveSmokeBaseUrl(process.env);
const isHttps = new URL(baseURL).protocol === "https:";
const demo = resolveSmokeDemoCredentials(process.env);

/** Plazo de la navegación tras el login (Server Action + Supabase Auth + render), como en los E2E. */
const AUTH_NAVIGATION_TIMEOUT = 20_000;

/** Escribe un valor en un campo sin que aparezca en los pasos del informe de Playwright. */
async function fillSecret(field: Locator, value: string): Promise<void> {
  await field.evaluate((element, secret) => {
    if (!(element instanceof HTMLInputElement)) throw new Error("El campo no es un <input>");
    const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
    setValue?.call(element, secret);
    element.dispatchEvent(new Event("input", { bubbles: true }));
    element.dispatchEvent(new Event("change", { bubbles: true }));
  }, value);
}

test.describe("Producción sin sesión", () => {
  test("la URL pública es accesible sin Vercel Authentication y muestra el login", async ({ page }) => {
    const response = await page.goto(LOGIN_PATH);
    expect(response?.status()).toBe(200);
    expect(new URL(page.url()).origin).toBe(baseURL);
    expect(page.url()).not.toMatch(/vercel\.com|_vercel_sso/);
    const cookies = await page.context().cookies();
    expect(cookies.filter((cookie) => cookie.name.startsWith("_vercel_sso"))).toEqual([]);

    await expect(page.getByRole("heading", { level: 1, name: "Iniciar sesión" })).toBeVisible();
    await expect(page.getByLabel("Correo electrónico").filter({ visible: true })).toBeVisible();
    await expect(page.getByLabel("Contraseña", { exact: true }).filter({ visible: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Iniciar sesión" })).toBeVisible();
  });

  test("se sirve por HTTPS con HSTS y redirige HTTP a HTTPS", async ({ request }) => {
    test.skip(!isHttps, "Destino local http: HTTPS y HSTS solo se comprueban contra la URL pública.");
    const response = await request.get(LOGIN_PATH);
    expect(response.url()).toMatch(/^https:\/\//);
    expect(response.headers()["strict-transport-security"]).toMatch(/max-age=\d+/);

    const insecure = new URL(LOGIN_PATH, baseURL);
    insecure.protocol = "http:";
    const redirect = await request.get(insecure.toString(), { maxRedirects: 0 });
    expect([301, 302, 307, 308]).toContain(redirect.status());
    expect(redirect.headers().location).toMatch(/^https:\/\//);
  });

  test("las respuestas llevan las cabeceras de seguridad y no exponen X-Powered-By", async ({ request }) => {
    for (const path of [LOGIN_PATH, "/register", "/dashboard"]) {
      const response = await request.get(path, { maxRedirects: 0 });
      const headers = response.headers();
      const csp = headers["content-security-policy"] ?? "";
      expect(csp, path).toContain("default-src 'self'");
      expect(csp, path).toContain("frame-ancestors 'none'");
      expect(csp, path).toContain("object-src 'none'");
      expect(csp, path).not.toContain("'unsafe-eval'");
      const connectSrc = csp.split(";").find((directive) => directive.trim().startsWith("connect-src")) ?? "";
      // 'self' y el origen de Supabase del build (en producción, https://<ref>.supabase.co).
      expect(connectSrc, path).toMatch(
        isHttps
          ? /^\s*connect-src 'self' https:\/\/[a-z0-9]+\.supabase\.co\s*$/
          : /^\s*connect-src 'self' https?:\/\/[^\s;]+\s*$/,
      );
      expect(headers["x-frame-options"], path).toBe("DENY");
      expect(headers["x-content-type-options"], path).toBe("nosniff");
      expect(headers["referrer-policy"], path).toBe("strict-origin-when-cross-origin");
      expect(headers["permissions-policy"], path).toContain("camera=()");
      expect(headers["x-powered-by"], path).toBeUndefined();
    }
  });

  test("las rutas privadas redirigen a /login sin sesión", async ({ page }) => {
    for (const section of PRIVATE_SECTIONS) {
      await page.goto(section);
      await expect(page).toHaveURL(`${baseURL}${buildLoginPath(section)}`);
      await expect(page.getByRole("heading", { level: 1, name: "Iniciar sesión" })).toBeVisible();
    }
  });

  test("una ruta inexistente responde 404 con la página propia", async ({ page }) => {
    const response = await page.goto("/smoke-ruta-que-no-existe");
    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1, name: "404 · Página no encontrada" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Ir al inicio" })).toBeVisible();
  });

  test("ni el HTML ni el JavaScript servido contienen service_role ni otros secretos", async ({ page, request }) => {
    const scripts = new Set<string>();
    for (const path of [LOGIN_PATH, "/register", "/forgot-password"]) {
      const response = await page.goto(path);
      const html = (await response?.text()) ?? "";
      expect(findSecretLeaks(html), `HTML de ${path}`).toEqual([]);
      const sources = await page
        .locator("script[src]")
        .evaluateAll((elements) => elements.map((element) => element.getAttribute("src") ?? ""));
      for (const source of sources) {
        const url = new URL(source, baseURL);
        if (url.origin === baseURL) scripts.add(url.toString());
      }
    }
    expect(scripts.size).toBeGreaterThan(0);
    for (const script of scripts) {
      const response = await request.get(script);
      expect(response.status(), script).toBe(200);
      expect(findSecretLeaks(await response.text()), script).toEqual([]);
    }
  });
});

test.describe("Producción con la cuenta demo (solo lectura)", () => {
  test.skip(
    demo === null,
    "Sin SMOKE_DEMO_EMAIL y SMOKE_DEMO_PASSWORD en el entorno: se omiten los recorridos con sesión.",
  );

  async function login(page: Page): Promise<void> {
    if (demo === null) throw new Error("Sin cuenta demo");
    await page.goto(LOGIN_PATH);
    await fillSecret(page.getByLabel("Correo electrónico").filter({ visible: true }), demo.email);
    await fillSecret(page.getByLabel("Contraseña", { exact: true }).filter({ visible: true }), demo.password);
    await page.getByRole("button", { name: "Iniciar sesión" }).click();
    await expect(page).toHaveURL(/\/dashboard$/, { timeout: AUTH_NAVIGATION_TIMEOUT });
  }

  test("dashboard, listados, persistencia de la sesión y cierre de sesión", async ({ page }) => {
    await login(page);

    const main = page.getByRole("main");
    await expect(page.getByRole("heading", { level: 1, name: "Dashboard" })).toBeVisible();
    await expect(main.getByText("Todavía no tienes suscripciones")).toHaveCount(0);
    await expect(main.getByRole("region", { name: "Próximas renovaciones" })).toBeVisible();
    await expect(main.getByRole("region", { name: "Evolución de pagos registrados" })).toBeVisible();

    await page.goto("/subscriptions");
    await expect(page.getByRole("heading", { level: 1, name: "Suscripciones" })).toBeVisible();
    await expect(main.getByText("Todavía no tienes suscripciones")).toHaveCount(0);
    await expect(main).toContainText("€");

    await page.goto("/payments");
    await expect(page.getByRole("heading", { level: 1, name: "Historial de pagos" })).toBeVisible();
    await expect(main).toContainText("€");

    await page.goto("/categories");
    await expect(page.getByRole("heading", { level: 1, name: "Categorías" })).toBeVisible();

    // La sesión se mantiene al recargar.
    await page.goto("/dashboard");
    await page.reload();
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByRole("heading", { level: 1, name: "Dashboard" })).toBeVisible();

    await page.getByRole("button", { name: "Cerrar sesión" }).click();
    await expect(page).toHaveURL(/\/login\?notice=signed-out$/);
    await page.goto("/dashboard");
    await expect(page).toHaveURL(`${baseURL}${buildLoginPath("/dashboard")}`);
  });
});
