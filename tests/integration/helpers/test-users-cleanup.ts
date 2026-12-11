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
 * - Solo si el stack local que usa la CLI (`API_URL` de `supabase status`) es el mismo
 *   destino que `NEXT_PUBLIC_SUPABASE_URL` (host de loopback, mismo esquema y puerto).
 *   Si no coincide o no se puede determinar, no borra nada y lo indica.
 * - Solo las cuentas cuyo email coincide EXACTAMENTE con el patrón que genera
 *   `buildTestUserEmail` (`shub-it-<etiqueta>+<marca>@example.test`, etiqueta y marca
 *   con `[a-z0-9-]+`, distinguiendo mayúsculas); nunca las del seed ni otras.
 * - Desde la etapa 12 (modo demo), también los usuarios ANÓNIMOS sin email
 *   (`ANONYMOUS_USERS_CONDITION`), con las mismas salvaguardas; nunca una cuenta registrada.
 * - Con la CLI (devDependency): `supabase db query` se conecta como `postgres` al
 *   Postgres del stack local del proyecto; no hay cadenas de conexión ni claves en el
 *   repositorio ni en variables de entorno. De `supabase status` solo se lee `API_URL`;
 *   su salida (que incluye claves locales) nunca se imprime. Es el mismo criterio que
 *   pgTAP (privilegios de `postgres` solo en local) y nunca se usa para aserciones.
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

/** Clase de caracteres de etiquetas y marcas: minúsculas ASCII, dígitos y guiones. */
const LABEL_CHARS = "[a-z0-9-]";

/** Etiquetas y marcas permitidas en `buildTestUserEmail`. */
const LABEL_PATTERN = new RegExp(`^${LABEL_CHARS}+$`);

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Patrón exacto de los emails de la suite, compartido por `isSuiteTestUserEmail` (JS) y
 * por el SQL de borrado (operador `~` de PostgreSQL): `^`, `$`, la clase `[a-z0-9-]`,
 * `+` y los escapes `\+` y `\.` significan lo mismo en ambos motores.
 *
 * Distingue mayúsculas: `buildTestUserEmail` solo genera minúsculas y GoTrue guarda los
 * emails en minúsculas, así que una cuenta con mayúsculas no la ha creado la suite y no
 * se toca (criterio más estricto, nunca más amplio que el patrón documentado).
 */
export const SUITE_EMAIL_PATTERN_SOURCE = `^${escapeRegex(TEST_USER_EMAIL_PREFIX)}${LABEL_CHARS}+\\+${LABEL_CHARS}+@${escapeRegex(TEST_USER_EMAIL_DOMAIN)}$`;

const SUITE_EMAIL_PATTERN = new RegExp(SUITE_EMAIL_PATTERN_SOURCE);

/** Email único de una cuenta de la suite: `shub-it-<etiqueta>+<marca>@example.test`. */
export function buildTestUserEmail(label: string, uniqueSuffix: string): string {
  if (!LABEL_PATTERN.test(label) || !LABEL_PATTERN.test(uniqueSuffix)) {
    throw new Error(`Etiqueta o sufijo de usuario de prueba no válidos: "${label}", "${uniqueSuffix}".`);
  }
  return `${TEST_USER_EMAIL_PREFIX}${label}+${uniqueSuffix}@${TEST_USER_EMAIL_DOMAIN}`;
}

/** `true` si el email tiene exactamente la forma que genera `buildTestUserEmail` (mismo criterio que el SQL). */
export function isSuiteTestUserEmail(email: string): boolean {
  return SUITE_EMAIL_PATTERN.test(email) && !(SEED_USER_EMAILS as readonly string[]).includes(email);
}

/**
 * Condición de los usuarios ANÓNIMOS (modo demo, etapa 12): `is_anonymous` y sin email. Los
 * tests de integración y E2E del modo demo crean usuarios anónimos que no tienen email (no
 * pueden seguir el patrón de la suite) y que los clientes de los tests no pueden borrar. En
 * el Supabase LOCAL se borran todos con la misma limpieza: son cuentas temporales por diseño
 * (la tarea `purge-expired-demo-users` las borra a las 24 h) y el seed no tiene ninguna. Las
 * cuentas registradas (`is_anonymous = false`) nunca coinciden. Sin comillas ni comodines.
 */
export const ANONYMOUS_USERS_CONDITION = "or (is_anonymous is true and email is null)";

/**
 * SQL constante (sin interpolar emails) que borra las cuentas de la suite (y los usuarios
 * anónimos del modo demo, `ANONYMOUS_USERS_CONDITION`) y devuelve cuántas borró. Usa una
 * expresión regular anclada en lugar de LIKE, así que no hay comodines implícitos. La
 * exclusión del seed es redundante con el patrón y se mantiene como defensa adicional. Una
 * cuenta sin email (`null`) nunca coincide con el patrón; solo se borra si es anónima.
 */
export function buildPurgeTestUsersSql(): string {
  if (SUITE_EMAIL_PATTERN_SOURCE.includes("'")) {
    throw new Error("El patrón de emails de la suite no puede contener comillas.");
  }
  const seed = SEED_USER_EMAILS.map((email) => `'${email}'`).join(", ");
  return [
    "with deleted as (",
    "  delete from auth.users",
    `  where email ~ '${SUITE_EMAIL_PATTERN_SOURCE}'`,
    `    and email not in (${seed})`,
    // AND tiene más precedencia que OR: (patrón y no seed) o (anónimo sin email).
    `    ${ANONYMOUS_USERS_CONDITION}`,
    "  returning 1",
    ")",
    "select count(*)::int as deleted from deleted",
  ].join("\n");
}

