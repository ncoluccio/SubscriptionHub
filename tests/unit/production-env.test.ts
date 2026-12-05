/**
 * Variables de entorno del build de producción de Vercel (`src/lib/production-env.ts`, etapa 10)
 * y su uso en `next.config.ts` (solo en `next build` con `VERCEL_ENV=production`).
 */
import { PHASE_DEVELOPMENT_SERVER, PHASE_PRODUCTION_BUILD, PHASE_PRODUCTION_SERVER } from "next/constants";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  PRODUCTION_ENV_VALIDATED_MESSAGE,
  PRODUCTION_ENV_VARS,
  ProductionEnvError,
  assertProductionEnv,
  findProductionEnvProblems,
  isSecretSupabaseKey,
} from "@/lib/production-env";

const VALID = {
  VERCEL_ENV: "production",
  NEXT_PUBLIC_SUPABASE_URL: "https://abcdefghijklmnopqrst.supabase.co",
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_ejemplo",
  NEXT_PUBLIC_SITE_URL: "https://subscriptionhub.vercel.app",
} as const;

/** JWT sin firma válida, solo para probar la lectura del `role` (formato de las claves heredadas). */
function fakeJwt(payload: Record<string, unknown>): string {
  const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
  return `${encode({ alg: "HS256", typ: "JWT" })}.${encode(payload)}.firma`;
}

describe("findProductionEnvProblems", () => {
  it("acepta las tres variables con URLs https y la clave publicable", () => {
    expect(findProductionEnvProblems(VALID)).toEqual([]);
    expect(
      findProductionEnvProblems({ ...VALID, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: fakeJwt({ role: "anon" }) }),
    ).toEqual([]);
  });

  it("solo exige las tres variables que usa la app", () => {
    expect(PRODUCTION_ENV_VARS).toEqual([
      "NEXT_PUBLIC_SUPABASE_URL",
      "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
      "NEXT_PUBLIC_SITE_URL",
    ]);
  });

  it.each(PRODUCTION_ENV_VARS)("informa de que falta %s (también si solo tiene espacios)", (name) => {
    expect(findProductionEnvProblems({ ...VALID, [name]: undefined })).toEqual([
      expect.stringContaining(`Falta ${name}`),
    ]);
    expect(findProductionEnvProblems({ ...VALID, [name]: "   " })).toEqual([expect.stringContaining(`Falta ${name}`)]);
  });

  it.each(["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SITE_URL"] as const)("%s debe ser una URL https válida", (name) => {
    for (const value of ["http://localhost:3000", "no es una url", "ftp://example.com"]) {
      expect(findProductionEnvProblems({ ...VALID, [name]: value })).toEqual([
        `${name} debe ser una URL https válida.`,
      ]);
    }
  });

  it("rechaza una clave secreta o service_role en la variable pública", () => {
    for (const key of ["sb_secret_ejemplo", fakeJwt({ role: "service_role" })]) {
      expect(findProductionEnvProblems({ ...VALID, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: key })).toEqual([
        expect.stringContaining("clave SECRETA"),
      ]);
    }
  });

  it("enumera todos los problemas a la vez", () => {
    expect(findProductionEnvProblems({ VERCEL_ENV: "production" })).toHaveLength(3);
  });
});

describe("isSecretSupabaseKey", () => {
  it("distingue las claves secretas de las publicables", () => {
    expect(isSecretSupabaseKey("sb_secret_x")).toBe(true);
    expect(isSecretSupabaseKey(fakeJwt({ role: "service_role" }))).toBe(true);
    expect(isSecretSupabaseKey("sb_publishable_x")).toBe(false);
    expect(isSecretSupabaseKey(fakeJwt({ role: "anon" }))).toBe(false);
    expect(isSecretSupabaseKey(fakeJwt({ sub: "sin-rol" }))).toBe(false);
    expect(isSecretSupabaseKey("a.%%%.c")).toBe(false);
    expect(isSecretSupabaseKey("a..c")).toBe(false);
  });
});

