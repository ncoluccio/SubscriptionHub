/**
 * Log del servidor de la app durante los E2E (`next start`), para comprobar al final
 * de la suite que no ha registrado errores (Playwright no expone el stdout/stderr del
 * `webServer` a los tests). `tests/e2e/web-server.mts` arranca el servidor y copia su
 * salida aquí; `tests/e2e/global-teardown.ts` lo revisa y hace fallar la ejecución si
 * encuentra errores (p. ej. el de E/S síncrona de Cache Components, H2 etapa 3).
 *
 * Módulo puro (solo `node:path`): lo usan la configuración de Playwright, el teardown
 * y sus tests unitarios.
 */
import path from "node:path";

/** Ruta del log (ignorada por git). */
export const SERVER_LOG_PATH = path.resolve(process.cwd(), "test-logs", "e2e-server.log");

/** Variable con la que la configuración de Playwright indica la ruta al servidor. */
export const SERVER_LOG_ENV = "E2E_SERVER_LOG";

/**
 * Ruta del log si los E2E arrancan el servidor local (destino localhost), o `null` si
 * se ejecutan contra una URL remota (p. ej. smoke de producción, etapa 10).
 */
export function getServerLogPath(baseURL: string): string | null {
  const { hostname } = new URL(baseURL);
  return hostname === "localhost" || hostname === "127.0.0.1" ? SERVER_LOG_PATH : null;
}

/**
 * Líneas del log que indican un error del servidor: las que Next.js marca con `⨯`, las
 * que contienen un error de JavaScript (`Error:`, `TypeError:`, `[Error`, …) y las de
 * errores no capturados. Los avisos (`⚠`) no cuentan.
 */
const ERROR_LINE = /⨯|\b[A-Za-z]*Error\b(?=[:\s\]]|$)|unhandledRejection|uncaughtException/;

/**
 * Avisos esperados (`console.warn` de librerías) que incluyen la palabra `Error` pero no
 * son fallos del servidor. Lista cerrada y explícita:
 *
 * - @supabase/ssr avisa al recibir una cookie de sesión que no se puede decodificar y
 *   la trata como ausente (sin sesión). Lo provocan a propósito los E2E que envían
 *   cookies manipuladas (`auth-session.spec.ts`).
 * - El registro avisa cuando neutraliza un 429 de Supabase Auth (H9, issue #7;
 *   `getRegisterRateLimitWarning`). Lo provoca a propósito el E2E que repite el registro
 *   de una cuenta pendiente de confirmar dentro de `max_frequency` (`testing-regressions.spec.ts`,
 *   `over_email_send_rate_limit`). No contiene la palabra `Error` (no cuenta como fallo
 *   aunque no estuviera aquí): se lista solo para contarlo aparte. Otros códigos de
 *   límite no se esperan en la suite y no se listan.
 */
const EXPECTED_WARNINGS = [
  /^@supabase\/ssr: could not base64url-decode chunked cookie value, treating as absent\./,
  /^\[auth\] Registro limitado por Supabase Auth \(429\); se muestra la respuesta neutra\. Código: over_email_send_rate_limit$/,
];

function isExpectedWarning(line: string): boolean {
  return EXPECTED_WARNINGS.some((pattern) => pattern.test(line));
}

/** Errores del servidor en el log (sin los avisos esperados). */
export function findServerErrors(log: string): string[] {
  return log
    .split(/\r?\n/)
    .map((line) => line.trimEnd())
    .filter((line) => ERROR_LINE.test(line) && !isExpectedWarning(line));
}

/** Avisos esperados presentes en el log (se informan, no hacen fallar la suite). */
export function findExpectedWarnings(log: string): string[] {
  return log
    .split(/\r?\n/)
    .map((line) => line.trimEnd())
    .filter(isExpectedWarning);
}
