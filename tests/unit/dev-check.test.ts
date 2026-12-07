/**
 * Comprobación del modo dev (issue #9): detección de errores e insights de Next.js en el
 * log de `next dev` y en la consola del navegador, configuración de Playwright de dev y
 * directorio de compilación propio de `next.config.ts`.
 */
import { PHASE_DEVELOPMENT_SERVER, PHASE_PRODUCTION_BUILD } from "next/constants";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  DEV_CHECK_DIST_DIR,
  EXPECTED_BROWSER_CONSOLE_ERRORS,
  findDevServerErrors,
  isBrowserConsoleIssue,
  isNextInsight,
  notFoundDocumentError,
  stripAnsi,
} from "../dev/helpers/dev-log";

const ESC = String.fromCharCode(27);

/** Salida real de `next dev` 16.4.6 ante una página privada sin `instant = false`. */
const INSTANT_INSIGHT_LOG = [
  "▲ Next.js 16.4.6 (Turbopack)",
  "✓ Ready in 633ms",
  " GET /dashboard 200 in 957ms (next.js: 850ms, proxy.ts: 15ms, application-code: 92ms)",
  'Error: Route "/dashboard": Next.js encountered uncached data during prerendering or a navigation.',
  "",
  "`fetch(...)` or `connection()` accessed outside of `<Suspense>` prevents the route from being prerendered or the navigation from being instant, leading to a slower user experience.",
  "",
  "Ways to fix this:",
  "  - [stream] Provide a placeholder with `<Suspense fallback={...}>` around the data access",
  "  - [block] Set `export const instant = false` to allow a blocking route",
  "",
  "Learn more: https://nextjs.org/docs/messages/blocking-prerender-dynamic",
  "    at requireUser (src\\features\\auth\\session.ts:37:22)",
].join("\r\n");

describe("findDevServerErrors (log de next dev)", () => {
  it("detecta el insight «Instant» de una página privada (issue #9)", () => {
    expect(findDevServerErrors(INSTANT_INSIGHT_LOG)).toEqual([
      'Error: Route "/dashboard": Next.js encountered uncached data during prerendering or a navigation.',
      "Learn more: https://nextjs.org/docs/messages/blocking-prerender-dynamic",
    ]);
  });

  it("detecta un insight aunque la línea no contenga la palabra Error", () => {
    expect(findDevServerErrors("Error Type: Instant\n")).toEqual(["Error Type: Instant"]);
    expect(findDevServerErrors("Insight Type: Instant\n")).toEqual(["Insight Type: Instant"]);
    expect(findDevServerErrors("ver https://nextjs.org/docs/messages/sync-dynamic-apis\n")).toEqual([
      "ver https://nextjs.org/docs/messages/sync-dynamic-apis",
    ]);
  });

  it("mantiene los errores del log de producción (⨯, errores de JavaScript)", () => {
    expect(findDevServerErrors(" ⨯ Error: fallo al renderizar\nTypeError: x is undefined\n")).toEqual([
      " ⨯ Error: fallo al renderizar",
      "TypeError: x is undefined",
    ]);
  });

  it("ignora los códigos de color ANSI de la salida del servidor", () => {
    const colored = `${ESC}[31m⨯${ESC}[39m Error: fallo\n GET /login ${ESC}[32m200${ESC}[39m in 5ms\n`;
    expect(findDevServerErrors(colored)).toEqual(["⨯ Error: fallo"]);
    expect(stripAnsi(`${ESC}[90m40 |${ESC}[0m }`)).toBe("40 | }");
  });

  it("no cuenta un log limpio (peticiones, avisos ⚠ y avisos esperados)", () => {
    const log = [
      "▲ Next.js 16.4.6 (Turbopack)",
      "- Cache Components enabled",
      "- Partial Prefetching enabled",
      " GET /dashboard 200 in 93ms (next.js: 9ms, proxy.ts: 16ms, application-code: 69ms)",
      " POST /auth/signout 303 in 991ms",
      "⚠ aviso sin importancia",
      "@supabase/ssr: could not base64url-decode chunked cookie value, treating as absent.",
    ].join("\n");
    expect(findDevServerErrors(log)).toEqual([]);
  });
});

describe("isBrowserConsoleIssue / isNextInsight (consola del navegador)", () => {
  it("cuenta cualquier console.error", () => {
    expect(isBrowserConsoleIssue("error", 'Error: Route "/payments": Next.js encountered uncached data')).toBe(true);
    expect(isBrowserConsoleIssue("error", "Failed to load resource")).toBe(true);
  });

  it("cuenta un insight de Next.js aunque llegue como aviso o informativo", () => {
    expect(
      isBrowserConsoleIssue("warning", "Learn more: https://nextjs.org/docs/messages/blocking-prerender-dynamic"),
    ).toBe(true);
    expect(isNextInsight("Error Type: Instant")).toBe(true);
  });

  it("no cuenta los mensajes informativos habituales del modo dev", () => {
    expect(isBrowserConsoleIssue("log", "[HMR] connected")).toBe(false);
    expect(isBrowserConsoleIssue("log", "[Fast Refresh] done in 157ms")).toBe(false);
    expect(isBrowserConsoleIssue("info", "Download the React DevTools for a better development experience")).toBe(
      false,
    );
    expect(isNextInsight("la navegación es instantánea")).toBe(false);
  });
});

