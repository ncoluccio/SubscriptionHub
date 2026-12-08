/**
 * Testing, etapa 11 (tarea 11.2, iteración 1): recorrido de SOLO LECTURA por producción con la
 * cuenta demo, para la verificación final de la entrega (`npm run test:smoke`).
 *
 * Se omite entero si no existen `SMOKE_DEMO_EMAIL` y `SMOKE_DEMO_PASSWORD` en el entorno de la
 * terminal del usuario (nunca en un archivo). Un único inicio de sesión para todo el recorrido
 * (`describe.serial` con una sola página): si un paso falla, los siguientes no se ejecutan.
 *
 * Sin escrituras: no pulsa «Nueva suscripción», «Registrar pago», «Editar», «Eliminar» ni ningún
 * botón que abra un formulario. Solo navega (GET), cambia el tema (preferencia en `localStorage`
 * del navegador, no en Supabase), abre el menú móvil e inicia y cierra la sesión.
 *
 * Cubre: URL de producción (no la de un despliegue concreto), dashboard con estadísticas,
 * suscripciones, categorías, historial de pagos, consola sin violaciones de CSP ni errores en las
 * pantallas privadas, modo oscuro, navegación móvil (390 px), cierre de sesión y protección de
 * las rutas privadas tras cerrarla.
 */
import { expect, test, type Browser, type BrowserContext, type Locator, type Page } from "@playwright/test";

import { LOGIN_PATH, PRIVATE_SECTIONS, buildLoginPath } from "@/features/auth/routes";

import { resolveSmokeBaseUrl, resolveSmokeDemoCredentials } from "./smoke-env";

/** Dominio de producción de la entrega (alias estable de Vercel; no una URL de despliegue). */
const PRODUCTION_HOST = "subscriptionhub-app.vercel.app";

const baseURL = resolveSmokeBaseUrl(process.env);
const isHttps = new URL(baseURL).protocol === "https:";
const demo = resolveSmokeDemoCredentials(process.env);

/** Plazo de la navegación tras el login (Server Action + Supabase Auth + render), como en los E2E. */
const AUTH_NAVIGATION_TIMEOUT = 20_000;
const MOBILE_VIEWPORT = { width: 390, height: 844 } as const;
const DESKTOP_VIEWPORT = { width: 1280, height: 800 } as const;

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

/** Luminancia relativa aproximada (0 negro, 1 blanco) del color de fondo calculado del `body`. */
async function bodyBackgroundLuminance(page: Page): Promise<number> {
  return page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 1;
    canvas.height = 1;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Sin contexto 2D");
    // El canvas normaliza cualquier formato de color (oklch, rgb…) a sRGB.
    context.fillStyle = getComputedStyle(document.body).backgroundColor;
    context.fillRect(0, 0, 1, 1);
    const [r = 0, g = 0, b = 0] = context.getImageData(0, 0, 1, 1).data;
    return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  });
}

