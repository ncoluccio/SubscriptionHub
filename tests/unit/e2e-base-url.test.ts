/**
 * Servidor de los E2E (issue #14): una sola definición del valor por defecto de
 * `E2E_BASE_URL`, compartida por playwright.config.ts, el teardown y los helpers de
 * autenticación. Issue #17 (H1): un destino local exige puerto explícito.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { DEFAULT_E2E_BASE_URL, DEFAULT_E2E_PORT, requireLocalE2EPort, resolveE2EBaseUrl } from "../helpers/test-env";

/**
 * Carga playwright.config.ts aislado de `.env.test.local`: `loadTestEnvFile` no carga nada
 * (el resto de tests/helpers/test-env es el real), así que estos tests se ejecutan siempre,
 * defina o no `.env.test.local` E2E_BASE_URL.
 */
async function loadIsolatedConfig() {
  vi.resetModules();
  vi.doMock("../helpers/test-env", async (importOriginal) => {
    const actual = await importOriginal<typeof import("../helpers/test-env")>();
    return { ...actual, loadTestEnvFile: () => null };
  });
  const { default: config } = await import("../../playwright.config");
  return config;
}

describe("resolveE2EBaseUrl", () => {
  it("usa E2E_BASE_URL cuando está definida", () => {
    expect(resolveE2EBaseUrl({ E2E_BASE_URL: "http://localhost:3201" })).toBe("http://localhost:3201");
  });

  it("recorta los espacios de los extremos", () => {
    expect(resolveE2EBaseUrl({ E2E_BASE_URL: "  http://127.0.0.1:3201 \n" })).toBe("http://127.0.0.1:3201");
  });

  it.each([
    ["sin definir", undefined],
    ["vacía", ""],
    ["solo espacios", "   \t "],
  ])("aplica el valor por defecto si E2E_BASE_URL está %s", (_caso, value) => {
    expect(resolveE2EBaseUrl({ E2E_BASE_URL: value })).toBe(DEFAULT_E2E_BASE_URL);
  });

  it("aplica el valor por defecto si el entorno no tiene E2E_BASE_URL", () => {
    expect(resolveE2EBaseUrl({})).toBe(DEFAULT_E2E_BASE_URL);
  });

  it("lee process.env por defecto", () => {
    const expected = process.env.E2E_BASE_URL?.trim() || DEFAULT_E2E_BASE_URL;
    expect(resolveE2EBaseUrl()).toBe(expected);
  });
});

describe("valor por defecto del servidor de los E2E", () => {
  it("es una URL local con puerto explícito y DEFAULT_E2E_PORT se deriva de ella", () => {
    const url = new URL(DEFAULT_E2E_BASE_URL);
    expect(url.hostname).toBe("localhost");
    expect(url.port).not.toBe("");
    expect(DEFAULT_E2E_PORT).toBe(url.port);
  });

  it("playwright.config.ts usa el mismo servidor que resolveE2EBaseUrl", async () => {
    const { default: config } = await import("../../playwright.config");
    expect(config.use?.baseURL).toBe(resolveE2EBaseUrl(process.env));
  });
});

describe("requireLocalE2EPort (issue #17, H1)", () => {
  it.each([
    ["http://localhost:3201", "3201"],
    ["http://127.0.0.1:3201/", "3201"],
    [DEFAULT_E2E_BASE_URL, DEFAULT_E2E_PORT],
  ])("devuelve el puerto explícito de %s", (url, port) => {
    expect(requireLocalE2EPort(url)).toBe(port);
  });

  it.each(["http://localhost", "http://127.0.0.1/", "http://localhost:80", "https://localhost:443"])(
    "rechaza %s (sin puerto explícito o con el predeterminado) con un mensaje claro",
    (url) => {
      expect(() => requireLocalE2EPort(url)).toThrow(/E2E_BASE_URL apunta a un servidor local sin puerto explícito/);
      expect(() => requireLocalE2EPort(url)).toThrow("E2E_BASE_URL=http://localhost:3201");
    },
  );
});

describe("playwright.config.ts según el puerto de E2E_BASE_URL (issue #17, H1)", () => {
  beforeEach(() => {
    // Sin Supabase: la guardia no interviene en lo que se comprueba aquí.
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "");
  });

  afterEach(() => {
    vi.doUnmock("../helpers/test-env");
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("con una URL local sin puerto falla al cargar con el mensaje claro", async () => {
    vi.stubEnv("E2E_BASE_URL", "http://localhost");
    await expect(loadIsolatedConfig()).rejects.toThrow(/sin puerto explícito \("http:\/\/localhost"\)/);
  });

  it("con puerto explícito arranca el servidor en ese puerto", async () => {
    vi.stubEnv("E2E_BASE_URL", "http://127.0.0.1:3201");
    const config = await loadIsolatedConfig();
    const webServer = Array.isArray(config.webServer) ? config.webServer[0] : config.webServer;
    expect(webServer?.command).toBe("node tests/e2e/web-server.mts 3201");
    expect(webServer?.url).toBe("http://127.0.0.1:3201");
  });

  it("contra una URL remota sin puerto no arranca servidor ni exige puerto", async () => {
    vi.stubEnv("E2E_BASE_URL", "https://subscriptionhub.example");
    const config = await loadIsolatedConfig();
    expect(config.webServer).toBeUndefined();
  });
});
