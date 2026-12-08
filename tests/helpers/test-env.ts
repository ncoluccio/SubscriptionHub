/**
 * Guardia del entorno de pruebas con base de datos.
 *
 * Las pruebas que interactúan con Supabase (`npm run test:integration` y, cuando
 * existan, los E2E con BD) deben ejecutarse SIEMPRE contra un entorno aislado de
 * pruebas: Supabase local (CLI) o un proyecto remoto exclusivo para pruebas.
 * Nunca contra producción.
 *
 * - `loadTestEnvFile` carga explícitamente `.env.test.local` (nunca `.env.local`).
 * - `assertSupabaseTestEnv` aborta con un mensaje claro si la configuración no es
 *   segura: faltan variables, falta la marca `SUPABASE_ENV=test`, la URL no es válida,
 *   `SUPABASE_PRODUCTION_PROJECT_REF` no es interpretable (se acepta la ref o la URL
 *   del proyecto) o la URL coincide con el proyecto de producción declarado.
 * - `assertAllowedSupabaseTestTarget` exige además que el destino esté identificado
 *   explícitamente como de pruebas (Supabase local o ref en `SUPABASE_TEST_PROJECT_REF`).
 * - `resolveSupabaseTestEnv` aplica ambas: es la que usan los configs de pruebas.
 * - `resolveE2EBaseUrl` devuelve el servidor de los E2E (`E2E_BASE_URL` o el valor por
 *   defecto `DEFAULT_E2E_BASE_URL`, única definición, issue #14) y `requireLocalE2EPort`,
 *   el puerto explícito con el que se arranca cuando es local (issue #17).
 * - `resolveDevCheckPort` devuelve el puerto de `npm run test:dev` (`DEV_CHECK_PORT` o el
 *   valor por defecto `DEFAULT_DEV_CHECK_PORT`, única definición, issue #17).
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseEnv } from "node:util";

export const TEST_ENV_FILE = ".env.test.local";

/** Valor obligatorio de `SUPABASE_ENV` para ejecutar pruebas con BD. */
export const TEST_ENV_MARKER = "test";

const REQUIRED_VARIABLES = [
  "SUPABASE_ENV",
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
] as const;

const LOCAL_HOSTNAMES = new Set(["localhost", "127.0.0.1", "[::1]"]);

const HELP = `Copia .env.test.example a ${TEST_ENV_FILE} y complétalo con los datos del entorno Supabase de pruebas (local o proyecto remoto exclusivo para pruebas). Consulta docs/LOCAL_DEVELOPMENT.md, sección «Pruebas y entornos».`;

export type EnvSource = Record<string, string | undefined>;

/**
 * Servidor de los E2E cuando no se define `E2E_BASE_URL`. Única definición del valor por
 * defecto (issue #14): `playwright.config.ts`, `tests/e2e/global-teardown.ts` y
 * `tests/e2e/helpers/auth.ts` lo obtienen con `resolveE2EBaseUrl`, para que todos
 * apunten siempre al mismo servidor.
 */
export const DEFAULT_E2E_BASE_URL = "http://localhost:3000";

/** Puerto del servidor de los E2E por defecto (derivado de `DEFAULT_E2E_BASE_URL`). */
export const DEFAULT_E2E_PORT = new URL(DEFAULT_E2E_BASE_URL).port;

/**
 * URL del servidor de los E2E: `E2E_BASE_URL` sin espacios en los extremos o, si no está
 * definida o queda vacía, `DEFAULT_E2E_BASE_URL`.
 */
export function resolveE2EBaseUrl(env: EnvSource = process.env): string {
  return env.E2E_BASE_URL?.trim() || DEFAULT_E2E_BASE_URL;
}

/**
 * Puerto en el que se arranca el servidor local de los E2E: el de `baseURL`, que debe ser
 * explícito (issue #17). Sin él, el servidor arrancaría en un puerto y Playwright navegaría
 * al predeterminado del protocolo (80/443); se aborta con un mensaje claro. `URL` normaliza
 * `:80`/`:443` a vacío, así que esos puertos tampoco se aceptan.
 */
export function requireLocalE2EPort(baseURL: string): string {
  const { port } = new URL(baseURL);
  if (!port) {
    throw new Error(
      `E2E_BASE_URL apunta a un servidor local sin puerto explícito ("${baseURL}"). Indica el puerto en el que deben arrancar los E2E, p. ej. E2E_BASE_URL=http://localhost:3201 (no se admiten los puertos predeterminados 80/443), o deja la variable vacía para usar ${DEFAULT_E2E_BASE_URL}.`,
    );
  }
  return port;
}

