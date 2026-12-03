/**
 * Regresión de Testing (issue #14): el valor por defecto de `E2E_BASE_URL` (y su puerto)
 * se define solo en tests/helpers/test-env.ts. Los consumidores lo obtienen con
 * `resolveE2EBaseUrl`/`DEFAULT_E2E_PORT` y no repiten el literal: si una copia cambiara,
 * `rebaseAuthLink` o el teardown podrían apuntar a otro servidor que el de Playwright.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { afterEach, describe, expect, it, vi } from "vitest";

import { DEFAULT_E2E_BASE_URL, DEFAULT_E2E_PORT, resolveE2EBaseUrl } from "../helpers/test-env";

const ROOT = join(__dirname, "..", "..");
const read = (file: string) => readFileSync(join(ROOT, file), "utf8");

/** Elimina los comentarios para no confundir documentación con código. */
function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
}

const CONSUMERS = ["playwright.config.ts", "tests/e2e/global-teardown.ts", "tests/e2e/helpers/auth.ts"];

describe("valor por defecto de E2E_BASE_URL: una sola definición", () => {
  it("test-env.ts contiene la única definición del literal", () => {
    const source = stripComments(read("tests/helpers/test-env.ts"));
    expect(source.split(`"${DEFAULT_E2E_BASE_URL}"`).length - 1).toBe(1);
  });

  it.each(CONSUMERS)("%s usa resolveE2EBaseUrl y no repite el valor por defecto", (file) => {
    const source = stripComments(read(file));
    expect(source).toContain("resolveE2EBaseUrl(");
    expect(source).not.toContain(DEFAULT_E2E_BASE_URL);
    expect(source).not.toMatch(/E2E_BASE_URL\?\.trim\(\)/);
    expect(source).not.toContain(`"${DEFAULT_E2E_PORT}"`);
  });

  it("web-server.mts no tiene puerto por defecto propio", () => {
    const source = stripComments(read("tests/e2e/web-server.mts"));
    expect(source).not.toContain(`"${DEFAULT_E2E_PORT}"`);
    expect(source).not.toContain(DEFAULT_E2E_BASE_URL);
  });
});

describe("playwright.config.ts: el servidor E2E siempre recibe el puerto de baseURL", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  // `.env.test.local` (si existe) prevalece sobre el entorno al cargar el config: el
  // invariante se comprueba contra la baseURL resultante, no contra un puerto fijo.
  it.each([
    ["definida con puerto", "http://localhost:3201"],
    ["vacía (valor por defecto)", ""],
    ["sin definir (valor por defecto)", undefined],
  ])("E2E_BASE_URL %s", async (_caso, value) => {
    vi.stubEnv("E2E_BASE_URL", value);
    vi.resetModules();
    const { default: config } = await import("../../playwright.config");
    const baseURL = String(config.use?.baseURL);
    expect(baseURL).toBe(resolveE2EBaseUrl(process.env));
    const port = new URL(baseURL).port;
    expect(port).not.toBe("");
    const webServer = Array.isArray(config.webServer) ? config.webServer[0] : config.webServer;
    expect(webServer?.command).toBe(`node tests/e2e/web-server.mts ${port}`);
  });

  it("sin E2E_BASE_URL en ningún sitio, el servidor arranca en DEFAULT_E2E_PORT", () => {
    expect(new URL(resolveE2EBaseUrl({})).port).toBe(DEFAULT_E2E_PORT);
  });
});
