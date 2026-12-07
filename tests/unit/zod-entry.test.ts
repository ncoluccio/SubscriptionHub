/**
 * QA-014 (etapa 9): Zod se configura sin JIT (`src/lib/zod.ts`) para que la CSP de producción,
 * sin `'unsafe-eval'`, no registre una violación en cada carga de página. Comprueba que todo el
 * código de `src/` importa Zod en tiempo de ejecución solo a través de ese módulo, que la
 * configuración está activa al cargar los esquemas y que Zod ya no intenta `new Function`.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

import { afterEach, describe, expect, it, vi } from "vitest";

const SRC = path.resolve(__dirname, "../../src");
const ENTRY = path.join(SRC, "lib", "zod.ts");

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const file = path.join(dir, name);
    if (statSync(file).isDirectory()) return sourceFiles(file);
    return /\.(ts|tsx)$/.test(name) ? [file] : [];
  });
}

/** Importaciones de valor de "zod" o "zod/…" (las `import type` no llegan al bundle). */
const RUNTIME_ZOD_IMPORT = /^\s*import\s+(?!type\b)[^;]*?from\s+["']zod(?:\/[^"']*)?["']/m;

describe("punto de entrada de Zod (QA-014)", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.resetModules();
  });

  it("ningún módulo de src/ importa Zod en tiempo de ejecución salvo src/lib/zod.ts", () => {
    const offenders = sourceFiles(SRC)
      .filter((file) => file !== ENTRY && RUNTIME_ZOD_IMPORT.test(readFileSync(file, "utf8")))
      .map((file) => path.relative(SRC, file));
    expect(offenders).toEqual([]);
  });

  it("el patrón detecta una importación directa y deja pasar las de tipos", () => {
    expect(RUNTIME_ZOD_IMPORT.test('import { z } from "zod";')).toBe(true);
    expect(RUNTIME_ZOD_IMPORT.test("import * as core from 'zod/v4/core';")).toBe(true);
    expect(RUNTIME_ZOD_IMPORT.test('import type { z } from "zod";')).toBe(false);
    expect(RUNTIME_ZOD_IMPORT.test('import { z } from "@/lib/zod";')).toBe(false);
  });

  it("al cargar los esquemas, jitless está activo y Zod no intenta new Function al validar objetos", async () => {
    vi.resetModules();
    const functionSpy = vi.spyOn(globalThis, "Function");
    const { z } = await import("@/lib/zod");
    const { createCategorySchema } = await import("@/features/categories/schemas");

    expect(z.config().jitless).toBe(true);
    const schema = z.object({ name: z.string(), count: z.number().int() });
    expect(schema.safeParse({ name: "a", count: 1 }).success).toBe(true);
    expect(schema.safeParse({ name: "a", count: 1.5 }).success).toBe(false);
    expect(createCategorySchema.safeParse({ name: "Viajes", color: "#123abc" }).success).toBe(true);
    expect(functionSpy).not.toHaveBeenCalled();
  });
});
