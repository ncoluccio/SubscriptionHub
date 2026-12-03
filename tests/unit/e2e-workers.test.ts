import { describe, expect, it } from "vitest";

import { DEFAULT_LOCAL_E2E_WORKERS, resolveLocalE2EWorkers } from "../e2e/helpers/workers";

// Regresión H1 etapa 4: número de workers locales de los E2E.
describe("resolveLocalE2EWorkers", () => {
  it("usa 2 workers si E2E_WORKERS no está definida o está vacía", () => {
    expect(DEFAULT_LOCAL_E2E_WORKERS).toBe(2);
    expect(resolveLocalE2EWorkers(undefined)).toBe(2);
    expect(resolveLocalE2EWorkers("")).toBe(2);
    expect(resolveLocalE2EWorkers("   ")).toBe(2);
  });

  it("acepta un entero positivo (con espacios alrededor)", () => {
    expect(resolveLocalE2EWorkers("1")).toBe(1);
    expect(resolveLocalE2EWorkers(" 4 ")).toBe(4);
    expect(resolveLocalE2EWorkers("12")).toBe(12);
  });

  it.each(["0", "-1", "1.5", "abc", "50%", "2 workers", "01"])("rechaza el valor no válido %j", (value) => {
    expect(() => resolveLocalE2EWorkers(value)).toThrow(/E2E_WORKERS debe ser un entero positivo/);
  });
});

describe("playwright.config.ts: ejecución de los E2E", () => {
  it("sin CI: workers locales, sin reintentos, sin trazas y el reporter de ocultación el primero", async () => {
    const { default: config } = await import("../../playwright.config");

    if (process.env.CI) {
      expect(config.workers).toBe(1);
      expect(config.retries).toBe(2);
      expect(config.failOnFlakyTests).toBe(true);
    } else {
      expect(config.workers).toBe(resolveLocalE2EWorkers(process.env.E2E_WORKERS));
      expect(config.retries).toBe(0);
      expect(config.failOnFlakyTests).toBe(false);
    }
    expect(config.use?.trace).toBe("off");
    const reporters = Array.isArray(config.reporter) ? config.reporter : [];
    expect(reporters[0]).toEqual(["./tests/e2e/helpers/redact-secrets-reporter.ts"]);
    expect(reporters.map((entry) => entry[0])).toContain("html");
  });

  it("la comprobación del modo dev tampoco genera trazas y oculta las contraseñas", async () => {
    const { default: config } = await import("../../playwright.dev.config");

    expect(config.use?.trace).toBe("off");
    const reporters = Array.isArray(config.reporter) ? config.reporter : [];
    expect(reporters[0]).toEqual(["./tests/e2e/helpers/redact-secrets-reporter.ts"]);
  });
});
