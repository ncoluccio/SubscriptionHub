import type { NextConfig } from "next";

/**
 * Comprobación del modo dev (`npm run test:dev`, tests/dev/): arranca un segundo `next dev`
 * con su propio directorio de compilación para no compartir `.next/dev` (ni su bloqueo)
 * con un `npm run dev` que esté en marcha. `next dev` reescribe el tsconfig con los tipos
 * de su directorio; por eso usa un tsconfig propio, generado dentro de ese directorio (que
 * extiende el del proyecto), y el `tsconfig.json` versionado no cambia. Sin la variable
 * (desarrollo, build y CI), la configuración es la de siempre: `.next` y `tsconfig.json`.
 */
const devCheckDistDir = process.env.DEV_CHECK_DIST_DIR?.trim();

const nextConfig: NextConfig = {
  ...(devCheckDistDir ? { distDir: devCheckDistDir, typescript: { tsconfigPath: "tsconfig.dev-check.json" } } : {}),
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
