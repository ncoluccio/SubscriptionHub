import { defineConfig, devices } from "@playwright/test";

import { resolveSmokeBaseUrl } from "./tests/smoke/smoke-env";

// Smoke de producción (etapa 10, `npm run test:smoke`): comprobaciones NO destructivas contra
// la URL pública indicada en SMOKE_BASE_URL. Separada de `test:e2e` (testDir propio) y fuera de
// la CI. No carga ningún archivo .env, no arranca servidor, no tiene globalSetup (no borra
// cuentas ni toca ninguna base de datos) y no necesita Supabase local.
const baseURL = resolveSmokeBaseUrl(process.env);

export default defineConfig({
  testDir: "./tests/smoke",
  outputDir: "./test-results/smoke",
  expect: { timeout: 15_000 },
  timeout: 60_000,
  // Contra producción, en serie y sin reintentos: pocas peticiones y un fallo no se oculta.
  fullyParallel: false,
  workers: 1,
  retries: 0,
  forbidOnly: true,
  // El reporter de ocultación va el primero (limpia contraseñas de error-context.md y de los
  // errores). Sin informe HTML, trazas, vídeo ni capturas: nada que pueda guardar la sesión
  // o la contraseña de la cuenta demo.
  reporter: [["./tests/e2e/helpers/redact-secrets-reporter.ts"], ["list"]],
  use: {
    baseURL,
    trace: "off",
    screenshot: "off",
    video: "off",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
