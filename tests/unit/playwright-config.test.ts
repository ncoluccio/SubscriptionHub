/**
 * Regresión H5 (etapa 1), añadida por Testing en la revisión 1.2:
 * `tests/unit/next-env-loading.test.ts` fija el comportamiento de @next/env, pero no
 * comprueba que el servidor de E2E se arranque realmente con NODE_ENV=test. Este test
 * fija la configuración de `playwright.config.ts` (falla si se elimina NODE_ENV=test o
 * si las variables de Supabase dejan de fijarse explícitamente).
 */
import { describe, expect, it } from "vitest";

describe("playwright.config.ts: servidor de E2E", () => {
  it("arranca la app con NODE_ENV=test y fija siempre las variables de Supabase", async () => {
    const { default: config } = await import("../../playwright.config");

    const webServer = Array.isArray(config.webServer) ? config.webServer[0] : config.webServer;
    const baseURL = new URL(config.use?.baseURL ?? "");
    if (baseURL.hostname !== "localhost" && baseURL.hostname !== "127.0.0.1") {
      // Contra una URL remota (E2E_BASE_URL) Playwright no arranca servidor propio.
      expect(webServer).toBeUndefined();
      return;
    }
    expect(webServer).toBeDefined();
    expect(webServer?.env?.NODE_ENV).toBe("test");
    expect(webServer?.env).toHaveProperty("NEXT_PUBLIC_SUPABASE_URL");
    expect(webServer?.env).toHaveProperty("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY");
  });
});
