import { describe, expect, it } from "vitest";

import {
  assertAllowedSupabaseTestTarget,
  resolveSupabaseTestEnv,
  UnsafeTestEnvironmentError,
  type EnvSource,
} from "../helpers/test-env";

const localEnv: EnvSource = {
  SUPABASE_ENV: "test",
  NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "clave-local",
};

const remoteEnv: EnvSource = {
  SUPABASE_ENV: "test",
  NEXT_PUBLIC_SUPABASE_URL: "https://testref123.supabase.co",
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "clave-remota",
  SUPABASE_PRODUCTION_PROJECT_REF: "prodref456",
};

describe("resolveSupabaseTestEnv: identificación explícita del entorno permitido", () => {
  it.each(["http://127.0.0.1:54321", "http://localhost:54321", "http://[::1]:54321"])(
    "acepta Supabase local sin más configuración (%s)",
    (url) => {
      expect(resolveSupabaseTestEnv({ ...localEnv, NEXT_PUBLIC_SUPABASE_URL: url }).target).toBe("local");
    },
  );

  it("rechaza un proyecto remoto que no está declarado como de pruebas", () => {
    expect(() => resolveSupabaseTestEnv(remoteEnv)).toThrowError(UnsafeTestEnvironmentError);
    expect(() => resolveSupabaseTestEnv(remoteEnv)).toThrowError(/no está identificado como de pruebas/);
  });

  it("rechaza un proyecto remoto distinto del declarado en SUPABASE_TEST_PROJECT_REF", () => {
    expect(() => resolveSupabaseTestEnv({ ...remoteEnv, SUPABASE_TEST_PROJECT_REF: "otraref789" })).toThrowError(
      /no coincide con ningún proyecto de pruebas declarado/,
    );
  });

  it("no acepta un proyecto cuya ref solo empieza igual que la declarada", () => {
    expect(() =>
      resolveSupabaseTestEnv({
        ...remoteEnv,
        NEXT_PUBLIC_SUPABASE_URL: "https://testref1234.supabase.co",
        SUPABASE_TEST_PROJECT_REF: "testref123",
      }),
    ).toThrowError(/no coincide/);
  });

  it.each(["testref123", "TESTREF123", "https://testref123.supabase.co", "otraref789, testref123"])(
    "acepta el proyecto remoto declarado como de pruebas (%s)",
    (allowed) => {
      expect(resolveSupabaseTestEnv({ ...remoteEnv, SUPABASE_TEST_PROJECT_REF: allowed }).target).toBe("remote");
    },
  );

  it("sigue abortando si la URL es la de producción aunque se declare como de pruebas", () => {
    expect(() =>
      resolveSupabaseTestEnv({
        ...remoteEnv,
        NEXT_PUBLIC_SUPABASE_URL: "https://prodref456.supabase.co",
        SUPABASE_TEST_PROJECT_REF: "prodref456",
      }),
    ).toThrowError(/apunta al proyecto de producción/);
  });

  it("aborta si SUPABASE_TEST_PROJECT_REF no es interpretable", () => {
    expect(() =>
      resolveSupabaseTestEnv({ ...remoteEnv, SUPABASE_TEST_PROJECT_REF: "https://otro.example.com" }),
    ).toThrowError(/SUPABASE_TEST_PROJECT_REF no es válida/);
  });

  it("assertAllowedSupabaseTestTarget no exige nada a un destino local", () => {
    const testEnv = { supabaseUrl: "http://127.0.0.1:54321", publishableKey: "k", target: "local" as const };
    expect(assertAllowedSupabaseTestTarget(testEnv, {})).toBe(testEnv);
  });
});
