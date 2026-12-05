import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";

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
