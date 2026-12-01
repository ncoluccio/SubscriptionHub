import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  assertSupabaseTestEnv,
  loadTestEnvFile,
  parseProjectRef,
  UnsafeTestEnvironmentError,
  type EnvSource,
} from "../helpers/test-env";

const remoteTestEnv: EnvSource = {
  SUPABASE_ENV: "test",
  NEXT_PUBLIC_SUPABASE_URL: "https://testref123.supabase.co",
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "clave-publicable-de-prueba",
  SUPABASE_PRODUCTION_PROJECT_REF: "prodref456",
};

function withoutVariable(env: EnvSource, name: string): EnvSource {
  return Object.fromEntries(Object.entries(env).filter(([key]) => key !== name));
}

describe("assertSupabaseTestEnv", () => {
  it("aborta si no hay ninguna variable de pruebas", () => {
    expect(() => assertSupabaseTestEnv({})).toThrowError(UnsafeTestEnvironmentError);
    expect(() => assertSupabaseTestEnv({})).toThrowError(
      /faltan variables obligatorias: SUPABASE_ENV, NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY/,
    );
  });

  it("indica cómo configurar el entorno en el mensaje de error", () => {
    expect(() => assertSupabaseTestEnv({})).toThrowError(/\.env\.test\.example a \.env\.test\.local/);
  });

  it("trata las variables vacías o con solo espacios como ausentes", () => {
    expect(() => assertSupabaseTestEnv({ ...remoteTestEnv, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "   " })).toThrowError(
      /faltan variables obligatorias: NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY/,
    );
  });

  it("aborta si falta la marca SUPABASE_ENV aunque estén la URL y la clave", () => {
    expect(() => assertSupabaseTestEnv(withoutVariable(remoteTestEnv, "SUPABASE_ENV"))).toThrowError(
      /faltan variables obligatorias: SUPABASE_ENV/,
    );
  });

  it("aborta si la marca SUPABASE_ENV no es test", () => {
    expect(() => assertSupabaseTestEnv({ ...remoteTestEnv, SUPABASE_ENV: "production" })).toThrowError(
      /SUPABASE_ENV debe ser "test"/,
    );
  });

  it("aborta si la URL apunta al proyecto de producción declarado", () => {
    expect(() =>
      assertSupabaseTestEnv({ ...remoteTestEnv, NEXT_PUBLIC_SUPABASE_URL: "https://prodref456.supabase.co" }),
    ).toThrowError(/apunta al proyecto de producción \(prodref456\)/);
  });

  it("detecta la URL de producción sin distinguir mayúsculas", () => {
    expect(() =>
      assertSupabaseTestEnv({
        ...remoteTestEnv,
        NEXT_PUBLIC_SUPABASE_URL: "https://PRODREF456.supabase.co/",
        SUPABASE_PRODUCTION_PROJECT_REF: "ProdRef456",
      }),
    ).toThrowError(/apunta al proyecto de producción/);
  });

  // Regresión H1 (etapa 1): una URL completa en SUPABASE_PRODUCTION_PROJECT_REF
  // desactivaba en silencio la barrera contra producción.
  it.each([
    "https://prodref456.supabase.co",
    "https://prodref456.supabase.co/",
    "https://ProdRef456.supabase.co/rest/v1",
    "prodref456.supabase.co",
    "  https://prodref456.supabase.co  ",
  ])("aborta si la URL de pruebas es la de producción declarada como URL (%s)", (productionRef) => {
    expect(() =>
      assertSupabaseTestEnv({
        ...remoteTestEnv,
        NEXT_PUBLIC_SUPABASE_URL: "https://prodref456.supabase.co",
        SUPABASE_PRODUCTION_PROJECT_REF: productionRef,
      }),
    ).toThrowError(/apunta al proyecto de producción \(prodref456\)/);
  });

  it("acepta la ref de producción escrita como URL si la URL de pruebas es otra", () => {
    expect(
      assertSupabaseTestEnv({ ...remoteTestEnv, SUPABASE_PRODUCTION_PROJECT_REF: "https://prodref456.supabase.co" })
        .target,
    ).toBe("remote");
  });

  it.each([
    "https://prod.example.com",
    "https://",
    "prod_ref",
    "prod-ref",
    "https://a.b.supabase.co",
    "postgres://user@db.prodref456.supabase.co:5432/postgres",
    "ref con espacios",
  ])("aborta con un mensaje claro si SUPABASE_PRODUCTION_PROJECT_REF no es interpretable (%s)", (productionRef) => {
    expect(() =>
      assertSupabaseTestEnv({ ...remoteTestEnv, SUPABASE_PRODUCTION_PROJECT_REF: productionRef }),
    ).toThrowError(/SUPABASE_PRODUCTION_PROJECT_REF no es válida/);
  });

  it("aborta si la URL no es válida", () => {
    expect(() => assertSupabaseTestEnv({ ...remoteTestEnv, NEXT_PUBLIC_SUPABASE_URL: "no-es-una-url" })).toThrowError(
      /no es una URL válida/,
    );
  });

  it("aborta si un proyecto remoto no usa https", () => {
    expect(() =>
      assertSupabaseTestEnv({ ...remoteTestEnv, NEXT_PUBLIC_SUPABASE_URL: "http://testref123.supabase.co" }),
    ).toThrowError(/debe usar https/);
  });

  it("acepta un proyecto remoto exclusivo de pruebas", () => {
    expect(assertSupabaseTestEnv(remoteTestEnv)).toEqual({
      supabaseUrl: "https://testref123.supabase.co",
      publishableKey: "clave-publicable-de-prueba",
      target: "remote",
    });
  });

  it("acepta un proyecto remoto de pruebas sin referencia de producción declarada", () => {
    const env = withoutVariable(remoteTestEnv, "SUPABASE_PRODUCTION_PROJECT_REF");
    expect(assertSupabaseTestEnv(env).target).toBe("remote");
  });

  it("acepta Supabase local (CLI) por http", () => {
    expect(
      assertSupabaseTestEnv({
        SUPABASE_ENV: "test",
        NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "clave-local",
      }),
    ).toEqual({ supabaseUrl: "http://127.0.0.1:54321", publishableKey: "clave-local", target: "local" });
  });
});

