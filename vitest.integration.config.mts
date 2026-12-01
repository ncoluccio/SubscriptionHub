import { defineConfig } from "vitest/config";

import { assertSupabaseTestEnv, loadTestEnvFile } from "./tests/helpers/test-env";

// Pruebas de integración contra el entorno Supabase de PRUEBAS.
// Carga explícitamente .env.test.local (nunca .env.local) y aborta con un mensaje
// claro si la configuración no es segura (TESTING_GUIDELINES §1, ARCHITECTURE §7).
loadTestEnvFile();
assertSupabaseTestEnv(process.env);

export default defineConfig({
  envDir: false,
  resolve: { tsconfigPaths: true },
  test: {
    environment: "node",
    include: ["tests/integration/**/*.test.ts"],
    // Las pruebas comparten un proyecto remoto: se ejecutan en serie.
    fileParallelism: false,
    testTimeout: 30_000,
  },
});
