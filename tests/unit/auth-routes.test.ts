import { describe, expect, it } from "vitest";

import {
  buildLoginPath,
  getSafeRedirectPath,
  isGuestOnlyPath,
  isPrivatePath,
  isSameOriginRequest,
  parseSafeRedirectPath,
} from "@/features/auth/routes";

describe("isPrivatePath", () => {
  it.each([
    "/dashboard",
    "/subscriptions",
    "/subscriptions/new",
    "/subscriptions/abc/edit",
    "/categories",
    "/payments",
  ])("considera privada %s", (path) => {
    expect(isPrivatePath(path)).toBe(true);
  });

  it.each([
    "/",
    "/login",
    "/register",
    "/forgot-password",
    "/reset-password",
    "/auth/confirm",
    "/dashboards",
    "/paymentsx",
  ])("no considera privada %s", (path) => {
    expect(isPrivatePath(path)).toBe(false);
  });
});

describe("isGuestOnlyPath", () => {
  it("solo /login y /register son exclusivas de usuarios sin sesión", () => {
    expect(isGuestOnlyPath("/login")).toBe(true);
    expect(isGuestOnlyPath("/register")).toBe(true);
    expect(isGuestOnlyPath("/forgot-password")).toBe(false);
    expect(isGuestOnlyPath("/reset-password")).toBe(false);
    expect(isGuestOnlyPath("/login/otra")).toBe(false);
  });
});

describe("parseSafeRedirectPath", () => {
  it.each([
    "/dashboard",
    "/subscriptions",
    "/subscriptions/new",
    "/subscriptions/0b6f3c1e-9d1a-4f9e-8a57-2f6f0c1d2e3f/edit",
    "/categories",
    "/payments",
  ])("acepta el destino interno autorizado %s", (path) => {
    expect(parseSafeRedirectPath(path)).toBe(path);
  });

  it.each([
    ["URL absoluta", "https://evil.com"],
    ["URL absoluta http", "http://localhost:3000/dashboard"],
    ["protocolo relativo", "//evil.com"],
    ["protocolo relativo con ruta privada", "//evil.com/dashboard"],
    ["barra invertida", "/\\evil.com"],
    ["barra invertida al inicio", "\\\\evil.com"],
    ["esquema javascript", "javascript:alert(1)"],
    ["esquema data", "data:text/html,hola"],
    ["barra codificada", "/%2F%2Fevil.com"],
    ["barra invertida codificada", "/%5Cevil.com"],
    ["sección codificada", "/%64ashboard"],
    ["recorrido de directorios", "/dashboard/../login"],
    ["punto", "/dashboard/."],
    ["query", "/dashboard?x=1"],
    ["fragmento", "/dashboard#x"],
    ["barra final", "/dashboard/"],
    ["doble barra interna", "/dashboard//x"],
    ["tabulador", "/dash\tboard"],
    ["salto de línea", "/dashboard\n//evil.com"],
    ["espacio inicial", " /dashboard"],
    ["mayúsculas", "/Dashboard"],
    ["ruta pública", "/login"],
    ["ruta desconocida", "/admin"],
    ["callback de auth", "/auth/confirm"],
    ["raíz", "/"],
    ["vacío", ""],
    ["arroba", "/dashboard@evil.com"],
    ["dos puntos", "/dashboard:evil"],
    ["sin barra inicial", "dashboard"],
  ])("rechaza %s (%j)", (_label, value) => {
    expect(parseSafeRedirectPath(value)).toBeNull();
  });

  it("rechaza destinos demasiado largos", () => {
    expect(parseSafeRedirectPath(`/subscriptions/${"a".repeat(64)}/${"b".repeat(64)}`.padEnd(600, "c"))).toBeNull();
  });

  it("rechaza segmentos de más de 64 caracteres", () => {
    expect(parseSafeRedirectPath(`/subscriptions/${"a".repeat(65)}`)).toBeNull();
  });

  it.each([null, undefined, 42, {}, ["/dashboard"]])("rechaza valores no textuales (%j)", (value) => {
    expect(parseSafeRedirectPath(value)).toBeNull();
  });
});

describe("getSafeRedirectPath", () => {
  it("devuelve el destino si es válido", () => {
    expect(getSafeRedirectPath("/payments")).toBe("/payments");
  });

  it("devuelve /dashboard si el destino es externo o inválido", () => {
    expect(getSafeRedirectPath("//evil.com")).toBe("/dashboard");
    expect(getSafeRedirectPath(null)).toBe("/dashboard");
  });

  it("admite otro destino por defecto", () => {
    expect(getSafeRedirectPath("https://evil.com", "/categories")).toBe("/categories");
  });
});

describe("buildLoginPath", () => {
  it("conserva un destino interno autorizado en `next`", () => {
    expect(buildLoginPath("/subscriptions/new")).toBe("/login?next=%2Fsubscriptions%2Fnew");
  });

  it("omite `next` si es el destino por defecto, falta o no es válido", () => {
    expect(buildLoginPath("/dashboard")).toBe("/login");
    expect(buildLoginPath()).toBe("/login");
    expect(buildLoginPath(null)).toBe("/login");
    expect(buildLoginPath("//evil.com")).toBe("/login");
  });
});

describe("isSameOriginRequest", () => {
  it("acepta un Origin del mismo host", () => {
    expect(isSameOriginRequest("http://localhost:3000", "localhost:3000")).toBe(true);
    expect(isSameOriginRequest("https://app.example.com", "APP.example.com")).toBe(true);
  });

  it("acepta peticiones sin Origin (clientes que no son navegadores: sin riesgo de CSRF)", () => {
    expect(isSameOriginRequest(null, "localhost:3000")).toBe(true);
  });

  it.each([
    ["otro sitio", "https://evil.example", "localhost:3000"],
    ["otro puerto", "http://localhost:4000", "localhost:3000"],
    ["origen opaco", "null", "localhost:3000"],
    ["esquema no web", "file://localhost:3000", "localhost:3000"],
    ["sin host", "http://localhost:3000", null],
  ])("rechaza %s", (_label, origin, host) => {
    expect(isSameOriginRequest(origin, host)).toBe(false);
  });
});