test.describe.serial("Producción con la cuenta demo: recorrido final de solo lectura", () => {
  test.skip(
    demo === null,
    "Sin SMOKE_DEMO_EMAIL y SMOKE_DEMO_PASSWORD en el entorno: se omite el recorrido con la cuenta demo.",
  );

  let context: BrowserContext;
  let page: Page;
  const cspViolations: string[] = [];
  const consoleErrors: string[] = [];

  test.beforeAll(async ({ browser }: { browser: Browser }) => {
    context = await browser.newContext({ baseURL, viewport: DESKTOP_VIEWPORT });
    page = await context.newPage();
    await page.exposeFunction("__reportCspViolation", (text: string) => cspViolations.push(text));
    await page.addInitScript(() => {
      document.addEventListener("securitypolicyviolation", (event) => {
        (window as unknown as { __reportCspViolation: (text: string) => void }).__reportCspViolation(
          `${event.violatedDirective} ${event.blockedURI}`,
        );
      });
    });
    page.on("console", (message) => {
      if (message.type() === "error") consoleErrors.push(message.text());
    });
    page.on("pageerror", (error) => consoleErrors.push(error.message));
  });

  test.afterAll(async () => {
    await context?.close();
  });

  test("la URL es la de producción y el login con la cuenta demo lleva al dashboard", async () => {
    if (demo === null) throw new Error("Sin cuenta demo");
    if (isHttps) {
      // La smoke final se ejecuta contra el dominio de producción, no contra una URL de despliegue
      // (`<proyecto>-<hash>-<equipo>.vercel.app` o `-git-<rama>-`), que además está protegida.
      expect(new URL(baseURL).hostname).toBe(PRODUCTION_HOST);
    }
    const response = await page.goto(LOGIN_PATH);
    expect(response?.status()).toBe(200);
    expect(new URL(page.url()).origin).toBe(baseURL);
    await expect(page.getByRole("heading", { level: 1, name: "Iniciar sesión" })).toBeVisible();

    await fillSecret(page.getByLabel("Correo electrónico").filter({ visible: true }), demo.email);
    await fillSecret(page.getByLabel("Contraseña", { exact: true }).filter({ visible: true }), demo.password);
    await page.getByRole("button", { name: "Iniciar sesión" }).click();
    await expect(page).toHaveURL(`${baseURL}/dashboard`, { timeout: AUTH_NAVIGATION_TIMEOUT });
    await expect(page.getByRole("heading", { level: 1, name: "Dashboard" })).toBeVisible();
  });

  test("el dashboard muestra estadísticas con datos de la cuenta demo", async () => {
    const main = page.getByRole("main");
    await expect(main.getByText("Todavía no tienes suscripciones")).toHaveCount(0);
    for (const indicator of [
      "Gasto mensual estimado",
      "Gasto anual estimado",
      "Pagado este mes",
      "Pagado este año",
      "Próximas renovaciones (30 días)",
    ]) {
      await expect(main.getByRole("listitem", { name: new RegExp(`^${escapeRegExp(indicator)}: .*€$`) })).toBeVisible();
    }
    // La cuenta demo tiene suscripciones activas: el gasto estimado no es 0 y hay al menos una activa.
    await expect(main.getByRole("listitem", { name: /^Suscripciones activas: [1-9]\d*$/ })).toBeVisible();
    await expect(main.getByRole("listitem", { name: /^Gasto mensual estimado: 0,00\s€$/ })).toHaveCount(0);
    for (const region of [
      "Próximas renovaciones",
      "Suscripciones por estado",
      "Gasto mensual por categoría",
      "Evolución de pagos registrados",
      "Últimos pagos",
    ]) {
      await expect(main.getByRole("region", { name: region })).toBeVisible();
    }
  });

  test("suscripciones: listado con datos y totales en euros", async () => {
    await page.goto("/subscriptions");
    await expect(page.getByRole("heading", { level: 1, name: "Suscripciones" })).toBeVisible();
    const main = page.getByRole("main");
    await expect(main.getByText("Todavía no tienes suscripciones")).toHaveCount(0);
    const items = main.getByRole("list", { name: "Suscripciones" }).getByRole("listitem");
    await expect(items.first()).toBeVisible();
    expect(await items.count()).toBeGreaterThan(0);
    await expect(main.getByRole("listitem", { name: /^Gasto mensual equivalente: .*€$/ })).toBeVisible();
  });

  test("categorías: listado con las categorías de la cuenta", async () => {
    await page.goto("/categories");
    await expect(page.getByRole("heading", { level: 1, name: "Categorías" })).toBeVisible();
    const items = page.getByRole("main").getByRole("list", { name: "Categorías" }).getByRole("listitem");
    await expect(items.first()).toBeVisible();
    expect(await items.count()).toBeGreaterThan(0);
  });

  test("historial de pagos: listado con pagos y resumen en euros", async () => {
    await page.goto("/payments");
    await expect(page.getByRole("heading", { level: 1, name: "Historial de pagos" })).toBeVisible();
    const main = page.getByRole("main");
    await expect(main.getByRole("listitem", { name: /^Pagos registrados: [1-9]\d*$/ })).toBeVisible();
    await expect(main.getByRole("listitem", { name: /^Total histórico: .*€$/ })).toBeVisible();
    const payments = main.getByRole("list", { name: "Pagos" }).getByRole("listitem");
    await expect(payments.first()).toBeVisible();
  });

  test("las pantallas privadas no registran violaciones de CSP ni errores de consola", async () => {
    await page.goto("/dashboard");
    await page.waitForLoadState("networkidle");
    expect(cspViolations).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test("modo oscuro: se aplica, se mantiene al recargar y se vuelve a «Sistema»", async () => {
    await page.getByRole("button", { name: "Cambiar tema" }).click();
    await page.getByRole("menuitemradio", { name: "Oscuro" }).click();
    await expect(page.locator("html")).toHaveClass(/(^|\s)dark(\s|$)/);
    expect(await bodyBackgroundLuminance(page)).toBeLessThan(0.3);

    await page.reload();
    await expect(page.getByRole("heading", { level: 1, name: "Dashboard" })).toBeVisible();
    await expect(page.locator("html")).toHaveClass(/(^|\s)dark(\s|$)/);

    await page.getByRole("button", { name: "Cambiar tema" }).click();
    await page.getByRole("menuitemradio", { name: "Claro" }).click();
    await expect(page.locator("html")).not.toHaveClass(/(^|\s)dark(\s|$)/);
    expect(await bodyBackgroundLuminance(page)).toBeGreaterThan(0.7);

    await page.getByRole("button", { name: "Cambiar tema" }).click();
    await page.getByRole("menuitemradio", { name: "Sistema" }).click();
    expect(cspViolations).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test("navegación móvil (390 px): menú lateral, secciones y sin desbordamiento horizontal", async () => {
    await page.setViewportSize(MOBILE_VIEWPORT);
    await page.goto("/dashboard");
    await expect(page.getByRole("heading", { level: 1, name: "Dashboard" })).toBeVisible();
    // La barra lateral de escritorio no se ve; el menú móvil sí.
    await expect(page.getByRole("navigation", { name: "Navegación principal", exact: true })).toBeHidden();
    const trigger = page.getByRole("button", { name: "Abrir menú de navegación" });
    await expect(trigger).toBeVisible();

    for (const [name, path, heading] of [
      ["Suscripciones", "/subscriptions", "Suscripciones"],
      ["Categorías", "/categories", "Categorías"],
      ["Historial de pagos", "/payments", "Historial de pagos"],
      ["Dashboard", "/dashboard", "Dashboard"],
    ] as const) {
      await trigger.click();
      const dialog = page.getByRole("dialog");
      await expect(dialog).toBeVisible();
      await dialog
        .getByRole("navigation", { name: "Navegación principal (móvil)" })
        .getByRole("link", { name })
        .click();
      await expect(page).toHaveURL(`${baseURL}${path}`);
      await expect(page.getByRole("dialog")).toBeHidden();
      await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow, `desbordamiento horizontal en ${path}`).toBeLessThanOrEqual(1);
    }
  });

  test("cierre de sesión desde el menú móvil y rutas privadas protegidas después", async () => {
    await page.getByRole("button", { name: "Abrir menú de navegación" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Cerrar sesión" }).click();
    await expect(page).toHaveURL(`${baseURL}${LOGIN_PATH}?notice=signed-out`, { timeout: AUTH_NAVIGATION_TIMEOUT });

    const authCookies = (await context.cookies()).filter(
      (cookie) => cookie.name.startsWith("sb-") && cookie.name.includes("auth-token"),
    );
    expect(authCookies).toEqual([]);

    // Volver atrás y recargar no recupera contenido privado.
    await page.goBack();
    await page.reload();
    await expect(page.getByRole("heading", { level: 1, name: "Iniciar sesión" })).toBeVisible();

    for (const section of PRIVATE_SECTIONS) {
      await page.goto(section);
      await expect(page).toHaveURL(`${baseURL}${buildLoginPath(section)}`);
      await expect(page.getByRole("heading", { level: 1, name: "Iniciar sesión" })).toBeVisible();
    }
    expect(cspViolations).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });
});

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
