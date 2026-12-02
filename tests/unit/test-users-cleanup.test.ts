import { describe, expect, it, vi } from "vitest";

import type { SupabaseTestEnv } from "../helpers/test-env";
import {
  type LocalStackApiUrl,
  SEED_USER_EMAILS,
  SUITE_EMAIL_PATTERN_SOURCE,
  buildPurgeTestUsersSql,
  buildTestUserEmail,
  isSameLocalApi,
  isSuiteTestUserEmail,
  purgeSuiteTestUsers,
  readLocalStackApiUrl,
} from "../integration/helpers/test-users-cleanup";

const localEnv: SupabaseTestEnv = { supabaseUrl: "http://127.0.0.1:54321", publishableKey: "pk", target: "local" };
const remoteEnv: SupabaseTestEnv = {
  supabaseUrl: "https://abcdefghijklmnopqrst.supabase.co",
  publishableKey: "pk",
  target: "remote",
};

const sameStack = (): LocalStackApiUrl => ({ ok: true, apiUrl: "http://127.0.0.1:54321" });

describe("buildTestUserEmail", () => {
  it("genera emails con el patrón exclusivo de la suite", () => {
    const email = buildTestUserEmail("rls-ana", "1767225600000-1a2b3c4d");
    expect(email).toBe("shub-it-rls-ana+1767225600000-1a2b3c4d@example.test");
    expect(isSuiteTestUserEmail(email)).toBe(true);
  });

  it.each([
    ["Ana", "1"],
    ["ana_1", "1"],
    ["ana%", "1"],
    ["ana'", "1"],
    ["", "1"],
    ["ana", "x@y"],
    ["ana", ""],
    ["ana", "1+2"],
  ])("rechaza etiquetas o sufijos con caracteres no permitidos (%s, %s)", (label, suffix) => {
    expect(() => buildTestUserEmail(label, suffix)).toThrow(/no válidos/);
  });
});

describe("isSuiteTestUserEmail (M1: patrón exacto de buildTestUserEmail)", () => {
  it.each([
    "shub-it-a+1@example.test",
    "shub-it-rls-ana+1767225600000-1a2b3c4d@example.test",
    "shub-it---+-@example.test",
  ])("considera de la suite %s", (email) => {
    expect(isSuiteTestUserEmail(email)).toBe(true);
  });

  it.each([
    ...SEED_USER_EMAILS,
    "otro@example.test",
    "shub-it-x@example.com",
    "x-shub-it-a@example.test",
    // Regresiones de M1: con el criterio prefijo + dominio se consideraban de la suite.
    "shub-it-x@example.test",
    "shub-it-+1@example.test",
    "shub-it-a+@example.test",
    "shub-it-a+1+2@example.test",
    "shub-it-a_b+1@example.test",
    "shub-it-a%+1@example.test",
    "shub-it-a b+1@example.test",
    "shub-it-a+1@sub.example.test",
    "shub-it-a+1@exampleXtest",
    "shub-it-a+1@example.test\n",
    "SHUB-IT-UPPER+1@EXAMPLE.TEST",
    "shub-it-A+1@example.test",
    "shub-it-a+1@Example.test",
  ])("no considera de la suite %j", (email) => {
    expect(isSuiteTestUserEmail(email)).toBe(false);
  });

  it("todo email generado por buildTestUserEmail es de la suite", () => {
    for (const [label, suffix] of [
      ["a", "0"],
      ["categories-owner", "1767225600000-deadbeef"],
      ["-", "-"],
    ]) {
      expect(isSuiteTestUserEmail(buildTestUserEmail(label, suffix))).toBe(true);
    }
  });
});

