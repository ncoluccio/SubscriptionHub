/**
 * globalSetup de `npm run test:integration` (Testing, revisión 2.2).
 *
 * Ejercita el `setup`/`teardown` reales con el `.env.test.local` de un directorio
 * temporal y `node:child_process` simulado: sin red, sin CLI y sin base de datos.
 * - Destino no local: no se invoca ningún proceso (no se borra nada).
 * - Destino local: se invoca la CLI con Node, sin shell y sin `--remote`/`--linked`/`--db-url`.
 */
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const execFileSync = vi.hoisted(() => vi.fn());
vi.mock("node:child_process", () => ({ execFileSync }));

import { setup, teardown } from "../integration/global-setup";

const ENV_KEYS = [
  "SUPABASE_ENV",
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
  "SUPABASE_TEST_PROJECT_REF",
  "SUPABASE_PRODUCTION_PROJECT_REF",
] as const;

let dir: string;
let savedEnv: Record<string, string | undefined>;

function writeTestEnv(lines: string[]): void {
  writeFileSync(join(dir, ".env.test.local"), `${lines.join("\n")}\n`);
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "shub-global-setup-"));
  savedEnv = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));
  for (const key of ENV_KEYS) delete process.env[key];
  vi.spyOn(process, "cwd").mockReturnValue(dir);
  vi.spyOn(console, "info").mockImplementation(() => undefined);
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  execFileSync.mockReset();
});

afterEach(() => {
  vi.restoreAllMocks();
  for (const key of ENV_KEYS) {
    const value = savedEnv[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  rmSync(dir, { recursive: true, force: true });
});

describe("globalSetup de integración: limpieza de cuentas de prueba", () => {
  it("con destino remoto de pruebas no ejecuta ningún proceso y lo indica", () => {
    writeTestEnv([
      "SUPABASE_ENV=test",
      "NEXT_PUBLIC_SUPABASE_URL=https://zzzzzzzzzzzzzzzzzzzz.supabase.co",
      "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_ficticia",
      "SUPABASE_TEST_PROJECT_REF=zzzzzzzzzzzzzzzzzzzz",
    ]);

    setup();
    teardown();

    expect(execFileSync).not.toHaveBeenCalled();
    expect(console.warn).toHaveBeenCalledWith(expect.stringMatching(/^\[limpieza inicio\] omitida: destino no local/));
    expect(console.warn).toHaveBeenCalledWith(expect.stringMatching(/^\[limpieza fin\] omitida: destino no local/));
  });

  it("con un destino no permitido aborta antes de ejecutar ningún proceso", () => {
    writeTestEnv([
      "SUPABASE_ENV=test",
      "NEXT_PUBLIC_SUPABASE_URL=https://zzzzzzzzzzzzzzzzzzzz.supabase.co",
      "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_ficticia",
    ]);

    expect(() => setup()).toThrow(/Pruebas con base de datos abortadas/);
    expect(execFileSync).not.toHaveBeenCalled();
  });

  it("con Supabase local invoca la CLI con Node, sin shell y sin destino remoto", () => {
    writeTestEnv([
      "SUPABASE_ENV=test",
      "NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321",
      "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_ficticia",
    ]);
    execFileSync.mockReturnValue('[{"deleted":3}]');

    setup();

    expect(execFileSync).toHaveBeenCalledTimes(1);
    const [command, args, options] = execFileSync.mock.calls[0] as [string, string[], Record<string, unknown>];
    expect(command).toBe(process.execPath);
    expect(args[0]).toBe(join(dir, "node_modules", "supabase", "dist", "supabase.js"));
    expect(args.slice(1, 3)).toEqual(["db", "query"]);
    for (const arg of args) expect(arg).not.toMatch(/^--(remote|linked|db-url|stack|workdir)/);
    expect(options.shell).toBeUndefined();
    expect(args.at(-1)).toMatch(/delete from auth\.users/);
    expect(console.info).toHaveBeenCalledWith(expect.stringMatching(/^\[limpieza inicio\] .*: 3$/));
  });

  it("si la CLI devuelve una respuesta inesperada, falla con un error claro", () => {
    writeTestEnv([
      "SUPABASE_ENV=test",
      "NEXT_PUBLIC_SUPABASE_URL=http://localhost:54321",
      "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_ficticia",
    ]);
    execFileSync.mockReturnValue("[]");

    expect(() => teardown()).toThrow(/Respuesta inesperada al limpiar las cuentas de prueba/);
  });
});
