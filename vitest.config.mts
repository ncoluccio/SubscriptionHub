import { defineConfig } from "vitest/config";

// Pruebas unitarias: sin red, sin credenciales y sin cargar archivos .env.
export default defineConfig({
  envDir: false,
  resolve: { tsconfigPaths: true },
  test: {
    environment: "node",
    include: ["tests/unit/**/*.test.{ts,tsx}"],
    coverage: {
      provider: "v8",
      // La cobertura obligatoria se mide sobre la lógica de dominio (TESTING_GUIDELINES §2).
      include: ["src/lib/domain/**/*.{ts,tsx}"],
      reporter: ["text", "html"],
      thresholds: { lines: 90 },
    },
  },
});
