import { defineConfig, devices } from "@playwright/test";

import {
  DEV_CHECK_DIST_DIR,
  DEV_SERVER_LOG_ENV,
  DEV_SERVER_LOG_PATH,
  NEXT_ENV_BACKUP_PATH,
} from "./tests/dev/helpers/dev-log";
import { loadTestEnvFile, resolveDevCheckPort, resolveSupabaseTestEnv } from "./tests/helpers/test-env";

/**
 * Comprobación del modo dev (`npm run test:dev`, issue #9): recorre las rutas públicas y
 * privadas, con y sin sesión, en navegación directa y en navegación cliente, contra
 * `next dev`, y falla si el log del servidor o la consola del navegador registran errores
 * o insights de Next.js (p. ej. la validación «Instant» de Cache Components), que solo
 * existen en desarrollo y que los E2E (build de producción) no ven.
 *
 * Igual que los E2E: solo `.env.test.local` o el entorno (nunca `.env.local`), guardia del
 * entorno de pruebas, Supabase local con Mailpit y limpieza de las cuentas de la suite.
 */
loadTestEnvFile();
// Si hay configuración de Supabase, debe ser la del entorno de pruebas (guardia). Sin ella,
// la spec falla al crear la cuenta de prueba con un mensaje claro (tests/e2e/helpers/auth.ts).
const hasSupabaseConfig = Boolean(
  process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim(),
);
const supabase = hasSupabaseConfig ? resolveSupabaseTestEnv(process.env) : null;

// Puerto propio (`DEV_CHECK_PORT` o `DEFAULT_DEV_CHECK_PORT`, tests/helpers/test-env.ts) para
// no chocar con `npm run dev` ni con los E2E.
const port = resolveDevCheckPort(process.env);
const baseURL = `http://localhost:${port}`;

export default defineConfig({
  testDir: "./tests/dev",
  outputDir: "./test-results/dev",
  globalSetup: "./tests/e2e/global-setup.ts",
  globalTeardown: "./tests/dev/global-teardown.ts",
  // `next dev` compila cada ruta en la primera visita.
  timeout: 120_000,
  expect: { timeout: 30_000 },
  // Un solo worker y sin reintentos: un aviso de validación no debe quedar oculto por un
  // reintento, y el servidor de desarrollo compila mejor las rutas de una en una.
  fullyParallel: false,
  workers: 1,
  retries: 0,
  forbidOnly: Boolean(process.env.CI),
  // Igual que los E2E (H2 etapa 4): primero el reporter que oculta las contraseñas de
  // prueba de los resultados, y sin trazas (guardan el valor de los campos y los cuerpos de
  // las peticiones). Detalle en playwright.config.ts.
  reporter: [
    ["./tests/e2e/helpers/redact-secrets-reporter.ts"],
    process.env.CI ? ["github"] : ["list"],
    ["html", { open: "never", outputFolder: "playwright-report-dev" }],
  ],
  use: { baseURL, trace: "off" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: `node tests/dev/dev-server.mts ${port}`,
    url: `${baseURL}/login`,
    reuseExistingServer: false,
    timeout: 180_000,
    env: {
      // Con NODE_ENV=test, `next dev` sigue siendo el servidor de desarrollo (validación de
      // Cache Components incluida), pero @next/env NO carga .env.local: solo
      // .env.test.local, .env.test y .env (igual que el servidor de los E2E).
      NODE_ENV: "test",
      NEXT_PUBLIC_SUPABASE_URL: supabase?.supabaseUrl ?? "",
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: supabase?.publishableKey ?? "",
      NEXT_PUBLIC_SITE_URL: baseURL,
      // Directorio de compilación propio (next.config.ts) y rutas del log y de la copia de
      // next-env.d.ts (tests/dev/dev-server.mts y tests/dev/global-teardown.ts).
      DEV_CHECK_DIST_DIR,
      DEV_CHECK_NEXT_ENV_BACKUP: NEXT_ENV_BACKUP_PATH,
      [DEV_SERVER_LOG_ENV]: DEV_SERVER_LOG_PATH,
    },
  },
});
