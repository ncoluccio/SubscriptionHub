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
      // La cobertura obligatoria (umbral 90 % de líneas, TESTING_GUIDELINES §2) se mide sobre la
      // lógica de dominio y los módulos puros de autenticación (esquemas, destinos de
      // redirección, traducción de errores, URL del sitio y atributos de la cookie de sesión).
      include: [
        "src/lib/domain/**/*.{ts,tsx}",
        "src/features/auth/schemas.ts",
        "src/features/auth/routes.ts",
        "src/features/auth/errors.ts",
        "src/lib/site-url.ts",
        "src/lib/supabase/cookie-options.ts",
      ],
      reporter: ["text", "html"],
      thresholds: { lines: 90 },
    },
  },
});
