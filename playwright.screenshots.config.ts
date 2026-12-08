import { defineConfig, devices } from "@playwright/test";

import { resolveSmokeBaseUrl, resolveSmokeDemoCredentials } from "./tests/smoke/smoke-env";

// Capturas de producción para la documentación de entrega (etapa 11, `npm run screenshots:production`).
// NO es una suite de pruebas: testDir propio, fuera de `test:e2e`, de `test:smoke` y de la CI.
// Solo lectura: inicia sesión con la cuenta demo, recorre pantallas y abre el diálogo «Registrar
// pago» sin enviarlo. No carga ningún archivo .env, no arranca servidor ni toca ninguna base de
// datos. Las variables se definen solo en la terminal (README, «Ejecución de pruebas»):
//   SMOKE_BASE_URL (obligatoria), SMOKE_DEMO_EMAIL y SMOKE_DEMO_PASSWORD (obligatorias aquí).
const baseURL = resolveSmokeBaseUrl(process.env);
if (resolveSmokeDemoCredentials(process.env) === null) {
  throw new Error(
    "Faltan SMOKE_DEMO_EMAIL y SMOKE_DEMO_PASSWORD: las capturas necesitan la cuenta demo. Defínelas solo en la terminal, nunca en un archivo del repositorio.",
  );
}

export default defineConfig({
  testDir: "./tests/screenshots",
  outputDir: "./test-results/screenshots",
  timeout: 180_000,
  expect: { timeout: 20_000 },
  // Contra producción: en serie, sin reintentos y sin artefactos que puedan guardar la sesión.
  fullyParallel: false,
  workers: 1,
  retries: 0,
  forbidOnly: true,
  reporter: [["./tests/e2e/helpers/redact-secrets-reporter.ts"], ["list"]],
  use: {
    baseURL,
    locale: "es-ES",
    timezoneId: "Europe/Madrid",
    // El formato de <input type="date"> de Chromium sigue el idioma de la interfaz del navegador,
    // no el `locale` del contexto: sin esto muestra mm/dd/aaaa en un Chromium en inglés.
    launchOptions: { args: ["--lang=es-ES"] },
    trace: "off",
    screenshot: "off",
    video: "off",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
