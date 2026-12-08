/**
 * Capturas de pantalla de referencia (antes/después de la etapa 8). NO forma parte de
 * ninguna suite: Vitest solo incluye `tests/unit` y `tests/integration`, y Playwright,
 * `tests/e2e` y `tests/dev`. Uso (ver docs/DESIGN_SYSTEM.md, «Capturas»):
 *
 *   npx supabase db reset                      # seed determinista (usuaria Ana)
 *   NODE_ENV=test npm run build                # con .env.test.local, nunca .env.local
 *   NODE_ENV=test npx next start --port 3301   # en otra terminal
 *   npm run screenshots -- after http://localhost:3301
 *
 * Guarda PNG en `docs/screenshots/<carpeta>/` (`<pantalla>-<ancho>-<tema>.png`) de login,
 * dashboard, suscripciones, categorías y pagos, a 1440 y 375 px, en claro y oscuro (el
 * tema se fija con `prefers-color-scheme`, que es el tema por defecto «Sistema»). Solo
 * contra un servidor local: inicia sesión con la cuenta ficticia del seed
 * (`ana@example.test`, contraseña documentada en docs/LOCAL_DEVELOPMENT.md).
 */
import { mkdirSync } from "node:fs";
import path from "node:path";

import { chromium, type Browser, type Page } from "@playwright/test";

const SEED_EMAIL = "ana@example.test";
const SEED_PASSWORD = "subscriptionhub-demo";

const folder = process.argv[2]?.trim();
const baseUrl = (process.argv[3]?.trim() || "http://localhost:3301").replace(/\/$/, "");

if (!folder || !/^[a-z0-9-]+$/.test(folder)) {
  console.error("Uso: npm run screenshots -- <carpeta: before|after> [url-base local]");
  process.exit(1);
}
const { hostname } = new URL(baseUrl);
if (hostname !== "localhost" && hostname !== "127.0.0.1") {
  console.error("Las capturas solo se hacen contra un servidor local con el seed de pruebas.");
  process.exit(1);
}

const outDir = path.resolve(process.cwd(), "docs", "screenshots", folder);
mkdirSync(outDir, { recursive: true });

const WIDTHS = [
  { width: 1440, height: 900 },
  { width: 375, height: 812 },
] as const;
const THEMES = ["light", "dark"] as const;
const PRIVATE_SCREENS = [
  { name: "dashboard", path: "/dashboard" },
  { name: "subscriptions", path: "/subscriptions" },
  { name: "categories", path: "/categories" },
  { name: "payments", path: "/payments" },
] as const;

/**
 * Espera a que la página esté estable: red, fuentes y gráficos pintados. Los gráficos no se
 * animan (`isAnimationActive={false}`), pero `ResponsiveContainer` mide su contenedor tras
 * montarse: se espera (con condición, sin esperas fijas, QA-008) a que cada gráfico tenga su
 * SVG con tamaño y a dos fotogramas más para que el diseño quede asentado.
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
  const file = path.join(outDir, `${name}.png`);
  await page.screenshot({ path: file, fullPage: true, animations: "disabled", caret: "hide" });
  console.log(`  ${path.relative(process.cwd(), file)}`);
}

async function capture(browser: Browser): Promise<void> {
  for (const theme of THEMES) {
    for (const viewport of WIDTHS) {
      const context = await browser.newContext({ viewport, colorScheme: theme, locale: "es-ES" });
      const page = await context.newPage();
      const suffix = `${viewport.width}-${theme}`;

      await page.goto(`${baseUrl}/login`);
      await settle(page);
      await shoot(page, `login-${suffix}`);

      await page.getByLabel("Correo electrónico").fill(SEED_EMAIL);
      await page.getByLabel("Contraseña", { exact: true }).fill(SEED_PASSWORD);
      await page.getByRole("button", { name: "Iniciar sesión" }).click();
      await page.waitForURL("**/dashboard", { timeout: 30_000 });

      for (const screen of PRIVATE_SCREENS) {
        await page.goto(`${baseUrl}${screen.path}`);
        await settle(page);
        await shoot(page, `${screen.name}-${suffix}`);
      }
      await context.close();
    }
  }
}

const browser = await chromium.launch();
try {
  console.log(`Capturas en ${path.relative(process.cwd(), outDir)} desde ${baseUrl}`);
  await capture(browser);
} finally {
  await browser.close();
}