describe("assertProductionEnv", () => {
  it("solo actúa en el entorno production de Vercel", () => {
    for (const vercelEnv of [undefined, "", "preview", "development"]) {
      expect(() => assertProductionEnv({ VERCEL_ENV: vercelEnv })).not.toThrow();
    }
    expect(() => assertProductionEnv(VALID)).not.toThrow();
  });

  it("indica si la comprobación se ejecutó (validated) o no aplica (skipped)", () => {
    expect(assertProductionEnv(VALID)).toBe("validated");
    for (const vercelEnv of [undefined, "", "preview", "development"]) {
      expect(assertProductionEnv({ VERCEL_ENV: vercelEnv })).toBe("skipped");
    }
  });

  it("la línea de confirmación del log nombra las variables pero no contiene ningún valor", () => {
    expect(PRODUCTION_ENV_VALIDATED_MESSAGE).toContain("Variables de producción validadas");
    for (const name of PRODUCTION_ENV_VARS) expect(PRODUCTION_ENV_VALIDATED_MESSAGE).toContain(name);
    for (const value of Object.values(VALID).filter((value) => value !== "production")) {
      expect(PRODUCTION_ENV_VALIDATED_MESSAGE).not.toContain(value);
    }
  });

  it("detiene el build con un mensaje que nombra la variable y dónde corregirla", () => {
    expect(() => assertProductionEnv({ ...VALID, NEXT_PUBLIC_SITE_URL: "" })).toThrow(ProductionEnvError);
    expect(() => assertProductionEnv({ ...VALID, NEXT_PUBLIC_SITE_URL: "" })).toThrow(
      /Falta NEXT_PUBLIC_SITE_URL.*Environment Variables/,
    );
  });
});

describe("next.config.ts: variables de producción", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  async function loadConfig(phase: string) {
    vi.resetModules();
    const { default: buildConfig } = await import("../../next.config");
    return buildConfig(phase);
  }

  function stubVercelProduction(overrides: Partial<Record<keyof typeof VALID, string>> = {}) {
    for (const [name, value] of Object.entries({ ...VALID, ...overrides })) vi.stubEnv(name, value);
  }

  it("el build de producción de Vercel falla si falta una variable", async () => {
    stubVercelProduction({ NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "" });
    await expect(loadConfig(PHASE_PRODUCTION_BUILD)).rejects.toThrow(/Falta NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY/);
  });

  it("el build de producción de Vercel continúa con las tres variables válidas", async () => {
    stubVercelProduction();
    const info = vi.spyOn(console, "info").mockImplementation(() => undefined);
    const config = await loadConfig(PHASE_PRODUCTION_BUILD);
    expect(config.poweredByHeader).toBe(false);
    // El log del build confirma que la validación se ejecutó, sin valores (H2 etapa 10).
    expect(info).toHaveBeenCalledWith(PRODUCTION_ENV_VALIDATED_MESSAGE);
    const logged = info.mock.calls.flat().join(" ");
    for (const value of Object.values(VALID).filter((value) => value !== "production")) {
      expect(logged).not.toContain(value);
    }
    info.mockRestore();
  });

  it("no comprueba nada fuera de next build ni fuera de Vercel producción", async () => {
    const info = vi.spyOn(console, "info").mockImplementation(() => undefined);
    stubVercelProduction({ NEXT_PUBLIC_SITE_URL: "" });
    await expect(loadConfig(PHASE_PRODUCTION_SERVER)).resolves.toBeDefined();
    await expect(loadConfig(PHASE_DEVELOPMENT_SERVER)).resolves.toBeDefined();
    vi.stubEnv("VERCEL_ENV", "preview");
    await expect(loadConfig(PHASE_PRODUCTION_BUILD)).resolves.toBeDefined();
    vi.stubEnv("VERCEL_ENV", "");
    await expect(loadConfig(PHASE_PRODUCTION_BUILD)).resolves.toBeDefined();
    // Sin comprobación no se escribe la línea de confirmación.
    expect(info).not.toHaveBeenCalled();
    info.mockRestore();
  });
});
