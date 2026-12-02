/**
 * Batería de destinos de redirección maliciosos y de orígenes de petición, añadida por
 * Testing (etapa 3, iteración 1) a partir de la revisión de seguridad pedida por el usuario.
 */
import { describe, expect, it } from "vitest";

import {
  buildLoginPath,
  getSafeRedirectPath,
  isSameOriginRequest,
  parseSafeRedirectPath,
} from "@/features/auth/routes";

const MALICIOUS_NEXT = [
  "//evil.com",
  "///evil.com",
  "/\\evil.com",
  "\\\\evil.com",
  "/\\/evil.com",
  "%2F%2Fevil.com",
  "/%2F%2Fevil.com",
  "/%5Cevil.com",
  "https://evil.com",
  "HTTPS://evil.com",
  "http:evil.com",
  "http:/evil.com",
  "javascript:alert(1)",
  "JaVaScRiPt:alert(1)",
  "/dashboard/../..//evil",
  "/payments/..",
  "/payments/.",
  "/subscriptions/%2e%2e",
  "/dashboard//evil.com",
  "/dashboard?next=//evil.com",
  "/dashboard#//evil.com",
  "/payments@evil.com",
  "/payments:evil.com",
  " /dashboard",
  "/dashboard ",
  "\t/dashboard",
  "/dash\tboard",
  "/dashboard\n",
  "/dashboard\r\n//evil.com",
  "/\u0000dashboard",
  "/dashboard ",
  "/DASHBOARD",
  "/Payments",
  "/ｄashboard",
  "/dashboard/ünicode",
  "/login",
  "/register",
  "/auth/confirm",
  "/",
  "",
];

describe("parseSafeRedirectPath: variantes de open redirect de la revisión de seguridad", () => {
  it.each(MALICIOUS_NEXT)("rechaza %j", (value) => {
    expect(parseSafeRedirectPath(value)).toBeNull();
    expect(getSafeRedirectPath(value)).toBe("/dashboard");
    expect(buildLoginPath(value)).toBe("/login");
  });

  it.each(["/payments", "/subscriptions/new", "/categories/abc-123", "/payments/x/y"])(
    "acepta el destino interno %j",
    (value) => {
      expect(parseSafeRedirectPath(value)).toBe(value);
    },
  );
});

describe("isSameOriginRequest: orígenes de la revisión CSRF del cierre de sesión", () => {
  it.each([
    ["https://evil.com", "localhost:3000"],
    ["null", "localhost:3000"],
    ["http://localhost:3000.evil.com", "localhost:3000"],
    ["http://localhost:3001", "localhost:3000"],
    ["javascript://localhost:3000", "localhost:3000"],
    ["file://localhost:3000", "localhost:3000"],
    ["", "localhost:3000"],
  ])("rechaza Origin %j con Host %j", (origin, host) => {
    expect(isSameOriginRequest(origin, host)).toBe(false);
  });

  it("acepta el mismo origen aunque el Host llegue en mayúsculas", () => {
    expect(isSameOriginRequest("http://localhost:3000", "LOCALHOST:3000")).toBe(true);
  });
});
