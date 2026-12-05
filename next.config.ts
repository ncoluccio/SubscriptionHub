import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER, PHASE_PRODUCTION_BUILD } from "next/constants";

import { PRODUCTION_ENV_VALIDATED_MESSAGE, assertProductionEnv } from "./src/lib/production-env";
import { buildSecurityHeaders } from "./src/lib/security-headers";

/**
 * Comprobación del modo dev (`npm run test:dev`, tests/dev/): arranca un segundo `next dev`
 * con su propio directorio de compilación para no compartir `.next/dev` (ni su bloqueo)
 * con un `npm run dev` que esté en marcha. `next dev` reescribe el tsconfig con los tipos
 * de su directorio; por eso usa un tsconfig propio, generado dentro de ese directorio (que
 * extiende el del proyecto), y el `tsconfig.json` versionado no cambia. Sin la variable
 * (desarrollo, build y CI), la configuración es la de siempre: `.next` y `tsconfig.json`.
 */
const devCheckDistDir = process.env.DEV_CHECK_DIST_DIR?.trim();

/**
 * Cabeceras de seguridad (etapa 9, QA-004, ARCHITECTURE §14.1) en todas las rutas y sin
 * `X-Powered-By` (QA-005). La URL de Supabase se lee al cargar la configuración (build o dev),
 * cuando Next ya ha cargado los archivos `.env*` del entorno.
 */
export default function config(phase: string): NextConfig {
  // Build de producción en Vercel (`VERCEL_ENV=production`): las tres variables de la app deben
  // existir y ser válidas, o el build se detiene con un mensaje claro (etapa 10, ARCHITECTURE §7.1).
  // En desarrollo, CI, E2E y vistas previas no se comprueba nada. Si pasa, el log del build
  // lo confirma con una línea sin valores (docs/PRODUCTION_CHECKLIST.md §2).
  if (phase === PHASE_PRODUCTION_BUILD) {
    const envCheck = assertProductionEnv({
      VERCEL_ENV: process.env.VERCEL_ENV,
      NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
      NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
    });
    if (envCheck === "validated") console.info(PRODUCTION_ENV_VALIDATED_MESSAGE);
  }

  const securityHeaders = buildSecurityHeaders({
    supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
    isDev: phase === PHASE_DEVELOPMENT_SERVER,
  });

  return {
    ...(devCheckDistDir ? { distDir: devCheckDistDir, typescript: { tsconfigPath: "tsconfig.dev-check.json" } } : {}),
    poweredByHeader: false,
    cacheComponents: true,
    partialPrefetching: true,
    async headers() {
      return [{ source: "/:path*", headers: securityHeaders }];
    },
    turbopack: {
      rules: {
        "*.css": {
          loaders: ["@tailwindcss/turbopack"],
          as: "*.css",
        },
      },
    },
  };
}
