/**
 * Limpieza de los usuarios anónimos del modo demo (etapa 12) en la misma sentencia que las
 * cuentas de la suite (`buildPurgeTestUsersSql`). Las cuentas registradas que no siguen el
 * patrón de la suite nunca coinciden.
 */
import { describe, expect, it } from "vitest";

import { ANONYMOUS_USERS_CONDITION, buildPurgeTestUsersSql } from "../integration/helpers/test-users-cleanup";

describe("buildPurgeTestUsersSql: usuarios anónimos del modo demo", () => {
  const sql = buildPurgeTestUsersSql();

  it("añade la condición de usuarios anónimos sin email con OR tras la del patrón de la suite", () => {
    expect(ANONYMOUS_USERS_CONDITION).toBe("or (is_anonymous is true and email is null)");
    const lines = sql.split("\n").map((line) => line.trim());
    const patternLine = lines.findIndex((line) => line.startsWith("where email ~ "));
    const seedLine = lines.findIndex((line) => line.startsWith("and email not in ("));
    const anonymousLine = lines.indexOf(ANONYMOUS_USERS_CONDITION);
    expect(patternLine).toBeGreaterThanOrEqual(0);
    expect(seedLine).toBe(patternLine + 1);
    expect(anonymousLine).toBe(seedLine + 1);
  });

  it("sigue siendo una única sentencia DELETE sobre auth.users, sin comillas nuevas ni comodines", () => {
    expect(sql.match(/\bdelete\b/gi)).toHaveLength(1);
    expect(ANONYMOUS_USERS_CONDITION).not.toMatch(/'|\blike\b|%/i);
  });

  it("la condición de anónimos exige is_anonymous verdadero (nunca borra cuentas registradas)", () => {
    expect(ANONYMOUS_USERS_CONDITION).toMatch(/is_anonymous is true/);
    expect(ANONYMOUS_USERS_CONDITION).toMatch(/email is null/);
    expect(ANONYMOUS_USERS_CONDITION).not.toMatch(/\bnot\b/i);
  });
});
