/**
 * Regresión H5 (etapa 1): el servidor de E2E (`playwright.config.ts`, `webServer`)
 * arranca `next build` y `next start` con NODE_ENV=test para que Next.js no cargue
 * `.env.local`. Este test fija ese comportamiento de `@next/env` (el cargador que usa
 * Next.js) para detectar un cambio al actualizar Next.
 */
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { loadEnvConfig, resetEnv, updateInitialEnv } from "@next/env";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const silentLog = { info: () => undefined, error: () => undefined };

describe("carga de archivos .env por Next.js", () => {
  const originalNodeEnv = process.env.NODE_ENV;
  let dir: string;

  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), "subscriptionhub-next-env-"));
    writeFileSync(join(dir, ".env.local"), "SUBSCRIPTIONHUB_PROBE_LOCAL=desarrollo\n");
    writeFileSync(join(dir, ".env.test.local"), "SUBSCRIPTIONHUB_PROBE_TEST=pruebas\n");
    // Primera carga: @next/env guarda aquí la instantánea inicial de process.env.
    loadEnvConfig(dir, false, silentLog, true);
  });

  afterAll(() => {
    // Restaura process.env al estado previo a la primera carga.
    updateInitialEnv({ NODE_ENV: originalNodeEnv });
    resetEnv();
    rmSync(dir, { recursive: true, force: true });
  });

  it("con NODE_ENV=test no carga .env.local (servidor de E2E)", () => {
    expect(process.env.NODE_ENV).toBe("test");

    const { loadedEnvFiles, combinedEnv } = loadEnvConfig(dir, false, silentLog, true);

    expect(loadedEnvFiles.map((file) => file.path)).toEqual([".env.test.local"]);
    expect(combinedEnv.SUBSCRIPTIONHUB_PROBE_LOCAL).toBeUndefined();
    expect(combinedEnv.SUBSCRIPTIONHUB_PROBE_TEST).toBe("pruebas");
  });

  it("control: con NODE_ENV=production (next start por defecto) sí cargaría .env.local", () => {
    updateInitialEnv({ NODE_ENV: "production" });

    const { loadedEnvFiles } = loadEnvConfig(dir, false, silentLog, true);

    expect(loadedEnvFiles.map((file) => file.path)).toEqual([".env.local"]);
  });
});
