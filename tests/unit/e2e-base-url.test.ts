/**
 * Servidor de los E2E (issue #14): una sola definición del valor por defecto de
 * `E2E_BASE_URL`, compartida por playwright.config.ts, el teardown y los helpers de
 * autenticación.
 */
import { describe, expect, it } from "vitest";

import { DEFAULT_E2E_BASE_URL, DEFAULT_E2E_PORT, resolveE2EBaseUrl } from "../helpers/test-env";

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
