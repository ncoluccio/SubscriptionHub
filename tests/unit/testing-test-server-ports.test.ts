/**
 * Revisión independiente (Testing) de la issue #17: la configuración de Playwright
 * (E2E y modo dev) toma el puerto de `E2E_BASE_URL` / `DEV_CHECK_PORT` y falla con un
 * mensaje claro si no es válido. Se ejecutan siempre, defina o no `.env.test.local` esas
 * variables: aíslan la carga del config sustituyendo `loadTestEnvFile` por una función
 * que no carga nada (el resto del módulo es el real).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import * as realTestEnv from "../helpers/test-env";

async function loadConfig(path: "../../playwright.config" | "../../playwright.dev.config") {
  vi.resetModules();
  vi.doMock("../helpers/test-env", async (importOriginal) => {
    const actual = await importOriginal<typeof realTestEnv>();
    return { ...actual, loadTestEnvFile: () => null };
  });
  const { default: config } = await import(path);
  return config;
}

function webServerOf(config: Awaited<ReturnType<typeof loadConfig>>) {
  return Array.isArray(config.webServer) ? config.webServer[0] : config.webServer;
}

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

describe("playwright.config.ts aislado de .env.test.local (issue #17, H1)", () => {
  it.each([
    "http://localhost",
    "http://127.0.0.1/",
    "http://localhost:80",
    "https://localhost:443",
    " http://localhost ",
  ])("E2E_BASE_URL=%j local sin puerto explícito: la carga falla con el mensaje claro", async (value) => {
    vi.stubEnv("E2E_BASE_URL", value);
    await expect(loadConfig("../../playwright.config")).rejects.toThrow(
      /E2E_BASE_URL apunta a un servidor local sin puerto explícito/,
    );
  });

  it.each([
    ["http://localhost:3201", "3201"],
    ["http://127.0.0.1:3202/", "3202"],
    [" http://localhost:3203 ", "3203"],
  ])("E2E_BASE_URL=%j: el servidor arranca en el puerto de la URL y Playwright navega a ella", async (value, port) => {
    vi.stubEnv("E2E_BASE_URL", value);
    const config = await loadConfig("../../playwright.config");
    const baseURL = String(config.use?.baseURL);
    expect(new URL(baseURL).port).toBe(port);
    expect(webServerOf(config)?.command).toBe(`node tests/e2e/web-server.mts ${port}`);
    expect(webServerOf(config)?.url).toBe(baseURL);
  });

  it.each([undefined, "", "   "])("E2E_BASE_URL=%j: uso normal sin cambios (valor por defecto)", async (value) => {
    vi.stubEnv("E2E_BASE_URL", value);
    const config = await loadConfig("../../playwright.config");
    expect(config.use?.baseURL).toBe(realTestEnv.DEFAULT_E2E_BASE_URL);
    expect(webServerOf(config)?.command).toBe(`node tests/e2e/web-server.mts ${realTestEnv.DEFAULT_E2E_PORT}`);
  });

  it.each(["https://subscriptionhub.example", "http://staging.example"])(
    "E2E_BASE_URL=%j remota sin puerto: no arranca servidor ni exige puerto",
    async (value) => {
      vi.stubEnv("E2E_BASE_URL", value);
      const config = await loadConfig("../../playwright.config");
      expect(config.webServer).toBeUndefined();
      expect(config.use?.baseURL).toBe(value);
    },
  );
});

describe("playwright.dev.config.ts aislado de .env.test.local (issue #17, H2)", () => {
  it.each([undefined, "", "  "])("DEV_CHECK_PORT=%j: usa DEFAULT_DEV_CHECK_PORT", async (value) => {
    vi.stubEnv("DEV_CHECK_PORT", value);
    const config = await loadConfig("../../playwright.dev.config");
    const port = realTestEnv.DEFAULT_DEV_CHECK_PORT;
    expect(webServerOf(config)?.command).toBe(`node tests/dev/dev-server.mts ${port}`);
    expect(config.use?.baseURL).toBe(`http://localhost:${port}`);
  });

  it.each([
    [" 3105 ", "3105"],
    ["03106", "3106"],
  ])("DEV_CHECK_PORT=%j: servidor y baseURL en el mismo puerto normalizado", async (value, port) => {
    vi.stubEnv("DEV_CHECK_PORT", value);
    const config = await loadConfig("../../playwright.dev.config");
    expect(webServerOf(config)?.command).toBe(`node tests/dev/dev-server.mts ${port}`);
    expect(config.use?.baseURL).toBe(`http://localhost:${port}`);
    expect(new URL(String(webServerOf(config)?.url)).origin).toBe(`http://localhost:${port}`);
  });

  it.each(["abc", "0", "65536", "3100.5"])("DEV_CHECK_PORT=%j: la carga falla con el mensaje claro", async (value) => {
    vi.stubEnv("DEV_CHECK_PORT", value);
    await expect(loadConfig("../../playwright.dev.config")).rejects.toThrow(/DEV_CHECK_PORT no es un puerto válido/);
  });
});
