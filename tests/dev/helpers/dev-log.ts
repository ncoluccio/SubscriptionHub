/**
 * Comprobación del modo dev (`npm run test:dev`): rutas y detección de los errores e
 * insights que `next dev` solo muestra en desarrollo (overlay, log del servidor y consola
 * del navegador), como la validación de navegación instantánea de Cache Components
 * («Instant», `blocking-prerender-dynamic`), que el build de producción de los E2E no
 * registra (issue #9).
 *
 * Módulo puro (solo `node:path`): lo usan la configuración de Playwright de dev, el
 * servidor, el teardown, la spec y sus tests unitarios.
 */
import path from "node:path";

import { findServerErrors } from "../../e2e/helpers/server-log";

/** Log de `next dev` durante la comprobación (ignorado por git). */
export const DEV_SERVER_LOG_PATH = path.resolve(process.cwd(), "test-logs", "dev-server.log");

/** Variable con la que la configuración de Playwright indica al servidor la ruta del log. */
export const DEV_SERVER_LOG_ENV = "DEV_CHECK_SERVER_LOG";

/**
 * Directorio de compilación propio del `next dev` de la comprobación (lo lee
 * `next.config.ts`), para no compartir `.next/dev` ni su bloqueo con un `npm run dev`
 * en marcha. Está dentro de `.next/`, ya ignorado por git, ESLint y Prettier.
 */
export const DEV_CHECK_DIST_DIR = ".next/dev-check";

/**
 * `next dev` reescribe `next-env.d.ts` (ignorado por git) para apuntar a los tipos de su
 * directorio de compilación. El servidor de la comprobación guarda aquí el original y el
 * teardown lo restaura, para no alterar el del `npm run dev` del desarrollador.
 */
export const NEXT_ENV_BACKUP_PATH = path.resolve(process.cwd(), "test-logs", "next-env.d.ts.dev-check-backup");

/**
 * Insights de Next.js en modo dev: la validación de navegación instantánea («Error Type:
 * Instant» en el overlay) enlaza siempre a una página de `nextjs.org/docs/messages/`
 * (p. ej. `blocking-prerender-dynamic`).
 */
const NEXT_INSIGHT = /blocking-prerender-dynamic|\bInstant\b|nextjs\.org\/docs\/messages\//;

/** ¿El texto contiene un insight o aviso de validación de Next.js? */
export function isNextInsight(text: string): boolean {
  return NEXT_INSIGHT.test(text);
}

/** Códigos de color ANSI (Playwright fuerza el color en la salida del servidor). */
const ANSI_ESCAPE = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, "g");

/** Texto sin códigos de color ANSI. */
export function stripAnsi(text: string): string {
  return text.replace(ANSI_ESCAPE, "");
}

/**
 * Errores del log de `next dev` (sin códigos de color): los mismos que en el log de producción
 * (`findServerErrors`: `⨯`, `Error:`, errores no capturados…, sin los avisos esperados)
 * más cualquier línea con un insight de Next.js, aunque no lleve la palabra `Error`.
 */
export function findDevServerErrors(rawLog: string): string[] {
  const log = stripAnsi(rawLog);
  const errors = new Set(findServerErrors(log));
  return log
    .split(/\r?\n/)
    .map((line) => line.trimEnd())
    .filter((line) => errors.has(line) || isNextInsight(line));
}

/**
 * `console.error` del navegador esperados que no son fallos de la app (H12, issue #7).
 * Lista cerrada y explícita, con el mismo diseño que `EXPECTED_WARNINGS` de
 * `tests/e2e/helpers/server-log.ts`: cada entrada es una expresión anclada al texto
 * exacto del mensaje y se justifica aquí. Hoy está **vacía**: ningún recorrido de
 * `dev-validation.spec.ts` produce ruido legítimo (p. ej. un «Failed to load resource»
 * sigue siendo un fallo). Solo se añade una entrada cuando un mensaje concreto sea ruido
 * comprobado y no un síntoma de un error de la app.
 */
export const EXPECTED_BROWSER_CONSOLE_ERRORS: readonly RegExp[] = [];

/**
 * ¿Un mensaje de la consola del navegador indica un problema? Todo `console.error` (Next
 * envía ahí los errores del overlay de desarrollo, incluida la validación «Instant») salvo
 * los de la lista cerrada `expected`, y cualquier mensaje con un insight de Next.js, sea
 * del tipo que sea (la lista nunca excusa un insight).
 */
export function isBrowserConsoleIssue(
  type: string,
  text: string,
  expected: readonly RegExp[] = EXPECTED_BROWSER_CONSOLE_ERRORS,
): boolean {
  if (isNextInsight(text)) return true;
  return type === "error" && !expected.some((pattern) => pattern.test(text));
}
