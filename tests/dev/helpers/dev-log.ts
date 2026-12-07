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

/** `console.error` esperado: texto exacto y URL de origen en la que se admite. */
export interface ExpectedConsoleError {
  /** Expresión anclada al texto exacto del mensaje. */
  message: RegExp;
  /** Expresión anclada a la URL de origen del mensaje (solo se excusa ahí). */
  url: RegExp;
  /** Por qué no es un fallo de la app (referencia comprobable). */
  reason: string;
}

/**
 * `console.error` del navegador esperados en TODO el recorrido (H12, issue #7). Lista cerrada
 * y explícita, con el mismo diseño que `EXPECTED_WARNINGS` de `tests/e2e/helpers/server-log.ts`:
 * cada entrada exige el texto exacto del mensaje (expresión anclada) Y la URL de origen, y se
 * justifica aquí. Hoy está **vacía**: ningún mensaje se excusa de forma global. El 404 del
 * documento de las páginas «no encontrado» solo se admite en los tests que las visitan a
 * propósito y para la URL exacta visitada (`notFoundDocumentError`, issue #23).
 */
export const EXPECTED_BROWSER_CONSOLE_ERRORS: readonly ExpectedConsoleError[] = [];

/** Texto exacto con el que Chrome registra un documento que responde 404. */
const DOCUMENT_404_MESSAGE = /^Failed to load resource: the server responded with a status of 404 \(Not Found\)$/;

/** Expresión anclada que solo coincide con `text` literal. */
function exactly(text: string): RegExp {
  return new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")}$`);
}

/**
 * Excepción del 404 del documento para UNA página «no encontrado» visitada a propósito
 * (issue #23). En `next dev` no hay shell prerenderizado: el `notFound()` (de un detalle o de
 * una ruta inexistente) llega antes de enviar la respuesta y Next responde con su documento de
 * recuperación (`<html id="__next_error__">`, `getErrorRSCPayload` en
 * `next/dist/server/app-render/app-render.js`) y el estado correcto, HTTP 404. Chrome registra
 * todo documento 4xx en la consola («Failed to load resource»), con la URL de la propia página
 * como origen. En producción los detalles responden 200 + `noindex` (ARCHITECTURE §11.8).
 *
 * Solo coincide con esa URL exacta (sin query ni fragmento): el 404 de cualquier otro recurso
 * o de otra página (p. ej. el detalle de una id válida) sigue siendo un fallo. La activa el
 * fixture `consoleWatch.expectNotFoundDocument(path)` de `dev-validation.spec.ts`.
 */
export function notFoundDocumentError(pageUrl: string): ExpectedConsoleError {
  const url = new URL(pageUrl);
  if (url.search || url.hash)
    throw new Error(`La URL de una página «no encontrado» no lleva query ni fragmento: ${pageUrl}`);
  return {
    message: DOCUMENT_404_MESSAGE,
    url: exactly(url.href),
    reason: `Documento HTTP 404 de la página «no encontrado» ${url.pathname} en next dev (issue #23)`,
  };
}

/**
 * ¿Un mensaje de la consola del navegador indica un problema? Todo `console.error` (Next
 * envía ahí los errores del overlay de desarrollo, incluida la validación «Instant») salvo
 * los de la lista cerrada `expected` (texto exacto y URL de origen), y cualquier mensaje con
 * un insight de Next.js, sea del tipo que sea (la lista nunca excusa un insight). `url` es la
 * URL de origen del mensaje (`ConsoleMessage.location().url` en Playwright); sin ella no se
 * excusa nada.
 */
export function isBrowserConsoleIssue(
  type: string,
  text: string,
  url = "",
  expected: readonly ExpectedConsoleError[] = EXPECTED_BROWSER_CONSOLE_ERRORS,
): boolean {
  if (isNextInsight(text)) return true;
  return type === "error" && !expected.some((entry) => entry.message.test(text) && entry.url.test(url));
}
