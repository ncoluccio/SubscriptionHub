/**
 * Cabeceras de seguridad (etapa 9, QA-004 y QA-005): módulo puro `security-headers.ts` y su
 * uso en `next.config.ts` (todas las rutas, sin `X-Powered-By`).
 */
import { PHASE_DEVELOPMENT_SERVER, PHASE_PRODUCTION_BUILD, PHASE_PRODUCTION_SERVER } from "next/constants";
import { afterEach, describe, expect, it, vi } from "vitest";

import { buildContentSecurityPolicy, buildSecurityHeaders, httpOrigin } from "@/lib/security-headers";

const SUPABASE_URL = "https://abcdefghijklmnop.supabase.co";

function directives(csp: string): Map<string, string[]> {
  return new Map(
    csp.split(";").map((part) => {
      const [name = "", ...values] = part.trim().split(/\s+/);
      return [name, values];
    }),
  );
}

describe("httpOrigin", () => {
  it.each([
    [SUPABASE_URL, SUPABASE_URL],
    [`${SUPABASE_URL}/rest/v1?x=1`, SUPABASE_URL],
    ["  http://127.0.0.1:54321  ", "http://127.0.0.1:54321"],
  ])("%s → %s", (value, expected) => {
    expect(httpOrigin(value)).toBe(expected);
  });

  it.each([undefined, "", "no es una url", "javascript:alert(1)", "ftp://example.com"])("%s → null", (value) => {
    expect(httpOrigin(value)).toBeNull();
  });
});

describe("buildContentSecurityPolicy", () => {
  it("producción: restrictiva salvo los estilos y scripts en línea que necesitan Next y next-themes", () => {
    const csp = directives(buildContentSecurityPolicy({ supabaseUrl: SUPABASE_URL, isDev: false }));
    expect(csp.get("default-src")).toEqual(["'self'"]);
    expect(csp.get("script-src")).toEqual(["'self'", "'unsafe-inline'"]);
    expect(csp.get("style-src")).toEqual(["'self'", "'unsafe-inline'"]);
    expect(csp.get("img-src")).toEqual(["'self'", "data:", "blob:"]);
    expect(csp.get("font-src")).toEqual(["'self'"]);
    expect(csp.get("connect-src")).toEqual(["'self'", SUPABASE_URL]);
    expect(csp.get("frame-ancestors")).toEqual(["'none'"]);
    expect(csp.get("base-uri")).toEqual(["'self'"]);
    expect(csp.get("form-action")).toEqual(["'self'"]);
    expect(csp.get("object-src")).toEqual(["'none'"]);
  });

  it("solo next dev permite 'unsafe-eval'", () => {
    expect(directives(buildContentSecurityPolicy({ isDev: true })).get("script-src")).toContain("'unsafe-eval'");
    expect(directives(buildContentSecurityPolicy({ isDev: false })).get("script-src")).not.toContain("'unsafe-eval'");
  });

  it("sin URL de Supabase válida, connect-src se queda en 'self'", () => {
    for (const supabaseUrl of [undefined, "", "no es una url"]) {
      expect(directives(buildContentSecurityPolicy({ supabaseUrl, isDev: false })).get("connect-src")).toEqual([
        "'self'",
      ]);
    }
  });
});

describe("buildSecurityHeaders", () => {
  it("incluye CSP, anti-iframe, nosniff, Referrer-Policy y Permissions-Policy", () => {
    const headers = new Map(
      buildSecurityHeaders({ supabaseUrl: SUPABASE_URL, isDev: false }).map((header) => [header.key, header.value]),
    );
    expect(headers.get("Content-Security-Policy")).toContain("frame-ancestors 'none'");
    expect(headers.get("X-Frame-Options")).toBe("DENY");
    expect(headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(headers.get("Referrer-Policy")).toBe("strict-origin-when-cross-origin");
    expect(headers.get("Permissions-Policy")).toBe("camera=(), microphone=(), geolocation=(), payment=(), usb=()");
  });
});

describe("next.config.ts: cabeceras de seguridad", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  async function loadConfig(phase: string) {
    vi.resetModules();
    const { default: buildConfig } = await import("../../next.config");
    return buildConfig(phase);
  }

  it.each([PHASE_PRODUCTION_BUILD, PHASE_PRODUCTION_SERVER])(
    "%s: sin X-Powered-By y con las cabeceras en todas las rutas",
    async (phase) => {
      vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", SUPABASE_URL);
      const config = await loadConfig(phase);
      expect(config.poweredByHeader).toBe(false);
      const rules = (await config.headers?.()) ?? [];
      expect(rules).toEqual([
        { source: "/:path*", headers: buildSecurityHeaders({ supabaseUrl: SUPABASE_URL, isDev: false }) },
      ]);
    },
  );

  it("next dev añade 'unsafe-eval' para React en desarrollo", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", SUPABASE_URL);
    const config = await loadConfig(PHASE_DEVELOPMENT_SERVER);
    const rules = (await config.headers?.()) ?? [];
    expect(rules[0]?.headers).toEqual(buildSecurityHeaders({ supabaseUrl: SUPABASE_URL, isDev: true }));
  });
});
