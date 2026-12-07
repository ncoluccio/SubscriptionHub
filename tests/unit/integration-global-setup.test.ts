/**
 * globalSetup de `npm run test:integration` (Testing, revisión 2.2; actualizado en la
 * revisión 2.3: antes de borrar se compara el destino con `supabase status`, M2).
 *
 * Ejercita el `setup`/`teardown` reales con el `.env.test.local` de un directorio
 * temporal y `node:child_process` simulado: sin red, sin CLI y sin base de datos.
 * - Destino no local: no se invoca ningún proceso (no se borra nada).
 * - Destino local: se invoca la CLI con Node, sin shell y sin `--remote`/`--linked`/`--db-url`,
 *   primero `status -o json` y, solo si el stack coincide con el destino, `db query`.
 * - La salida de `supabase status` (con claves) nunca aparece en logs ni en errores.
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

/** Salida simulada de `supabase status -o json`, con claves ficticias que nunca deben aparecer. */
const STATUS_OUTPUT = JSON.stringify({
  API_URL: "http://127.0.0.1:54321",
  SECRET_KEY: "sb_secret_ficticia",
  SERVICE_ROLE_KEY: "eyJficticia",
  JWT_SECRET: "jwt-secret-ficticio",
});
const SECRET_MARKERS = /sb_secret|SECRET_KEY|SERVICE_ROLE|JWT_SECRET|eyJ/;

let dir: string;
let savedEnv: Record<string, string | undefined>;

function writeTestEnv(lines: string[]): void {
  writeFileSync(join(dir, ".env.test.local"), `${lines.join("\n")}\n`);
}

/** CLI simulada: `status` devuelve el stack en 127.0.0.1:54321; `db query` devuelve `queryOutput`. */
function mockCli(queryOutput: string): void {
  execFileSync.mockImplementation((_command: string, args: string[]) =>
    args[1] === "status" ? STATUS_OUTPUT : queryOutput,
  );
}

function assertNoSecretsLogged(): void {
  const logged = JSON.stringify([vi.mocked(console.info).mock.calls, vi.mocked(console.warn).mock.calls]);
  expect(logged).not.toMatch(SECRET_MARKERS);
}

function localEnv(url: string): string[] {
  return [
    "SUPABASE_ENV=test",
    `NEXT_PUBLIC_SUPABASE_URL=${url}`,
    "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_ficticia",
  ];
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

  it("con Supabase local consulta el stack de la CLI y luego borra; siempre con Node, sin shell y sin destino remoto", () => {
    writeTestEnv(localEnv("http://127.0.0.1:54321"));
    mockCli('[{"deleted":3}]');

    setup();

    expect(execFileSync).toHaveBeenCalledTimes(2);
    const calls = execFileSync.mock.calls as [string, string[], Record<string, unknown>][];
    for (const [command, args, options] of calls) {
      expect(command).toBe(process.execPath);
      expect(args[0]).toBe(join(dir, "node_modules", "supabase", "dist", "supabase.js"));
      for (const arg of args) expect(arg).not.toMatch(/^--(remote|linked|db-url|stack|workdir)/);
      expect(options.shell).toBeUndefined();
      expect(options.stdio).toEqual(["ignore", "pipe", "pipe"]);
    }
    expect(calls[0][1].slice(1)).toEqual(["status", "-o", "json"]);
    expect(calls[1][1].slice(1, 3)).toEqual(["db", "query"]);
    expect(calls[1][1].at(-1)).toMatch(/delete from auth\.users/);
    expect(console.info).toHaveBeenCalledWith(expect.stringMatching(/^\[limpieza inicio\] .*: 3$/));
    assertNoSecretsLogged();
  });

  it("si `db query` devuelve una respuesta inesperada (con el stack coincidente), falla con un error claro", () => {
    writeTestEnv(localEnv("http://localhost:54321"));
    mockCli("[]");

    let error: unknown;
    try {
      teardown();
    } catch (caught) {
      error = caught;
    }
    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).toMatch(/Respuesta inesperada al limpiar las cuentas de prueba/);
    expect((error as Error).message).not.toMatch(SECRET_MARKERS);
    expect(execFileSync).toHaveBeenCalledTimes(2);
  });

  it("con Supabase local en otro puerto que el stack de la CLI no invoca `db query`, lo indica y no falla", () => {
    writeTestEnv(localEnv("http://127.0.0.1:55321"));
    mockCli('[{"deleted":3}]');

    expect(() => setup()).not.toThrow();
    expect(() => teardown()).not.toThrow();

    expect(execFileSync).toHaveBeenCalledTimes(2);
    for (const [, args] of execFileSync.mock.calls as [string, string[]][]) {
      expect(args.slice(1)).toEqual(["status", "-o", "json"]);
    }
    expect(console.info).not.toHaveBeenCalled();
    expect(console.warn).toHaveBeenCalledWith(
      expect.stringMatching(
        /^\[limpieza inicio\] omitida: el stack local de la CLI \(http:\/\/127\.0\.0\.1:54321\) no es el destino .*55321/,
      ),
    );
    expect(console.warn).toHaveBeenCalledWith(expect.stringMatching(/^\[limpieza fin\] omitida: .*55321/));
    assertNoSecretsLogged();
  });

  it("si `supabase status` falla (stack parado), no invoca `db query`, no filtra su salida y no falla", () => {
    writeTestEnv(localEnv("http://127.0.0.1:54321"));
    execFileSync.mockImplementation(() => {
      throw Object.assign(new Error(`Command failed: ${STATUS_OUTPUT}`), { stdout: STATUS_OUTPUT });
    });

    expect(() => setup()).not.toThrow();

    expect(execFileSync).toHaveBeenCalledTimes(1);
    expect(console.warn).toHaveBeenCalledWith(
      expect.stringMatching(/^\[limpieza inicio\] omitida: no se pudo determinar el stack local de la CLI/),
    );
    assertNoSecretsLogged();
  });
});
