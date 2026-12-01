import { defineConfig, devices } from "@playwright/test";

import { loadTestEnvFile, resolveSupabaseTestEnv } from "./tests/helpers/test-env";

// Los E2E nunca leen .env.local: solo .env.test.local (si existe) o el entorno (CI).
// El servidor de la app que arranca Playwright tampoco (NODE_ENV=test, ver webServer).
loadTestEnvFile();

const baseURL = process.env.E2E_BASE_URL?.trim() || "http://localhost:3000";
const target = new URL(baseURL);
const isLocalTarget = target.hostname === "localhost" || target.hostname === "127.0.0.1";

// Si hay configuración de Supabase, debe ser la del entorno de pruebas (guardia).
const hasSupabaseConfig = Boolean(
  process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim(),
);
const supabase = hasSupabaseConfig ? resolveSupabaseTestEnv(process.env) : null;

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : [["list"], ["html", { open: "never" }]],
  use: {
    baseURL,
    trace: "on-first-retry",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  // Contra un destino local se compila y arranca la app; contra una URL remota
  // (p. ej. smoke de producción, etapa 10) no se arranca servidor.
  webServer: isLocalTarget
    ? {
        command: `npm run build && npm run start -- --port ${target.port || "3000"}`,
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
        },
      }
    : undefined,
});