// Regresión H12 (issue #7): lista cerrada de console.error esperados, sin relajar la
// detección (todo console.error no listado sigue siendo un fallo). Desde la issue #23 cada
// entrada exige además la URL de origen del mensaje.
describe("isBrowserConsoleIssue: lista cerrada de excepciones (H12, issue #23)", () => {
  const NOISE = [
    {
      message: /^Ruido legítimo comprobado: recurso opcional no disponible$/,
      url: /^http:\/\/localhost:3100\/ruta-concreta$/,
      reason: "prueba",
    },
  ];
  const NOISE_TEXT = "Ruido legítimo comprobado: recurso opcional no disponible";
  const NOISE_URL = "http://localhost:3100/ruta-concreta";

  it("un console.error que coincide exactamente con el texto y la URL de una entrada no cuenta", () => {
    expect(isBrowserConsoleIssue("error", NOISE_TEXT, NOISE_URL, NOISE)).toBe(false);
  });

  it("el mismo texto con otra URL de origen, o sin URL, sigue contando", () => {
    expect(isBrowserConsoleIssue("error", NOISE_TEXT, "http://localhost:3100/otra-ruta", NOISE)).toBe(true);
    expect(isBrowserConsoleIssue("error", NOISE_TEXT, "http://localhost:3100/ruta-concreta?x=1", NOISE)).toBe(true);
    expect(isBrowserConsoleIssue("error", NOISE_TEXT, "", NOISE)).toBe(true);
    expect(isBrowserConsoleIssue("error", NOISE_TEXT, undefined, NOISE)).toBe(true);
  });

  it("cualquier console.error no listado sigue contando, aunque se parezca a una entrada", () => {
    expect(isBrowserConsoleIssue("error", "Failed to load resource", NOISE_URL, NOISE)).toBe(true);
    expect(isBrowserConsoleIssue("error", `${NOISE_TEXT} y algo más`, NOISE_URL, NOISE)).toBe(true);
    expect(isBrowserConsoleIssue("error", `Antes. ${NOISE_TEXT}`, NOISE_URL, NOISE)).toBe(true);
  });

  it("la lista nunca excusa un insight de Next.js", () => {
    const insightNoise = [{ message: /blocking-prerender-dynamic/, url: /.*/, reason: "prueba" }];

    expect(
      isBrowserConsoleIssue(
        "error",
        "Learn more: https://nextjs.org/docs/messages/blocking-prerender-dynamic",
        NOISE_URL,
        insightNoise,
      ),
    ).toBe(true);
    expect(isBrowserConsoleIssue("warning", "Error Type: Instant", NOISE_URL, insightNoise)).toBe(true);
  });

  it("la lista solo afecta a console.error: los demás tipos sin insight no cuentan", () => {
    expect(isBrowserConsoleIssue("warning", NOISE_TEXT, "", NOISE)).toBe(false);
  });
});

