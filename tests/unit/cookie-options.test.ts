import { describe, expect, it } from "vitest";

import { getSessionCookieOptions } from "@/lib/supabase/cookie-options";

describe("getSessionCookieOptions", () => {
  it("en producción (sitio HTTPS) marca la cookie de sesión como Secure y SameSite=Lax", () => {
    expect(getSessionCookieOptions("https://subscriptionhub.example.com")).toEqual({
      path: "/",
      sameSite: "lax",
      httpOnly: false,
      secure: true,
    });
  });

  it("en local (HTTP) no marca Secure para que funcionen el desarrollo y los E2E", () => {
    expect(getSessionCookieOptions("http://localhost:3000")).toMatchObject({ sameSite: "lax", secure: false });
  });

  it("no cambia el nombre ni la duración de la cookie (los fija @supabase/ssr)", () => {
    const options = getSessionCookieOptions("https://subscriptionhub.example.com");
    expect(options).not.toHaveProperty("name");
    expect(options).not.toHaveProperty("maxAge");
  });

  it("sin argumento usa NEXT_PUBLIC_SITE_URL (o el valor local por defecto)", () => {
    const expected = (process.env.NEXT_PUBLIC_SITE_URL ?? "").trim().startsWith("https:");
    expect(getSessionCookieOptions().secure).toBe(expected);
  });
});
