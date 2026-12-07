import { afterEach, describe, expect, it, vi } from "vitest";

import { DEFAULT_SITE_URL, MISSING_SITE_URL_WARNING, getSiteUrl, resetSiteUrlWarning } from "@/lib/site-url";

describe("getSiteUrl", () => {
  afterEach(() => {
    resetSiteUrlWarning();
  });

  it("devuelve el origen de la URL configurada", () => {
    expect(getSiteUrl("https://subscriptionhub.example.com/ruta?x=1")).toBe("https://subscriptionhub.example.com");
    expect(getSiteUrl(" http://localhost:3000 ")).toBe("http://localhost:3000");
  });

  it.each([undefined, "", "   ", "no es una url", "javascript:alert(1)", "ftp://example.com"])(
    "usa la URL local por defecto si el valor falta o no es http(s) (%j)",
    (value) => {
      expect(getSiteUrl(value)).toBe(DEFAULT_SITE_URL);
    },
  );

  it("fuera de producción (tests, desarrollo) no avisa al usar el valor por defecto", () => {
    const warn = vi.fn();
    expect(getSiteUrl(undefined, { production: false, warn })).toBe(DEFAULT_SITE_URL);
    expect(warn).not.toHaveBeenCalled();
  });

  it("con NODE_ENV=test (Vitest) el valor por defecto de `production` es falso", () => {
    const warn = vi.fn();
    getSiteUrl(undefined, { warn });
    expect(warn).not.toHaveBeenCalled();
  });

  it.each([undefined, "", "no es una url", "javascript:alert(1)"])(
    "en producción avisa claramente (una sola vez) si falta o no es válida (%j)",
    (value) => {
      const warn = vi.fn();
      expect(getSiteUrl(value, { production: true, warn })).toBe(DEFAULT_SITE_URL);
      expect(getSiteUrl(value, { production: true, warn })).toBe(DEFAULT_SITE_URL);
      expect(warn).toHaveBeenCalledTimes(1);
      expect(warn).toHaveBeenCalledWith(MISSING_SITE_URL_WARNING);
      expect(MISSING_SITE_URL_WARNING).toContain("NEXT_PUBLIC_SITE_URL");
    },
  );

  it("en producción con una URL válida no avisa", () => {
    const warn = vi.fn();
    expect(getSiteUrl("https://subscriptionhub.example.com", { production: true, warn })).toBe(
      "https://subscriptionhub.example.com",
    );
    expect(warn).not.toHaveBeenCalled();
  });

  it("por defecto avisa con console.warn", () => {
    const spy = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    try {
      getSiteUrl("", { production: true });
      expect(spy).toHaveBeenCalledWith(MISSING_SITE_URL_WARNING);
    } finally {
      spy.mockRestore();
    }
  });
});
