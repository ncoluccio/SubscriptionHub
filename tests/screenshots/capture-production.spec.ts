/**
 * Capturas de pantalla de producción para la documentación de entrega (etapa 11).
 * `npm run screenshots:production` (playwright.screenshots.config.ts). NO es una suite de
 * pruebas: no forma parte de `test:e2e`, `test:smoke` ni de la CI.
 *
 * Solo lectura sobre la cuenta demo:
 * - Ninguna escritura de datos: no se registra ninguna cuenta ni se crean, editan o borran
 *   suscripciones, categorías o pagos. Solo el inicio y el cierre de sesión.
 * - El diálogo «Registrar pago» se abre y se cierra con Escape, sin pulsar «Continuar».
 * - El login se captura vacío, antes de escribir: nunca aparece la contraseña. La contraseña se
 *   escribe sin que figure en los pasos del informe (como `fillSecret` de la smoke) y la sesión
 *   solo vive en memoria (no se guarda `storageState` en disco).
 * - El tema oscuro se obtiene con `prefers-color-scheme` (tema por defecto «Sistema»), sin tocar
 *   el selector de tema.
 *
 * Salida: PNG de la ventana visible en `docs/screenshots/production/`.
 */
import { mkdirSync } from "node:fs";
import path from "node:path";

import { expect, test, type Browser, type BrowserContext, type Locator, type Page } from "@playwright/test";

import { LOGIN_PATH } from "@/features/auth/routes";

import { resolveSmokeDemoCredentials } from "../smoke/smoke-env";

const OUTPUT_DIR = path.resolve(process.cwd(), "docs", "screenshots", "production");
const DESKTOP = { width: 1280, height: 800 } as const;
const MOBILE = { width: 390, height: 844 } as const;
/** Plazo de la navegación tras el login (Server Action + Supabase Auth + render), como en la smoke. */
const AUTH_NAVIGATION_TIMEOUT = 30_000;

type StorageState = Awaited<ReturnType<BrowserContext["storageState"]>>;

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

/**
 * Espera a que la página esté estable: red, fuentes y gráficos con tamaño (ResponsiveContainer
 * mide su contenedor tras montarse) y dos fotogramas más. Sin esperas fijas.
 */
async function settle(page: Page): Promise<void> {
  await page.waitForLoadState("networkidle");
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await page.waitForFunction(() =>
    Array.from(document.querySelectorAll(".recharts-wrapper")).every((wrapper) => {
      const svg = wrapper.querySelector("svg");
      return svg !== null && svg.getBoundingClientRect().width > 0;
    }),
  );
  await page.evaluate(
    () => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
  );
}

async function shoot(page: Page, name: string): Promise<void> {
  await settle(page);
  await page.screenshot({
    path: path.join(OUTPUT_DIR, `${name}.png`),
    animations: "disabled",
    caret: "hide",
  });
}

async function openPrivatePage(page: Page, pathname: string, heading: string): Promise<void> {
  await page.goto(pathname);
  await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
}

async function newContext(
  browser: Browser,
  options: { viewport: { width: number; height: number }; colorScheme: "light" | "dark"; storageState?: StorageState },
): Promise<BrowserContext> {
  return browser.newContext({ ...options, locale: "es-ES", timezoneId: "Europe/Madrid" });
}

test("capturas de producción (solo lectura, cuenta demo)", async ({ browser, baseURL }) => {
  const demo = resolveSmokeDemoCredentials(process.env);
  if (demo === null || !baseURL) throw new Error("Faltan SMOKE_BASE_URL, SMOKE_DEMO_EMAIL o SMOKE_DEMO_PASSWORD.");
  mkdirSync(OUTPUT_DIR, { recursive: true });

  const light = await newContext(browser, { viewport: DESKTOP, colorScheme: "light" });
  const page = await light.newPage();

  try {
    await test.step("login (vacío) e inicio de sesión", async () => {
      await page.goto(LOGIN_PATH);
      await expect(page.getByRole("heading", { level: 1, name: "Iniciar sesión" })).toBeVisible();
      await shoot(page, "01-login");

      await fillSecret(page.getByLabel("Correo electrónico").filter({ visible: true }), demo.email);
      await fillSecret(page.getByLabel("Contraseña", { exact: true }).filter({ visible: true }), demo.password);
      await page.getByRole("button", { name: "Iniciar sesión" }).click();
      await expect(page).toHaveURL(/\/dashboard$/, { timeout: AUTH_NAVIGATION_TIMEOUT });
    });

    await test.step("pantallas privadas en tema claro", async () => {
      await openPrivatePage(page, "/dashboard", "Dashboard");
      await expect(page.getByRole("main").getByText("Todavía no tienes suscripciones")).toHaveCount(0);
      await shoot(page, "02-dashboard-light");

      await openPrivatePage(page, "/subscriptions", "Suscripciones");
      await shoot(page, "04-subscriptions");

      await openPrivatePage(page, "/categories", "Categorías");
      await shoot(page, "05-categories");

      await openPrivatePage(page, "/payments", "Historial de pagos");
      await shoot(page, "06-payments");
    });

    await test.step("diálogo «Registrar pago» abierto y cerrado sin enviar", async () => {
      await page.getByRole("main").getByRole("button", { name: "Registrar pago", exact: true }).first().click();
      const dialog = page.getByRole("dialog", { name: "Registrar pago" });
      await expect(dialog).toBeVisible();
      await expect(dialog.getByRole("button", { name: "Continuar" })).toBeVisible();
      await shoot(page, "07-register-payment-dialog");

      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
    });

    // La sesión se reutiliza solo en memoria para los demás contextos.
    const session = await light.storageState();

    await test.step("dashboard en tema oscuro", async () => {
      const dark = await newContext(browser, { viewport: DESKTOP, colorScheme: "dark", storageState: session });
      try {
        const darkPage = await dark.newPage();
        await openPrivatePage(darkPage, "/dashboard", "Dashboard");
        await shoot(darkPage, "03-dashboard-dark");
      } finally {
        await dark.close();
      }
    });

    await test.step("dashboard en móvil", async () => {
      const mobile = await newContext(browser, { viewport: MOBILE, colorScheme: "light", storageState: session });
      try {
        const mobilePage = await mobile.newPage();
        await openPrivatePage(mobilePage, "/dashboard", "Dashboard");
        await shoot(mobilePage, "08-dashboard-mobile");
      } finally {
        await mobile.close();
      }
    });

    await test.step("cierre de sesión", async () => {
      await openPrivatePage(page, "/dashboard", "Dashboard");
      await page.getByRole("button", { name: "Cerrar sesión" }).click();
      await expect(page).toHaveURL(/\/login\?notice=signed-out$/);
    });
  } finally {
    await light.close();
  }
});
