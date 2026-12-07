import path from "node:path";

import { describe, expect, it } from "vitest";

import { getRegisterRateLimitWarning } from "@/features/auth/errors";

import { SERVER_LOG_PATH, findExpectedWarnings, findServerErrors, getServerLogPath } from "../e2e/helpers/server-log";

describe("findServerErrors (log del servidor durante los E2E)", () => {
  it("detecta el error de E/S síncrona de Cache Components (H2 etapa 3)", () => {
    const log = [
      "▲ Next.js 16.4.6",
      "✓ Ready in 512ms",
      'Error: Route "/dashboard": Next.js encountered the unstable value Date.now() while prerendering.',
      "    at __loadSession (node_modules/@supabase/auth-js/dist/main/GoTrueClient.js:1:1)",
    ].join("\r\n");
    expect(findServerErrors(log)).toEqual([
      'Error: Route "/dashboard": Next.js encountered the unstable value Date.now() while prerendering.',
    ]);
  });

  it.each([
    " ⨯ Error: fallo al renderizar",
    "TypeError: Cannot read properties of undefined",
    "[Error: digest 123]",
    "AuthApiError: invalid JWT",
    "Unhandled unhandledRejection",
    "uncaughtException en el servidor",
    "Error",
  ])("cuenta como error: %j", (line) => {
    expect(findServerErrors(`▲ Next.js\n${line}\n`)).toEqual([line.trimEnd()]);
  });

  it.each([
    "▲ Next.js 16.4.6",
    "✓ Ready in 512ms",
    "⚠ aviso de configuración",
    "[configuración] NEXT_PUBLIC_SITE_URL falta o no es una URL http(s) válida en producción",
    "ErrorBoundary montado",
    "errores: 0",
    "",
  ])("no cuenta como error: %j", (line) => {
    expect(findServerErrors(line)).toEqual([]);
  });
});

describe("getServerLogPath", () => {
  it("revisa el log solo si los E2E arrancan el servidor local", () => {
    expect(getServerLogPath("http://localhost:3000")).toBe(SERVER_LOG_PATH);
    expect(getServerLogPath("http://127.0.0.1:4000")).toBe(SERVER_LOG_PATH);
    expect(getServerLogPath("https://subscriptionhub.example.com")).toBeNull();
  });

  it("el log vive en test-logs/ (ignorado por git)", () => {
    expect(path.relative(process.cwd(), SERVER_LOG_PATH)).toBe(path.join("test-logs", "e2e-server.log"));
  });
});

describe("avisos esperados", () => {
  const COOKIE_WARNING =
    "@supabase/ssr: could not base64url-decode chunked cookie value, treating as absent. Cookie chunks may have been written partially across responses. Error: Invalid UTF-8 sequence";

  it("el aviso de @supabase/ssr por una cookie manipulada no cuenta como error, pero se informa", () => {
    const log = `▲ Next.js\n${COOKIE_WARNING}\n`;
    expect(findServerErrors(log)).toEqual([]);
    expect(findExpectedWarnings(log)).toEqual([COOKIE_WARNING]);
  });

  it("la lista es cerrada: otros mensajes de @supabase/ssr con Error sí cuentan", () => {
    const line = "@supabase/ssr: otro fallo. Error: algo";
    expect(findServerErrors(line)).toEqual([line]);
    expect(findExpectedWarnings(line)).toEqual([]);
  });

  // Regresión H9 (issue #7): el aviso del registro ante un 429 que provoca a propósito el
  // E2E de la cuenta pendiente se cuenta como esperado y nunca como error.
  it("el aviso de límite del registro (over_email_send_rate_limit) es esperado y no cuenta como error", () => {
    const warning = getRegisterRateLimitWarning("over_email_send_rate_limit");
    const log = `▲ Next.js\n${warning}\n${COOKIE_WARNING}\n`;

    expect(findServerErrors(log)).toEqual([]);
    expect(findExpectedWarnings(log)).toEqual([warning, COOKIE_WARNING]);
  });

  it("el aviso de límite con otro código no se lista como esperado (ni cuenta como error)", () => {
    const warning = getRegisterRateLimitWarning("over_request_rate_limit");

    expect(findServerErrors(warning)).toEqual([]);
    expect(findExpectedWarnings(warning)).toEqual([]);
    expect(findExpectedWarnings(`${getRegisterRateLimitWarning("over_email_send_rate_limit")} extra`)).toEqual([]);
  });
});