/**
 * Puerto del `next dev` de `npm run test:dev` cuando no se define `DEV_CHECK_PORT`. Única
 * definición del valor por defecto (issue #17), distinto del 3000 de `npm run dev`:
 * `tests/dev/dev-server.mts` no tiene valor propio y recibe siempre el puerto como argumento.
 */
export const DEFAULT_DEV_CHECK_PORT = "3100";

/**
 * Puerto de `npm run test:dev`: `DEV_CHECK_PORT` sin espacios en los extremos o, si no está
 * definida o queda vacía, `DEFAULT_DEV_CHECK_PORT`. Si no es un entero entre 1 y 65535,
 * aborta con un mensaje claro.
 */
export function resolveDevCheckPort(env: EnvSource = process.env): string {
  const raw = env.DEV_CHECK_PORT?.trim();
  if (!raw) return DEFAULT_DEV_CHECK_PORT;
  const port = Number(raw);
  if (!/^\d+$/.test(raw) || port < 1 || port > 65535) {
    throw new Error(
      `DEV_CHECK_PORT no es un puerto válido ("${raw}"): debe ser un entero entre 1 y 65535 (p. ej. 3101), o deja la variable vacía para usar ${DEFAULT_DEV_CHECK_PORT}.`,
    );
  }
  return String(port);
}

export interface SupabaseTestEnv {
  supabaseUrl: string;
  publishableKey: string;
  target: "local" | "remote";
}

export class UnsafeTestEnvironmentError extends Error {
  constructor(reason: string) {
    super(`Pruebas con base de datos abortadas: ${reason}\n${HELP}`);
    this.name = "UnsafeTestEnvironmentError";
  }
}

/**
 * Carga `.env.test.local` del directorio indicado en `target`. Si el archivo existe,
 * sus valores prevalecen sobre los ya definidos (la configuración de pruebas es la
 * explícita). Nunca lee `.env.local`. Devuelve la ruta cargada o `null` si no existe.
 */
export function loadTestEnvFile(dir: string = process.cwd(), target: EnvSource = process.env): string | null {
  const filePath = join(dir, TEST_ENV_FILE);
  if (!existsSync(filePath)) return null;
  const parsed = parseEnv(readFileSync(filePath, "utf8"));
  for (const [key, value] of Object.entries(parsed)) {
    if (value !== undefined) target[key] = value;
  }
  return filePath;
}

/** Ref de proyecto Supabase: subdominio de `<ref>.supabase.co` (letras minúsculas y dígitos). */
const PROJECT_REF_PATTERN = /^[a-z0-9]{1,63}$/;

const SUPABASE_HOST_SUFFIX = ".supabase.co";

/**
 * Normaliza `SUPABASE_PRODUCTION_PROJECT_REF` a la ref del proyecto. Acepta la ref
 * (`abcdefghijklmnopqrst`) o la URL del proyecto (`https://<ref>.supabase.co`, con o
 * sin esquema). Si el valor no es interpretable, lanza `UnsafeTestEnvironmentError`
 * en lugar de desactivar en silencio la barrera contra producción.
 */
export function parseProjectRef(
  value: string,
  variableName: "SUPABASE_PRODUCTION_PROJECT_REF" | "SUPABASE_TEST_PROJECT_REF" = "SUPABASE_PRODUCTION_PROJECT_REF",
): string {
  const raw = value.trim();
  const normalized = raw.toLowerCase();
  let ref = normalized;

  if (/[./:]/.test(normalized)) {
    let hostname = "";
    try {
      hostname = new URL(normalized.includes("://") ? normalized : `https://${normalized}`).hostname;
    } catch {
      hostname = "";
    }
    ref = hostname.endsWith(SUPABASE_HOST_SUFFIX) ? hostname.slice(0, -SUPABASE_HOST_SUFFIX.length) : "";
  }

  if (!PROJECT_REF_PATTERN.test(ref)) {
    throw new UnsafeTestEnvironmentError(
      `${variableName} no es válida ("${raw}"): debe ser la ref del proyecto de ${variableName === "SUPABASE_TEST_PROJECT_REF" ? "pruebas" : "producción"} (letras y dígitos, las mayúsculas se normalizan a minúsculas; p. ej. "abcdefghijklmnopqrst") o su URL https://<ref>.supabase.co.`,
    );
  }
  return ref;
}

function readVariable(env: EnvSource, name: string): string | undefined {
  const value = env[name]?.trim();
  return value ? value : undefined;
}

/**
 * Valida que la configuración apunta a un entorno Supabase de pruebas y lo devuelve.
 * Lanza `UnsafeTestEnvironmentError` en caso contrario.
 */
