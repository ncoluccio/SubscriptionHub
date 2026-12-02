/**
 * Limpieza de las cuentas de prueba que crea `npm run test:integration`.
 *
 * Los datos de `public` los borra cada test con su propio cliente, pero borrar una
 * cuenta de `auth.users` exige privilegios que los tests no tienen (y no deben tener:
 * nunca service_role ni funciones SECURITY DEFINER). Por eso el `globalSetup` de
 * `vitest.integration.config.mts` borra, al inicio (huérfanos de ejecuciones
 * interrumpidas) y al final, las cuentas creadas por la suite:
 *
 * - Solo si la guardia identifica el destino como Supabase LOCAL. Con cualquier otro
 *   destino (proyecto remoto de pruebas) no hace nada y lo indica.
 * - Solo las cuentas cuyo email sigue el patrón exclusivo de la suite
 *   (`TEST_USER_EMAIL_PREFIX…@example.test`); nunca las del seed ni otras.
 * - Con `supabase db query` de la CLI (devDependency), que se conecta como `postgres`
 *   al Postgres del stack local del proyecto: no hay cadenas de conexión ni claves en
 *   el repositorio ni en variables de entorno. Es el mismo criterio que pgTAP
 *   (privilegios de `postgres` solo en local) y nunca se usa para aserciones.
 * - Borrar de `auth.users` arrastra en cascada (D3) cualquier dato residual en `public`.
 */
import { execFileSync } from "node:child_process";
import { join } from "node:path";

import type { SupabaseTestEnv } from "../../helpers/test-env";

/** Prefijo exclusivo de los emails de las cuentas creadas por la suite de integración. */
export const TEST_USER_EMAIL_PREFIX = "shub-it-";

/** Dominio reservado (RFC 2606) de todas las cuentas de prueba y del seed. */
export const TEST_USER_EMAIL_DOMAIN = "example.test";

/** Cuentas del seed (`supabase/seed.sql`): nunca se borran. */
export const SEED_USER_EMAILS = ["ana@example.test", "bruno@example.test"] as const;

/** Etiquetas permitidas en `createTestUser`: minúsculas, dígitos y guiones. */
const LABEL_PATTERN = /^[a-z0-9-]+$/;

/** Email único de una cuenta de la suite: `shub-it-<etiqueta>+<marca>@example.test`. */
export function buildTestUserEmail(label: string, uniqueSuffix: string): string {
  if (!LABEL_PATTERN.test(label) || !LABEL_PATTERN.test(uniqueSuffix)) {
    throw new Error(`Etiqueta o sufijo de usuario de prueba no válidos: "${label}", "${uniqueSuffix}".`);
  }
  return `${TEST_USER_EMAIL_PREFIX}${label}+${uniqueSuffix}@${TEST_USER_EMAIL_DOMAIN}`;
}

/** `true` si el email pertenece a una cuenta creada por la suite (mismo criterio que el SQL). */
export function isSuiteTestUserEmail(email: string): boolean {
  const normalized = email.toLowerCase();
  return (
    normalized.startsWith(TEST_USER_EMAIL_PREFIX) &&
    normalized.endsWith(`@${TEST_USER_EMAIL_DOMAIN}`) &&
    !(SEED_USER_EMAILS as readonly string[]).includes(normalized)
  );
}

/**
 * SQL que borra las cuentas de la suite y devuelve cuántas borró. El prefijo y el
 * dominio no contienen comodines de LIKE (`%`, `_`) ni comillas; aun así se usa
 * `left`/`right` para que la comparación sea literal.
 */
export function buildPurgeTestUsersSql(): string {
  const prefix = TEST_USER_EMAIL_PREFIX;
  const suffix = `@${TEST_USER_EMAIL_DOMAIN}`;
  const seed = SEED_USER_EMAILS.map((email) => `'${email}'`).join(", ");
  return [
    "with deleted as (",
    "  delete from auth.users",
    `  where left(lower(email), ${prefix.length}) = '${prefix}'`,
    `    and right(lower(email), ${suffix.length}) = '${suffix}'`,
    `    and lower(email) not in (${seed})`,
    "  returning 1",
    ")",
    "select count(*)::int as deleted from deleted",
  ].join("\n");
}

/** Ejecuta una consulta SQL y devuelve las filas resultantes. */
export type SqlRunner = (sql: string) => unknown;

/**
 * Ejecuta SQL contra el Postgres del Supabase LOCAL del proyecto con la CLI
 * (`supabase db query`, destino local por defecto; nunca se pasa `--remote`).
 * Se invoca el script de la CLI con el propio Node: sin shell, igual en Windows y Linux.
 */
export function runLocalSupabaseQuery(sql: string): unknown {
  const cli = join(process.cwd(), "node_modules", "supabase", "dist", "supabase.js");
  const stdout = execFileSync(process.execPath, [cli, "db", "query", "--agent", "no", "--output-format", "json", sql], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
  return JSON.parse(stdout);
}

function readDeletedCount(rows: unknown): number {
  if (Array.isArray(rows) && rows.length === 1) {
    const row: unknown = rows[0];
    if (typeof row === "object" && row !== null && "deleted" in row && typeof row.deleted === "number") {
      return row.deleted;
    }
  }
  throw new Error(`Respuesta inesperada al limpiar las cuentas de prueba: ${JSON.stringify(rows)}`);
}

export type PurgeResult = { purged: true; deleted: number } | { purged: false; reason: string };

/**
 * Borra las cuentas de la suite si (y solo si) el destino es el Supabase local.
 * `run` se inyecta en los tests unitarios; por defecto usa la CLI.
 */
export function purgeSuiteTestUsers(testEnv: SupabaseTestEnv, run: SqlRunner = runLocalSupabaseQuery): PurgeResult {
  if (testEnv.target !== "local") {
    return {
      purged: false,
      reason: `destino no local (${testEnv.supabaseUrl}): las cuentas de prueba no se borran automáticamente.`,
    };
  }
  return { purged: true, deleted: readDeletedCount(run(buildPurgeTestUsersSql())) };
}
