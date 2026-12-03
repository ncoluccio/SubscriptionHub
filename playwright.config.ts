import { defineConfig, devices } from "@playwright/test";

import { SERVER_LOG_ENV, getServerLogPath } from "./tests/e2e/helpers/server-log";
import { E2E_WORKERS_ENV, resolveLocalE2EWorkers } from "./tests/e2e/helpers/workers";
import {
  loadTestEnvFile,
  requireLocalE2EPort,
  resolveE2EBaseUrl,
  resolveSupabaseTestEnv,
} from "./tests/helpers/test-env";

// Los E2E nunca leen .env.local: solo .env.test.local (si existe) o el entorno (CI).
// El servidor de la app que arranca Playwright tampoco (NODE_ENV=test, ver webServer).
loadTestEnvFile();

const baseURL = resolveE2EBaseUrl(process.env);
// Destino local: Playwright arranca la app y su log se revisa al final (global-teardown).
const serverLogPath = getServerLogPath(baseURL);
// El servidor local arranca en el puerto de baseURL, que debe ser explícito (issue #17): si
// falta, error claro al cargar la configuración en lugar de arrancar el servidor en un
// puerto y navegar a otro.
const serverPort = serverLogPath ? requireLocalE2EPort(baseURL) : null;

// Si hay configuración de Supabase, debe ser la del entorno de pruebas (guardia).
const hasSupabaseConfig = Boolean(
  process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim(),
);
const supabase = hasSupabaseConfig ? resolveSupabaseTestEnv(process.env) : null;

export default defineConfig({
  testDir: "./tests/e2e",
  // Borra las cuentas de prueba de la suite al inicio y al final (solo Supabase local).
  globalSetup: "./tests/e2e/global-setup.ts",
  globalTeardown: "./tests/e2e/global-teardown.ts",
  // Los flujos de autenticación encadenan Server Action + Supabase Auth + render en el
  // servidor; con varios workers en paralelo pueden superar los 5 s por defecto.
  expect: { timeout: 10_000 },
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  // Un test que solo pasa al reintentar («flaky») hace fallar la CI: los reintentos sirven
  // para clasificar el fallo (fallido o intermitente) en el informe, no para ocultarlo
  // (H1 etapa 4). En local no hay reintentos.
  failOnFlakyTests: Boolean(process.env.CI),
  // CI: 1 worker. Local: 2 por defecto o E2E_WORKERS (medición y motivo en
  // tests/e2e/helpers/workers.ts); más workers saturan la máquina y alargan la suite.
  workers: process.env.CI ? 1 : resolveLocalE2EWorkers(process.env[E2E_WORKERS_ENV]),
  // El reporter de ocultación va el primero: limpia las contraseñas de prueba de los
  // resultados (error-context.md, errores, salida) antes de que el informe HTML (artefacto
  // de CI) los copie (H2 etapa 4, tests/e2e/helpers/redact-secrets-reporter.ts).
  reporter: [
    ["./tests/e2e/helpers/redact-secrets-reporter.ts"],
    process.env.CI ? ["github"] : ["list"],
    ["html", { open: "never" }],
  ],
  use: {
    baseURL,
    // Sin trazas: guardan el DOM con el valor de los campos, los argumentos de `evaluate`
    // (fillSecret) y los cuerpos de las peticiones (contraseñas incluidas), y no se pueden
    // limpiar. En local, para depurar: `npx playwright test --trace on` (el informe local
    // no se publica). Nunca en la CI.
    trace: "off",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  // Contra un destino local se compila y arranca la app; contra una URL remota
  // (p. ej. smoke de producción, etapa 10) no se arranca servidor.
  webServer: serverLogPath
    ? {
        // `npm run build` + `npm run start`, copiando la salida de `next start` a
        // test-logs/e2e-server.log: el teardown hace fallar la suite si el servidor
        // registra algún error (Playwright no expone ese log a los tests).
        command: `node tests/e2e/web-server.mts ${serverPort}`,
        url: baseURL,
        reuseExistingServer: false,
        timeout: 300_000,
        env: {
          // Con NODE_ENV=test, Next.js (comportamiento documentado de @next/env) NO
          // carga .env.local en `next build` ni en `next start`: solo .env.test.local,
          // .env.test y .env. Así el servidor de E2E nunca lee la configuración de
          // desarrollo, sea cual sea la variable que se añada a .env.local. El bundle
          // sigue siendo de producción (Next fija process.env.NODE_ENV="production"
          // en el código compilado). Regresión: tests/unit/next-env-loading.test.ts.
          NODE_ENV: "test",
          // Además, las variables de Supabase se fijan siempre (vacías si no hay entorno
          // de pruebas validado por la guardia): las variables del proceso tienen
          // prioridad sobre cualquier archivo .env*.
          NEXT_PUBLIC_SUPABASE_URL: supabase?.supabaseUrl ?? "",
          NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: supabase?.publishableKey ?? "",
          NEXT_PUBLIC_SITE_URL: baseURL,
          [SERVER_LOG_ENV]: serverLogPath,
        },
      }
    : undefined,
});
