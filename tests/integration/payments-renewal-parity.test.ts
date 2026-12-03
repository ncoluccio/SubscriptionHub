/**
 * Paridad TS/SQL del avance de la renovación tras un pago (etapa 6, ARCHITECTURE §12.10).
 *
 * Evalúa `private.add_billing_period` en el Postgres del Supabase LOCAL (CLI
 * `supabase db query`, como `postgres`: la función no es ejecutable por la API) con los
 * casos y las cadenas del fixture compartido `tests/fixtures/renewal-parity.ts`, y exige
 * exactamente el mismo resultado que `nextBillingDateAfter` (TypeScript), que es lo que
 * la interfaz muestra en la previsualización.
 *
 * Solo se ejecuta contra el stack local del proyecto: si el destino de pruebas no es local
 * o no es el mismo stack que usa la CLI, falla con un motivo claro (no se omite).
 */
import { beforeAll, describe, expect, it } from "vitest";

import {
  buildSqlRenewalParityQuery,
  buildTsRenewalChains,
  chainKey,
  RENEWAL_PARITY_EXPECTED,
} from "../fixtures/renewal-parity";

import { testEnv } from "./helpers/supabase";
import { isSameLocalApi, readLocalStackApiUrl, runLocalSupabaseQuery } from "./helpers/test-users-cleanup";

interface SqlParityRow {
  kind: "chain" | "explicit";
  start_date: string;
  cycle: string;
  n: number;
  period: string;
}

function isSqlParityRow(value: unknown): value is SqlParityRow {
  return (
    typeof value === "object" &&
    value !== null &&
    "kind" in value &&
    (value.kind === "chain" || value.kind === "explicit") &&
    "start_date" in value &&
    typeof value.start_date === "string" &&
    "cycle" in value &&
    typeof value.cycle === "string" &&
    "n" in value &&
    typeof value.n === "number" &&
    "period" in value &&
    typeof value.period === "string"
  );
}

let rows: SqlParityRow[];

beforeAll(() => {
  if (testEnv.target !== "local") {
    throw new Error("La paridad TS/SQL solo se ejecuta contra el Supabase local de pruebas (destino remoto).");
  }
  const stack = readLocalStackApiUrl();
  if (!stack.ok) throw new Error(`No se pudo comprobar el Supabase local: ${stack.reason}`);
  if (!isSameLocalApi(testEnv.supabaseUrl, stack.apiUrl)) {
    throw new Error("El destino de pruebas no es el mismo Supabase local que usa la CLI.");
  }
  const result = runLocalSupabaseQuery(buildSqlRenewalParityQuery());
  if (!Array.isArray(result) || !result.every(isSqlParityRow)) {
    throw new Error("Respuesta inesperada de la consulta de paridad.");
  }
  rows = result;
}, 60_000);

describe("paridad TS/SQL de la renovación tras un pago", () => {
  it("los casos explícitos dan en SQL el valor esperado (el mismo que en TypeScript)", () => {
    const explicit = rows.filter((row) => row.kind === "explicit").sort((a, b) => a.n - b.n);
    expect(explicit).toHaveLength(RENEWAL_PARITY_EXPECTED.length);
    expect(explicit.map((row) => `${row.start_date}|${row.cycle}|${row.period}`)).toEqual(
      RENEWAL_PARITY_EXPECTED.map((item) => `${item.period}|${item.cycle}|${item.expected}`),
    );
  });

  it("las cadenas de renovaciones coinciden paso a paso con TypeScript", () => {
    // Misma clave que `chainKey` (start|cycle|n); el ciclo de SQL llega como texto.
    const ts = new Map(buildTsRenewalChains().map((step) => [chainKey(step), step.period]));
    const sql = new Map(
      rows.filter((row) => row.kind === "chain").map((row) => [`${row.start_date}|${row.cycle}|${row.n}`, row.period]),
    );

    expect(sql.size).toBe(ts.size);
    expect(Object.fromEntries(sql)).toEqual(Object.fromEntries(ts));
  });
});
