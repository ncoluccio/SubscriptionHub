import { defineConfig } from "vitest/config";

import { loadTestEnvFile, resolveSupabaseTestEnv } from "./tests/helpers/test-env";

// Pruebas de integración contra el entorno Supabase de PRUEBAS (Supabase local con la CLI).
// Carga explícitamente .env.test.local (nunca .env.local) y aborta con un mensaje
// claro si la configuración no es segura o el destino no está identificado como de
// pruebas (TESTING_GUIDELINES §1.1, ARCHITECTURE §7).
loadTestEnvFile();
resolveSupabaseTestEnv(process.env);

export default defineConfig({
  envDir: false,
  resolve: { tsconfigPaths: true },
  test: {
    environment: "node",
    include: ["tests/integration/**/*.test.ts"],
    // Borra las cuentas de prueba de la suite al inicio y al final, solo si el destino
    // es Supabase local (TESTING_GUIDELINES §1.1 y §3).
    globalSetup: ["tests/integration/global-setup.ts"],
    // Los archivos comparten la misma base de datos: se ejecutan en serie para que
    // los tiempos y los errores sean deterministas.
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