// Issue #23 (H2 de la iteración 1): ningún 404 se excusa de forma global; el del documento de
// una página «no encontrado» solo para la URL exacta que un test visita a propósito.
describe("404 del documento de una página «no encontrado» (issue #23)", () => {
  const DOCUMENT_404 = "Failed to load resource: the server responded with a status of 404 (Not Found)";
  const UUID = "00000000-0000-4000-8000-000000000000";
  const DETAIL = `http://localhost:3100/subscriptions/${UUID}`;

  it("la lista global está vacía: sin excepción del test, el 404 de un documento cuenta", () => {
    expect(EXPECTED_BROWSER_CONSOLE_ERRORS).toEqual([]);
    expect(isBrowserConsoleIssue("error", DOCUMENT_404, DETAIL)).toBe(true);
    expect(isBrowserConsoleIssue("error", DOCUMENT_404, "http://localhost:3100/ruta-que-no-existe")).toBe(true);
  });

  it.each([DETAIL, `http://localhost:3100/payments/${UUID}`, "http://localhost:3100/ruta-que-no-existe"])(
    "con la excepción de %s, solo se excusa el 404 de ese documento",
    (url) => {
      expect(isBrowserConsoleIssue("error", DOCUMENT_404, url, [notFoundDocumentError(url)])).toBe(false);
    },
  );

  it.each([
    "",
    `http://localhost:3100/subscriptions/${UUID.replace(/0$/, "1")}`,
    "http://localhost:3100/subscriptions",
    `http://localhost:3100/subscriptions/${UUID}?_rsc=abc`,
    `http://localhost:3100/subscriptions/${UUID}/extra`,
    `http://localhost:3101/subscriptions/${UUID}`,
    "http://localhost:3100/favicon.ico",
    "http://localhost:3100/_next/static/chunks/app.js",
  ])("la excepción de un detalle no excusa el mismo 404 con otro origen: «%s»", (url) => {
    expect(isBrowserConsoleIssue("error", DOCUMENT_404, url, [notFoundDocumentError(DETAIL)])).toBe(true);
  });

  it("no excusa otros estados, otros mensajes, el aviso de React del script ni un insight", () => {
    const expected = [notFoundDocumentError(DETAIL)];

    expect(
      isBrowserConsoleIssue(
        "error",
        "Failed to load resource: the server responded with a status of 500 (Internal Server Error)",
        DETAIL,
        expected,
      ),
    ).toBe(true);
    expect(
      isBrowserConsoleIssue(
        "error",
        "Failed to load resource: the server responded with a status of 404",
        DETAIL,
        expected,
      ),
    ).toBe(true);
    expect(
      isBrowserConsoleIssue(
        "error",
        "Encountered a script tag while rendering React component. Scripts inside React components are never executed when rendering on the client.",
        DETAIL,
        expected,
      ),
    ).toBe(true);
    expect(isBrowserConsoleIssue("warning", "Error Type: Instant", DETAIL, expected)).toBe(true);
  });

  it("la URL se toma literal (los caracteres especiales no actúan como expresión regular)", () => {
    const url = "http://localhost:3100/payments/a.b";
    const expected = [notFoundDocumentError(url)];

    expect(isBrowserConsoleIssue("error", DOCUMENT_404, url, expected)).toBe(false);
    expect(isBrowserConsoleIssue("error", DOCUMENT_404, "http://localhost:3100/payments/aXb", expected)).toBe(true);
  });

  it("rechaza una URL con query o fragmento y explica el motivo", () => {
    expect(() => notFoundDocumentError(`${DETAIL}?x=1`)).toThrow(/query ni fragmento/);
    expect(() => notFoundDocumentError(`${DETAIL}#a`)).toThrow(/query ni fragmento/);
  });

  it("cada excepción se justifica con la issue", () => {
    expect(notFoundDocumentError(DETAIL).reason).toMatch(/issue #23/);
  });
});

describe("playwright.dev.config.ts: servidor de la comprobación dev", () => {
  it("arranca next dev con NODE_ENV=test, en otro puerto y con su propio directorio de compilación", async () => {
    const { default: config } = await import("../../playwright.dev.config");
    const webServer = Array.isArray(config.webServer) ? config.webServer[0] : config.webServer;

    expect(config.testDir).toBe("./tests/dev");
    expect(config.retries).toBe(0);
    expect(webServer?.command).toMatch(/^node tests\/dev\/dev-server\.mts \d+$/);
    expect(webServer?.reuseExistingServer).toBe(false);
    expect(webServer?.env?.NODE_ENV).toBe("test");
    expect(webServer?.env?.DEV_CHECK_DIST_DIR).toBe(DEV_CHECK_DIST_DIR);
    expect(webServer?.env).toHaveProperty("NEXT_PUBLIC_SUPABASE_URL");
    expect(webServer?.env).toHaveProperty("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY");
    expect(new URL(config.use?.baseURL ?? "").port).not.toBe("3000");
  });
});

describe("next.config.ts: directorio de compilación de la comprobación dev", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("sin DEV_CHECK_DIST_DIR usa la configuración por defecto (.next y tsconfig.json)", async () => {
    vi.stubEnv("DEV_CHECK_DIST_DIR", "");
    vi.resetModules();
    const { default: buildConfig } = await import("../../next.config");
    const config = buildConfig(PHASE_PRODUCTION_BUILD);
    expect(config.distDir).toBeUndefined();
    expect(config.typescript).toBeUndefined();
    expect(config.cacheComponents).toBe(true);
  });

  it("con DEV_CHECK_DIST_DIR usa ese directorio y el tsconfig propio de la comprobación", async () => {
    vi.stubEnv("DEV_CHECK_DIST_DIR", DEV_CHECK_DIST_DIR);
    vi.resetModules();
    const { default: buildConfig } = await import("../../next.config");
    const config = buildConfig(PHASE_DEVELOPMENT_SERVER);
    expect(config.distDir).toBe(DEV_CHECK_DIST_DIR);
    expect(config.typescript?.tsconfigPath).toBe("tsconfig.dev-check.json");
    expect(config.cacheComponents).toBe(true);
  });
});
