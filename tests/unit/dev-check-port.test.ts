/**
 * Puerto de `npm run test:dev` (issue #17, H2): una sola definición del valor por defecto
 * (`DEFAULT_DEV_CHECK_PORT`, tests/helpers/test-env.ts), que usa playwright.dev.config.ts;
 * tests/dev/dev-server.mts exige el puerto como argumento.
 */
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { DEFAULT_DEV_CHECK_PORT, resolveDevCheckPort } from "../helpers/test-env";

/**
 * Carga playwright.dev.config.ts aislado de `.env.test.local`: `loadTestEnvFile` no carga
 * nada (el resto de tests/helpers/test-env es el real), así que estos tests se ejecutan
 * siempre, defina o no `.env.test.local` DEV_CHECK_PORT.
 */
async function loadDevConfig() {
  vi.resetModules();
  vi.doMock("../helpers/test-env", async (importOriginal) => {
    const actual = await importOriginal<typeof import("../helpers/test-env")>();
    return { ...actual, loadTestEnvFile: () => null };
  });
  const { default: config } = await import("../../playwright.dev.config");
  return config;
}

describe("resolveDevCheckPort", () => {
  it("el valor por defecto es el de DEFAULT_DEV_CHECK_PORT, distinto del 3000 de npm run dev", () => {
    expect(resolveDevCheckPort({})).toBe(DEFAULT_DEV_CHECK_PORT);
    expect(DEFAULT_DEV_CHECK_PORT).not.toBe("3000");
  });

  it.each([
    ["sin definir", undefined],
    ["vacía", ""],
    ["solo espacios", "  \t "],
  ])("aplica el valor por defecto si DEV_CHECK_PORT está %s", (_caso, value) => {
    expect(resolveDevCheckPort({ DEV_CHECK_PORT: value })).toBe(DEFAULT_DEV_CHECK_PORT);
  });

  it.each([
    ["3101", "3101"],
    [" 3102 \n", "3102"],
    ["1", "1"],
    ["65535", "65535"],
    ["03103", "3103"],
  ])("acepta DEV_CHECK_PORT=%j", (value, expected) => {
    expect(resolveDevCheckPort({ DEV_CHECK_PORT: value })).toBe(expected);
  });

  it.each(["0", "65536", "-1", "3100.5", "abc", "31 00", "+3100", "1e3", "0x10"])(
    "rechaza DEV_CHECK_PORT=%j con un mensaje claro",
    (value) => {
      expect(() => resolveDevCheckPort({ DEV_CHECK_PORT: value })).toThrow(/DEV_CHECK_PORT no es un puerto válido/);
    },
  );
});

describe("playwright.dev.config.ts usa resolveDevCheckPort", () => {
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

  it("sin DEV_CHECK_PORT usa el valor por defecto", async () => {
    vi.stubEnv("DEV_CHECK_PORT", "");
    const config = await loadDevConfig();
    const webServer = Array.isArray(config.webServer) ? config.webServer[0] : config.webServer;
    expect(webServer?.command).toBe(`node tests/dev/dev-server.mts ${DEFAULT_DEV_CHECK_PORT}`);
    expect(config.use?.baseURL).toBe(`http://localhost:${DEFAULT_DEV_CHECK_PORT}`);
  });

  it("con DEV_CHECK_PORT usa ese puerto", async () => {
    vi.stubEnv("DEV_CHECK_PORT", " 3105 ");
    const config = await loadDevConfig();
    const webServer = Array.isArray(config.webServer) ? config.webServer[0] : config.webServer;
    expect(webServer?.command).toBe("node tests/dev/dev-server.mts 3105");
    expect(config.use?.baseURL).toBe("http://localhost:3105");
  });

  it("con DEV_CHECK_PORT inválido falla al cargar", async () => {
    vi.stubEnv("DEV_CHECK_PORT", "abc");
    await expect(loadDevConfig()).rejects.toThrow(/DEV_CHECK_PORT no es un puerto válido/);
  });
});

describe("tests/dev/dev-server.mts", () => {
  it("no repite el valor por defecto del puerto", () => {
    const source = readFileSync(join(process.cwd(), "tests/dev/dev-server.mts"), "utf8");
    expect(source).not.toContain(`"${DEFAULT_DEV_CHECK_PORT}"`);
  });

  it.each([
    ["sin argumento", []],
    ["con un argumento en blanco", ["  "]],
  ])("%s sale con código 1 y el mensaje de uso, sin arrancar nada", (_caso, args) => {
    const result = spawnSync(process.execPath, ["tests/dev/dev-server.mts", ...args], {
      cwd: process.cwd(),
      encoding: "utf8",
    });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("[servidor dev] uso: node tests/dev/dev-server.mts <puerto>");
  });
});
