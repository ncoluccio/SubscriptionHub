import { describe, expect, it, vi } from "vitest";

import type { SupabaseTestEnv } from "../helpers/test-env";
import {
  SEED_USER_EMAILS,
  TEST_USER_EMAIL_PREFIX,
  buildPurgeTestUsersSql,
  buildTestUserEmail,
  isSuiteTestUserEmail,
  purgeSuiteTestUsers,
} from "../integration/helpers/test-users-cleanup";

const localEnv: SupabaseTestEnv = { supabaseUrl: "http://127.0.0.1:54321", publishableKey: "pk", target: "local" };
const remoteEnv: SupabaseTestEnv = {
  supabaseUrl: "https://abcdefghijklmnopqrst.supabase.co",
  publishableKey: "pk",
  target: "remote",
};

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
  ])("rechaza etiquetas o sufijos con caracteres no permitidos (%s, %s)", (label, suffix) => {
    expect(() => buildTestUserEmail(label, suffix)).toThrow(/no válidos/);
  });
});

describe("isSuiteTestUserEmail", () => {
  it.each([...SEED_USER_EMAILS, "otro@example.test", "shub-it-x@example.com", "x-shub-it-a@example.test"])(
    "no considera de la suite %s",
    (email) => {
      expect(isSuiteTestUserEmail(email)).toBe(false);
    },
  );
});

describe("buildPurgeTestUsersSql", () => {
  const sql = buildPurgeTestUsersSql();

  it("solo borra de auth.users los emails con el prefijo y el dominio de la suite", () => {
    expect(sql).toContain("delete from auth.users");
    expect(sql).toContain(`left(lower(email), ${TEST_USER_EMAIL_PREFIX.length}) = '${TEST_USER_EMAIL_PREFIX}'`);
    expect(sql).toContain("right(lower(email), 13) = '@example.test'");
  });

  it("excluye explícitamente las cuentas del seed", () => {
    expect(sql).toContain("not in ('ana@example.test', 'bruno@example.test')");
  });

  it("no usa comodines de LIKE ni borra nada más", () => {
    expect(sql).not.toMatch(/\blike\b/i);
    expect(sql.match(/\bdelete\b/gi)).toHaveLength(1);
  });
});

describe("purgeSuiteTestUsers", () => {
  it("con destino local ejecuta el borrado y devuelve cuántas cuentas borró", () => {
    const run = vi.fn(() => [{ deleted: 8 }]);
    expect(purgeSuiteTestUsers(localEnv, run)).toEqual({ purged: true, deleted: 8 });
    expect(run).toHaveBeenCalledExactlyOnceWith(buildPurgeTestUsersSql());
  });

  it("con destino no local no ejecuta nada y lo indica", () => {
    const run = vi.fn(() => [{ deleted: 99 }]);
    const result = purgeSuiteTestUsers(remoteEnv, run);
    expect(run).not.toHaveBeenCalled();
    expect(result).toEqual({ purged: false, reason: expect.stringMatching(/destino no local/) });
  });

  it.each([[[]], [[{ deleted: "8" }]], [{ deleted: 8 }], [null]])(
    "falla con un mensaje claro si la respuesta es inesperada (%j)",
    (rows) => {
      expect(() => purgeSuiteTestUsers(localEnv, () => rows)).toThrow(/Respuesta inesperada/);
    },
  );
});
