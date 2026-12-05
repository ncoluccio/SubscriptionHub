/**
 * Ejecución del script de datos de demostración (`supabase/demo/seed-demo.sql`, etapa 10)
 * contra el Supabase LOCAL de pruebas, tal como lo ejecutaría el usuario con psql (forma
 * recomendada desde la iteración 2 de la etapa 10, H3: el email solo vive en la transacción):
 *
 *   psql -v ON_ERROR_STOP=1 --single-transaction \
 *     -c "set local subscriptionhub.demo_email = '<email>'" -f supabase/demo/seed-demo.sql
 *
 * - `supabase db query` no sirve: usa sentencias preparadas y rechaza varios comandos en una
 *   misma petición, y el script tiene dos (crear la función temporal y llamarla). Por eso se
 *   usa el `psql` del contenedor de Postgres del stack local (`docker exec`), que se conecta
 *   como `postgres` por el socket local, sin contraseña ni cadena de conexión.
 * - Solo actúa si la guardia identifica el destino como Supabase LOCAL y es el mismo stack que
 *   usa la CLI (mismas comprobaciones que la limpieza de cuentas, `test-users-cleanup.ts`); si
 *   no, lanza un error (la prueba falla; nunca se ejecuta contra otro destino).
 * - El contenedor se localiza por la etiqueta `com.supabase.cli.project=<project_id>` de
 *   `supabase/config.jsonc`, con el prefijo `supabase_db_`, y debe ser exactamente uno.
 * - Nunca se imprime la salida de `supabase status` (incluye claves locales).
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import type { SupabaseTestEnv } from "../../helpers/test-env";

import { isSameLocalApi, readLocalStackApiUrl, type LocalStackApiUrl } from "./test-users-cleanup";

/** Ruta del script de datos de demostración. */
export const DEMO_SEED_SCRIPT_PATH = join(process.cwd(), "supabase", "demo", "seed-demo.sql");

/** Parámetro de sesión del que el script lee el email de la cuenta demo. */
export const DEMO_EMAIL_SETTING = "subscriptionhub.demo_email";

/** Literal de texto SQL (comillas simples duplicadas). */
export function quoteSqlLiteral(value: string): string {
  return `'${value.replaceAll("'", "''")}'`;
}

/**
 * Sentencia que fija el email de la cuenta demo antes de ejecutar el script: `session` = `set`
 * (dura toda la sesión), `transaction` = `set local` (solo la transacción; forma recomendada,
 * DEPLOYMENT §9).
 */
export function buildDemoEmailStatement(email: string, scope: "session" | "transaction" = "session"): string {
  return `set ${scope === "transaction" ? "local " : ""}${DEMO_EMAIL_SETTING} = ${quoteSqlLiteral(email)}`;
}

/** `project_id` de `supabase/config.jsonc` (JSONC: se lee con una expresión, sin parsear los comentarios). */
export function readProjectId(configText: string): string {
  const match = /"project_id"\s*:\s*"([a-z0-9_-]+)"/i.exec(configText);
  if (!match?.[1]) throw new Error("supabase/config.jsonc no define un project_id válido");
  return match[1];
}

/** Nombre del contenedor de Postgres a partir de la salida de `docker ps --format {{.Names}}`. */
export function selectDbContainer(dockerPsOutput: string): string {
  const names = dockerPsOutput
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.startsWith("supabase_db_"));
  if (names.length !== 1) {
    throw new Error(
      `Se esperaba exactamente un contenedor de Postgres del Supabase local y hay ${names.length}: ¿está arrancado (npx supabase start)?`,
    );
  }
  return names[0] ?? "";
}

export interface DemoSeedResult {
  status: "creado" | "omitido";
  detail: string;
  categoriesAdded: number;
  subscriptions: number;
  payments: number;
}

function toCount(value: string | undefined): number {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 0) throw new Error(`Recuento no válido en el resultado: ${value}`);
  return parsed;
}

/** Fila de resultado del script (`psql -A -t`: campos separados por `|`, última línea no vacía). */
export function parseDemoSeedResult(stdout: string): DemoSeedResult {
  const line = stdout
    .split(/\r?\n/)
    .map((item) => item.trim())
    .filter(Boolean)
    .at(-1);
  const fields = line?.split("|") ?? [];
  if (fields.length !== 5) throw new Error(`Resultado inesperado del script de demostración: ${line ?? "(vacío)"}`);
  const [status, detail, categoriesAdded, subscriptions, payments] = fields;
  if (status !== "creado" && status !== "omitido") throw new Error(`Estado inesperado: ${status}`);
  return {
    status,
    detail: detail ?? "",
    categoriesAdded: toCount(categoriesAdded),
    subscriptions: toCount(subscriptions),
    payments: toCount(payments),
  };
}

