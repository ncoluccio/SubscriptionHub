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
      // redirección, traducción de errores, URL del sitio y atributos de la cookie de sesión),
      // la validación común de formularios y, desde la etapa 4, los módulos puros de
      // categorías (esquemas, errores, búsqueda/orden, paleta y predeterminadas) y, desde la
      // etapa 5, los de suscripciones (esquemas, errores, filtros/orden, estados y textos) y,
      // desde la etapa 6, los de pagos (esquemas, errores y filtros/orden). `src/lib/domain/`
      // incluye `payments.ts` (gasto real registrado); también `src/lib/supabase/fetch-all.ts`
      // (lectura paginada completa de listados, H1 etapa 6).
      include: [
        "src/lib/domain/**/*.{ts,tsx}",
        "src/lib/validation.ts",
        "src/lib/supabase/fetch-all.ts",
        "src/features/auth/schemas.ts",
        "src/features/auth/routes.ts",
        "src/features/auth/errors.ts",
        "src/features/categories/schemas.ts",
        "src/features/categories/errors.ts",
        "src/features/categories/filters.ts",
        "src/features/categories/colors.ts",
        "src/features/categories/defaults.ts",
        // Etapa 5: módulos puros de suscripciones.
        "src/features/subscriptions/schemas.ts",
        "src/features/subscriptions/errors.ts",
        "src/features/subscriptions/filters.ts",
        "src/features/subscriptions/status.ts",
        "src/features/subscriptions/labels.ts",
        "src/features/subscriptions/latest.ts",
        // Etapa 6: módulos puros de pagos.
        "src/features/payments/schemas.ts",
        "src/features/payments/errors.ts",
        "src/features/payments/filters.ts",
        // Etapa 7: módulos puros del dashboard (textos y modelo de presentación); los cálculos
        // están en `src/lib/domain/dashboard.ts`.
        "src/features/dashboard/labels.ts",
        "src/features/dashboard/model.ts",
        // Etapa 8: notificaciones (normalización, mensaje genérico, ids sin duplicados) y llamadas a
        // Server Actions sin respuesta.
        "src/lib/feedback.ts",
        "src/lib/call-action.ts",
        "src/lib/site-url.ts",
        "src/lib/supabase/cookie-options.ts",
        // Etapa 9: cabeceras de seguridad (CSP y demás) que aplica next.config.ts.
        "src/lib/security-headers.ts",
        // Etapa 10: variables del build de producción de Vercel que comprueba next.config.ts.
        "src/lib/production-env.ts",
        // Etapa 12: modo demo (textos, nombre visible y traducción de errores).
        "src/features/demo/messages.ts",
      ],
      reporter: ["text", "html"],
      // Umbral global (todos los archivos incluidos) y, además, por módulo (QA-010, RNF-05): la
      // lógica de dominio debe cubrir por sí sola el 90 % de líneas, aunque el resto lo compense.
      thresholds: {
        lines: 90,
        "src/lib/domain/**": { lines: 90 },
      },
    },
  },
});
