import { describe, expect, it } from "vitest";

import { getSupabasePublicEnv, MissingSupabaseEnvError } from "@/lib/supabase/env";

describe("getSupabasePublicEnv", () => {
  it("devuelve la URL y la clave publicable sin espacios", () => {
    expect(
      getSupabasePublicEnv({
        NEXT_PUBLIC_SUPABASE_URL: " http://127.0.0.1:54321 ",
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: " clave-publicable ",
      }),
    ).toEqual({ url: "http://127.0.0.1:54321", publishableKey: "clave-publicable" });
  });

  it("lanza un error en español con las variables que faltan", () => {
    expect(() => getSupabasePublicEnv({})).toThrowError(MissingSupabaseEnvError);
    expect(() => getSupabasePublicEnv({})).toThrowError(
      /Falta la configuración de Supabase: NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY/,
    );
  });

  it("trata un valor con solo espacios como ausente", () => {
    expect(() =>
      getSupabasePublicEnv({
        NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "  ",
      }),
    ).toThrowError(/: NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY\./);
  });
});