export function assertSupabaseTestEnv(env: EnvSource): SupabaseTestEnv {
  const missing = REQUIRED_VARIABLES.filter((name) => readVariable(env, name) === undefined);
  if (missing.length > 0) {
    throw new UnsafeTestEnvironmentError(`faltan variables obligatorias: ${missing.join(", ")}.`);
  }

  const marker = readVariable(env, "SUPABASE_ENV");
  if (marker !== TEST_ENV_MARKER) {
    throw new UnsafeTestEnvironmentError(
      `SUPABASE_ENV debe ser "${TEST_ENV_MARKER}" para ejecutar pruebas con base de datos (valor actual: "${marker}").`,
    );
  }

  const rawUrl = readVariable(env, "NEXT_PUBLIC_SUPABASE_URL") ?? "";
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new UnsafeTestEnvironmentError(`NEXT_PUBLIC_SUPABASE_URL no es una URL válida ("${rawUrl}").`);
  }

  const hostname = url.hostname.toLowerCase();
  const target = LOCAL_HOSTNAMES.has(hostname) ? "local" : "remote";
  if (target === "local" ? url.protocol !== "http:" && url.protocol !== "https:" : url.protocol !== "https:") {
    throw new UnsafeTestEnvironmentError(
      `NEXT_PUBLIC_SUPABASE_URL debe usar https (o http solo para Supabase local): "${rawUrl}".`,
    );
  }

  const rawProductionRef = readVariable(env, "SUPABASE_PRODUCTION_PROJECT_REF");
  const productionRef = rawProductionRef === undefined ? undefined : parseProjectRef(rawProductionRef);
  if (productionRef !== undefined && hostname.split(".")[0] === productionRef) {
    throw new UnsafeTestEnvironmentError(
      `NEXT_PUBLIC_SUPABASE_URL apunta al proyecto de producción (${productionRef}). Está prohibido ejecutar pruebas automatizadas contra producción.`,
    );
  }

  return {
    supabaseUrl: url.origin,
    publishableKey: readVariable(env, "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY") ?? "",
    target,
  };
}

/**
 * Identificación explícita del entorno permitido (etapa 2). Además de la guardia
 * anterior (que detecta producción si se declara su ref), solo se aceptan destinos
 * identificados como de pruebas:
 *
 * - Supabase local (CLI: `localhost`, `127.0.0.1`, `[::1]`), que nunca es producción.
 *   Es el entorno de pruebas oficial, en local y en CI.
 * - Un proyecto remoto, solo si su ref está declarada en `SUPABASE_TEST_PROJECT_REF`
 *   (lista explícita, separada por comas, de proyectos exclusivos de pruebas). Sin esa
 *   declaración, cualquier URL remota se rechaza.
 */
export function assertAllowedSupabaseTestTarget(testEnv: SupabaseTestEnv, env: EnvSource): SupabaseTestEnv {
  if (testEnv.target === "local") return testEnv;

  const rawAllowed = readVariable(env, "SUPABASE_TEST_PROJECT_REF");
  if (rawAllowed === undefined) {
    throw new UnsafeTestEnvironmentError(
      `NEXT_PUBLIC_SUPABASE_URL apunta a un proyecto remoto (${testEnv.supabaseUrl}) que no está identificado como de pruebas. Usa Supabase local (http://127.0.0.1:54321) o declara la ref del proyecto exclusivo de pruebas en SUPABASE_TEST_PROJECT_REF.`,
    );
  }

  const allowedRefs = rawAllowed
    .split(",")
    .map((value) => value.trim())
    .filter((value) => value !== "")
    .map((value) => parseProjectRef(value, "SUPABASE_TEST_PROJECT_REF"));
  const ref = new URL(testEnv.supabaseUrl).hostname.toLowerCase().replace(/\.$/, "");
  const isAllowed = allowedRefs.some((allowedRef) => ref === `${allowedRef}${SUPABASE_HOST_SUFFIX}`);
  if (!isAllowed) {
    throw new UnsafeTestEnvironmentError(
      `NEXT_PUBLIC_SUPABASE_URL (${testEnv.supabaseUrl}) no coincide con ningún proyecto de pruebas declarado en SUPABASE_TEST_PROJECT_REF (${allowedRefs.join(", ")}).`,
    );
  }
  return testEnv;
}

/**
 * Guardia completa para las pruebas con BD: `assertSupabaseTestEnv` (marca, URL,
 * producción) + `assertAllowedSupabaseTestTarget` (destino identificado como de pruebas).
 */
export function resolveSupabaseTestEnv(env: EnvSource): SupabaseTestEnv {
  return assertAllowedSupabaseTestTarget(assertSupabaseTestEnv(env), env);
}