describe("buildPurgeTestUsersSql", () => {
  const sql = buildPurgeTestUsersSql();

  it("borra de auth.users solo los emails que coinciden con el patrón exacto y anclado", () => {
    expect(sql).toContain("delete from auth.users");
    expect(SUITE_EMAIL_PATTERN_SOURCE).toBe("^shub-it-[a-z0-9-]+\\+[a-z0-9-]+@example\\.test$");
    expect(sql).toContain("where email ~ '^shub-it-[a-z0-9-]+\\+[a-z0-9-]+@example\\.test$'");
  });

  it("distingue mayúsculas: no usa lower() ni el operador ~* ni ilike", () => {
    expect(sql).not.toMatch(/lower\(|~\*|ilike/i);
  });

  it("excluye explícitamente las cuentas del seed", () => {
    expect(sql).toContain("email not in ('ana@example.test', 'bruno@example.test')");
  });

  it("es constante, sin LIKE ni más borrados que el de auth.users", () => {
    expect(buildPurgeTestUsersSql()).toBe(sql);
    expect(sql).not.toMatch(/\blike\b/i);
    expect(sql.match(/\bdelete\b/gi)).toHaveLength(1);
    expect(sql.match(/'/g)).toHaveLength(6);
  });
});

describe("readLocalStackApiUrl (M2)", () => {
  it("invoca `supabase status -o json` y devuelve solo API_URL", () => {
    const run = vi.fn(() =>
      JSON.stringify({ API_URL: "http://127.0.0.1:54321", SECRET_KEY: "sb_secret_ficticia", ANON_KEY: "x" }),
    );
    const result = readLocalStackApiUrl(run);
    expect(run).toHaveBeenCalledExactlyOnceWith(["status", "-o", "json"]);
    expect(result).toEqual({ ok: true, apiUrl: "http://127.0.0.1:54321" });
  });

  it.each([
    [
      "la CLI falla",
      () => {
        throw new Error("Command failed: sb_secret_ficticia");
      },
      /supabase status` falló/,
    ],
    ["la salida no es JSON", () => "SECRET_KEY=sb_secret_ficticia", /no es JSON válido/],
    ["falta API_URL", () => JSON.stringify({ SECRET_KEY: "sb_secret_ficticia" }), /no incluye API_URL/],
    ["API_URL no es texto", () => JSON.stringify({ API_URL: 54321 }), /no incluye API_URL/],
    ["la salida es null", () => "null", /no incluye API_URL/],
  ])("si %s, es indeterminado y el motivo no incluye la salida", (_case, run, reason) => {
    const result = readLocalStackApiUrl(run);
    expect(result).toEqual({ ok: false, reason: expect.stringMatching(reason) });
    expect(JSON.stringify(result)).not.toMatch(/sb_secret|SECRET_KEY/);
  });
});

describe("isSameLocalApi (M2)", () => {
  it.each([
    ["http://127.0.0.1:54321", "http://127.0.0.1:54321"],
    ["http://localhost:54321", "http://127.0.0.1:54321"],
    ["http://[::1]:54321/", "http://127.0.0.1:54321"],
    ["http://LOCALHOST:54321", "http://localhost:54321"],
    ["http://localhost", "http://127.0.0.1:80"],
  ])("%s y %s son el mismo destino", (testUrl, stackUrl) => {
    expect(isSameLocalApi(testUrl, stackUrl)).toBe(true);
  });

  it.each([
    ["http://127.0.0.1:55321", "http://127.0.0.1:54321"],
    ["https://127.0.0.1:54321", "http://127.0.0.1:54321"],
    ["http://127.0.0.1:54321", "http://192.168.1.10:54321"],
    ["http://otro-host:54321", "http://127.0.0.1:54321"],
    ["no es una url", "http://127.0.0.1:54321"],
    ["http://127.0.0.1:54321", ""],
  ])("%s y %s no son el mismo destino", (testUrl, stackUrl) => {
    expect(isSameLocalApi(testUrl, stackUrl)).toBe(false);
  });
});

describe("purgeSuiteTestUsers", () => {
  it("con destino local y el mismo stack de la CLI ejecuta el borrado y devuelve cuántas cuentas borró", () => {
    const run = vi.fn(() => [{ deleted: 8 }]);
    expect(purgeSuiteTestUsers(localEnv, run, sameStack)).toEqual({ purged: true, deleted: 8 });
    expect(run).toHaveBeenCalledExactlyOnceWith(buildPurgeTestUsersSql());
  });

  it("con destino no local no ejecuta nada (ni consulta el stack) y lo indica", () => {
    const run = vi.fn(() => [{ deleted: 99 }]);
    const readStack = vi.fn(sameStack);
    const result = purgeSuiteTestUsers(remoteEnv, run, readStack);
    expect(run).not.toHaveBeenCalled();
    expect(readStack).not.toHaveBeenCalled();
    expect(result).toEqual({ purged: false, reason: expect.stringMatching(/destino no local/) });
  });

  it("M2: si el stack local de la CLI tiene otro puerto, no borra nada y lo indica", () => {
    const run = vi.fn(() => [{ deleted: 99 }]);
    const otherPort = { ...localEnv, supabaseUrl: "http://127.0.0.1:55321" };
    const result = purgeSuiteTestUsers(otherPort, run, sameStack);
    expect(run).not.toHaveBeenCalled();
    expect(result).toEqual({
      purged: false,
      reason: expect.stringMatching(
        /stack local de la CLI \(http:\/\/127\.0\.0\.1:54321\) no es el destino de NEXT_PUBLIC_SUPABASE_URL \(http:\/\/127\.0\.0\.1:55321\)/,
      ),
    });
  });

  it("M2: si no se puede determinar el stack local de la CLI, no borra nada y lo indica", () => {
    const run = vi.fn(() => [{ deleted: 99 }]);
    const result = purgeSuiteTestUsers(localEnv, run, () => ({ ok: false, reason: "motivo de prueba" }));
    expect(run).not.toHaveBeenCalled();
    expect(result).toEqual({
      purged: false,
      reason: expect.stringMatching(/no se pudo determinar el stack local de la CLI: motivo de prueba/),
    });
  });

  it("M2: con runner de CLI inyectado de extremo a extremo (status coincide, luego borra)", () => {
    const cli = vi.fn((args: readonly string[]) =>
      args[0] === "status" ? JSON.stringify({ API_URL: "http://127.0.0.1:54321" }) : "",
    );
    const run = vi.fn(() => [{ deleted: 2 }]);
    const result = purgeSuiteTestUsers({ ...localEnv, supabaseUrl: "http://localhost:54321" }, run, () =>
      readLocalStackApiUrl(cli),
    );
    expect(result).toEqual({ purged: true, deleted: 2 });
    expect(cli).toHaveBeenCalledExactlyOnceWith(["status", "-o", "json"]);
  });

  it.each([[[]], [[{ deleted: "8" }]], [{ deleted: 8 }], [null]])(
    "falla con un mensaje claro si la respuesta es inesperada (%j)",
    (rows) => {
      expect(() => purgeSuiteTestUsers(localEnv, () => rows, sameStack)).toThrow(/Respuesta inesperada/);
    },
  );
});
