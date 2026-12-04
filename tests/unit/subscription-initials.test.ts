import { describe, expect, it } from "vitest";

import { subscriptionInitials } from "@/features/subscriptions/labels";

describe("subscriptionInitials", () => {
  it("usa la inicial de las dos primeras palabras", () => {
    expect(subscriptionInitials("Spotify Premium")).toBe("SP");
    expect(subscriptionInitials("Microsoft 365 Personal")).toBe("M3");
  });

  it("con una sola palabra usa su primera letra", () => {
    expect(subscriptionInitials("Netflix")).toBe("N");
  });

  it("pasa a mayúsculas y conserva los acentos", () => {
    expect(subscriptionInitials("ábaco óptimo")).toBe("ÁÓ");
  });

  it("ignora signos, espacios y separadores", () => {
    expect(subscriptionInitials("  Disney+ / hogar  ")).toBe("DH");
    expect(subscriptionInitials("HBO-Max")).toBe("HM");
  });

  it("no parte caracteres fuera del plano básico", () => {
    expect(subscriptionInitials("𝒳yz club")).toBe("𝒳C");
  });

  it("sin letras ni cifras devuelve «?»", () => {
    expect(subscriptionInitials("")).toBe("?");
    expect(subscriptionInitials("+++ ---")).toBe("?");
  });
});
