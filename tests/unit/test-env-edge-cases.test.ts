/**
 * Casos límite de la guardia del entorno de pruebas (añadidos por Testing en la
 * revisión 1.2, hallazgo H1 de la etapa 1): formas de escribir
 * SUPABASE_PRODUCTION_PROJECT_REF y NEXT_PUBLIC_SUPABASE_URL que no deben desactivar
 * la barrera contra producción.
 */
import { describe, expect, it } from "vitest";

import { assertSupabaseTestEnv, parseProjectRef, UnsafeTestEnvironmentError } from "../helpers/test-env";

const remoteTestEnv = {
  SUPABASE_ENV: "test",
  NEXT_PUBLIC_SUPABASE_URL: "https://testref123.supabase.co",
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test",
};

describe("parseProjectRef: casos límite", () => {
  it.each([
    ["https://prodref456.supabase.co:443", "prodref456"],
    ["https://prodref456.supabase.co/?x=1#y", "prodref456"],
    ["http://prodref456.supabase.co", "prodref456"],
    ["HTTPS://PRODREF456.SUPABASE.CO", "prodref456"],
    ["\tprodref456\n", "prodref456"],
    ["1234567890", "1234567890"],
  ])("normaliza %j a %s", (value, expected) => {
    expect(parseProjectRef(value)).toBe(expected);
  });

  it.each([
    "prodref456.supabase.co.evil.com",
    "https://prodref456.supabase.com",
    "https://prodref456.supabase.co./",
    ".supabase.co",
    "https://supabase.co",
    "https://localhost:54321",
    "prodref456?x=1",
    '"prodref456"',
    "a".repeat(64),
  ])("rechaza %j con UnsafeTestEnvironmentError", (value) => {
    expect(() => parseProjectRef(value)).toThrowError(UnsafeTestEnvironmentError);
  });
});

describe("assertSupabaseTestEnv: URL de pruebas igual a producción escrita de otras formas", () => {
  it.each([
    "https://PRODREF456.supabase.co",
    "https://prodref456.supabase.co:443/",
    "https://prodref456.supabase.co./",
    "https://prodref456.supabase.co/rest/v1?select=*",
  ])("aborta con NEXT_PUBLIC_SUPABASE_URL=%s", (supabaseUrl) => {
    expect(() =>
      assertSupabaseTestEnv({
        ...remoteTestEnv,
        NEXT_PUBLIC_SUPABASE_URL: supabaseUrl,
        SUPABASE_PRODUCTION_PROJECT_REF: "https://prodref456.supabase.co/",
      }),
    ).toThrowError(/apunta al proyecto de producción \(prodref456\)/);
  });

  it("no confunde una ref de producción que es prefijo de la de pruebas", () => {
    expect(
      assertSupabaseTestEnv({
        ...remoteTestEnv,
        NEXT_PUBLIC_SUPABASE_URL: "https://prodref4567.supabase.co",
        SUPABASE_PRODUCTION_PROJECT_REF: "prodref456",
      }).target,
    ).toBe("remote");
  });
});