export type DemoSeedOutcome = { ok: true; result: DemoSeedResult } | { ok: false; error: string };

export type CommandRunner = (command: string, args: readonly string[], input?: string) => string;

const runCommand: CommandRunner = (command, args, input) =>
  execFileSync(command, [...args], {
    encoding: "utf8",
    input,
    stdio: ["pipe", "pipe", "pipe"],
  });

/** Lanza si el destino de las pruebas no es el Supabase local del stack de la CLI. */
export function assertLocalDemoTarget(
  testEnv: SupabaseTestEnv,
  readStackApiUrl: () => LocalStackApiUrl = readLocalStackApiUrl,
): void {
  if (testEnv.target !== "local") {
    throw new Error(
      `El script de demostración solo se prueba contra el Supabase local (destino: ${testEnv.supabaseUrl}).`,
    );
  }
  const stack = readStackApiUrl();
  if (!stack.ok) throw new Error(`No se pudo determinar el stack local de la CLI: ${stack.reason}`);
  if (!isSameLocalApi(testEnv.supabaseUrl, stack.apiUrl)) {
    throw new Error(
      `El stack local de la CLI (${stack.apiUrl}) no es el destino de las pruebas (${testEnv.supabaseUrl}).`,
    );
  }
}

/** Contenedor de Postgres del stack local del proyecto. */
export function findLocalDbContainer(run: CommandRunner = runCommand): string {
  const projectId = readProjectId(readFileSync(join(process.cwd(), "supabase", "config.jsonc"), "utf8"));
  const output = run("docker", [
    "ps",
    "--filter",
    `label=com.supabase.cli.project=${projectId}`,
    "--filter",
    "name=supabase_db_",
    "--format",
    "{{.Names}}",
  ]);
  return selectDbContainer(output);
}

/** Mensaje de error de psql (stderr) de un `execFileSync` fallido. */
function commandError(error: unknown): string {
  if (typeof error === "object" && error !== null && "stderr" in error) {
    const { stderr } = error;
    if (typeof stderr === "string" && stderr.trim()) return stderr.trim();
    if (stderr instanceof Buffer && stderr.length > 0) return stderr.toString("utf8").trim();
  }
  return error instanceof Error ? error.message : String(error);
}

/**
 * Ejecuta el script con `psql` como `postgres` en el contenedor local, con el email indicado
 * (o sin fijarlo si es `null`), en la forma recomendada: una sola transacción
 * (`--single-transaction`) y `set local`. Devuelve la fila de resultado o el error de psql.
 */
export function runDemoSeed(
  testEnv: SupabaseTestEnv,
  email: string | null,
  run: CommandRunner = runCommand,
): DemoSeedOutcome {
  assertLocalDemoTarget(testEnv);
  const container = findLocalDbContainer(run);
  const script = readFileSync(DEMO_SEED_SCRIPT_PATH, "utf8");
  const settingArgs = email === null ? [] : ["-c", buildDemoEmailStatement(email, "transaction")];
  try {
    const stdout = run(
      "docker",
      [...psqlArgs(container), "-v", "ON_ERROR_STOP=1", "--single-transaction", ...settingArgs, "-f", "-"],
      script,
    );
    return { ok: true, result: parseDemoSeedResult(stdout) };
  } catch (error) {
    return { ok: false, error: commandError(error) };
  }
}

/** `docker exec` del psql del contenedor local como `postgres` (salida sin formato). */
function psqlArgs(container: string): string[] {
  return ["exec", "-i", container, "psql", "-U", "postgres", "-d", "postgres", "-X", "-q", "-A", "-t"];
}

/**
 * Ejecuta `input` en UNA sesión de psql del contenedor local SIN detenerse en los errores
 * (como una sesión interactiva que sigue abierta tras un fallo) y devuelve la salida estándar.
 */
export function runLocalPsqlSession(testEnv: SupabaseTestEnv, input: string, run: CommandRunner = runCommand): string {
  assertLocalDemoTarget(testEnv);
  const container = findLocalDbContainer(run);
  return run("docker", [...psqlArgs(container), "-f", "-"], input);
}