describe("parseProjectRef", () => {
  it.each([
    ["abcdefghijklmnopqrst", "abcdefghijklmnopqrst"],
    ["ABCDEFGHIJKLMNOPQRST", "abcdefghijklmnopqrst"],
    ["https://abcdefghijklmnopqrst.supabase.co", "abcdefghijklmnopqrst"],
    ["abcdefghijklmnopqrst.supabase.co/", "abcdefghijklmnopqrst"],
  ])("normaliza %s a la ref %s", (value, expected) => {
    expect(parseProjectRef(value)).toBe(expected);
  });

  it("lanza UnsafeTestEnvironmentError si el valor no es una ref ni una URL de Supabase", () => {
    expect(() => parseProjectRef("https://prod.example.com")).toThrowError(UnsafeTestEnvironmentError);
  });
});

describe("loadTestEnvFile", () => {
  let dir: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "subscriptionhub-env-"));
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it("devuelve null y no modifica nada si no existe .env.test.local", () => {
    writeFileSync(join(dir, ".env.local"), "NEXT_PUBLIC_SUPABASE_URL=https://devref.supabase.co\n");
    const target: EnvSource = {};

    expect(loadTestEnvFile(dir, target)).toBeNull();
    expect(target).toEqual({});
  });

  it("carga .env.test.local y nunca .env.local", () => {
    writeFileSync(join(dir, ".env.local"), "NEXT_PUBLIC_SUPABASE_URL=https://devref.supabase.co\nSOLO_DEV=1\n");
    writeFileSync(
      join(dir, ".env.test.local"),
      "# comentario\nSUPABASE_ENV=test\nNEXT_PUBLIC_SUPABASE_URL=https://testref123.supabase.co\n",
    );
    const target: EnvSource = {};

    expect(loadTestEnvFile(dir, target)).toBe(join(dir, ".env.test.local"));
    expect(target).toEqual({ SUPABASE_ENV: "test", NEXT_PUBLIC_SUPABASE_URL: "https://testref123.supabase.co" });
  });

  it("da prioridad a los valores de .env.test.local sobre los ya definidos", () => {
    writeFileSync(join(dir, ".env.test.local"), "NEXT_PUBLIC_SUPABASE_URL=https://testref123.supabase.co\n");
    const target: EnvSource = { NEXT_PUBLIC_SUPABASE_URL: "https://devref.supabase.co", OTRA: "x" };

    loadTestEnvFile(dir, target);

    expect(target).toEqual({ NEXT_PUBLIC_SUPABASE_URL: "https://testref123.supabase.co", OTRA: "x" });
  });
});