/** Ejecuta una consulta SQL y devuelve las filas resultantes. */
export type SqlRunner = (sql: string) => unknown;

/** Ejecuta la CLI de Supabase con los argumentos dados y devuelve su salida estándar. */
export type CliRunner = (args: readonly string[]) => string;

/**
 * Ejecuta la CLI de Supabase del proyecto (devDependency) con el propio Node: sin shell,
 * igual en Windows y Linux. Nunca se pasan `--remote`, `--linked` ni `--db-url`. La
 * salida se captura (no se hereda), así que nada de lo que imprima llega al log.
 */
export function runLocalSupabaseCli(args: readonly string[]): string {
  const cli = join(process.cwd(), "node_modules", "supabase", "dist", "supabase.js");
  return execFileSync(process.execPath, [cli, ...args], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
}

/** Ejecuta SQL contra el Postgres del Supabase LOCAL del proyecto (`supabase db query`, destino local por defecto). */
export function runLocalSupabaseQuery(sql: string): unknown {
  return JSON.parse(runLocalSupabaseCli(["db", "query", "--agent", "no", "--output-format", "json", sql]));
}

/** `API_URL` del stack local que usa la CLI, o el motivo por el que no se pudo determinar. */
export type LocalStackApiUrl = { ok: true; apiUrl: string } | { ok: false; reason: string };

/**
 * Lee el `API_URL` del stack local que usa la CLI (`supabase status -o json`). Solo
 * extrae ese campo: la salida completa incluye claves locales y nunca se devuelve ni se
 * imprime (tampoco en los motivos de error).
 */
export function readLocalStackApiUrl(run: CliRunner = runLocalSupabaseCli): LocalStackApiUrl {
  let stdout: string;
  try {
    stdout = run(["status", "-o", "json"]);
  } catch {
    return { ok: false, reason: "`supabase status` falló (¿está arrancado el Supabase local del proyecto?)" };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(stdout);
  } catch {
    return { ok: false, reason: "la salida de `supabase status` no es JSON válido" };
  }
  if (typeof parsed === "object" && parsed !== null && "API_URL" in parsed && typeof parsed.API_URL === "string") {
    return { ok: true, apiUrl: parsed.API_URL };
  }
  return { ok: false, reason: "la salida de `supabase status` no incluye API_URL" };
}

/** Hosts de loopback equivalentes (los mismos que la guardia considera Supabase local). */
const LOOPBACK_HOSTNAMES = new Set(["localhost", "127.0.0.1", "[::1]"]);

function effectivePort(url: URL): string {
  if (url.port) return url.port;
  if (url.protocol === "http:") return "80";
  if (url.protocol === "https:") return "443";
  return "";
}

/**
 * `true` si ambas URL designan la misma API local: host de loopback en las dos
 * (`localhost`, `127.0.0.1` y `[::1]` se consideran equivalentes), mismo esquema y mismo
 * puerto efectivo. Cualquier URL no interpretable cuenta como distinta.
 */
export function isSameLocalApi(testUrl: string, stackApiUrl: string): boolean {
  let a: URL;
  let b: URL;
  try {
    a = new URL(testUrl);
    b = new URL(stackApiUrl);
  } catch {
    return false;
  }
  const port = effectivePort(a);
  return (
    LOOPBACK_HOSTNAMES.has(a.hostname.toLowerCase()) &&
    LOOPBACK_HOSTNAMES.has(b.hostname.toLowerCase()) &&
    a.protocol === b.protocol &&
    port !== "" &&
    port === effectivePort(b)
  );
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
 * Borra las cuentas de la suite si (y solo si) el destino es el Supabase local y es el
 * mismo stack que usa la CLI. `run` y `readStackApiUrl` se inyectan en los tests
 * unitarios; por defecto usan la CLI.
 */
export function purgeSuiteTestUsers(
  testEnv: SupabaseTestEnv,
  run: SqlRunner = runLocalSupabaseQuery,
  readStackApiUrl: () => LocalStackApiUrl = readLocalStackApiUrl,
): PurgeResult {
  if (testEnv.target !== "local") {
    return {
      purged: false,
      reason: `destino no local (${testEnv.supabaseUrl}): las cuentas de prueba no se borran automáticamente.`,
    };
  }
  const stack = readStackApiUrl();
  if (!stack.ok) {
    return {
      purged: false,
      reason: `no se pudo determinar el stack local de la CLI: ${stack.reason}. Las cuentas de prueba no se borran.`,
    };
  }
  if (!isSameLocalApi(testEnv.supabaseUrl, stack.apiUrl)) {
    return {
      purged: false,
      reason: `el stack local de la CLI (${stack.apiUrl}) no es el destino de NEXT_PUBLIC_SUPABASE_URL (${testEnv.supabaseUrl}): las cuentas de prueba no se borran.`,
    };
  }
  return { purged: true, deleted: readDeletedCount(run(buildPurgeTestUsersSql())) };
}
