/**
 * Configuración y comprobaciones puras de la smoke de producción (`npm run test:smoke`, etapa 10).
 *
 * - `SMOKE_BASE_URL` (obligatoria): URL pública que se comprueba. Un destino `http` solo se
 *   admite en loopback (prueba en local contra `npm run start`); la URL pública debe ser https.
 * - `SMOKE_DEMO_EMAIL` y `SMOKE_DEMO_PASSWORD` (opcionales, juntas): cuenta demo para los
 *   recorridos con sesión, solo lectura. Se definen en la terminal del usuario, nunca en un
 *   archivo del repositorio; si faltan las dos, esos recorridos se omiten.
 *
 * Sin dependencias de Next, Supabase ni Playwright: lo prueban los tests unitarios.
 */

export const SMOKE_BASE_URL_ENV = "SMOKE_BASE_URL";
export const SMOKE_DEMO_EMAIL_ENV = "SMOKE_DEMO_EMAIL";
export const SMOKE_DEMO_PASSWORD_ENV = "SMOKE_DEMO_PASSWORD";

const LOOPBACK_HOSTNAMES = new Set(["localhost", "127.0.0.1", "[::1]"]);

export type SmokeEnv = Readonly<Record<string, string | undefined>>;

/** Origen de la URL que comprueba la smoke; lanza con un mensaje claro si falta o no es válida. */
export function resolveSmokeBaseUrl(env: SmokeEnv): string {
  const value = env[SMOKE_BASE_URL_ENV]?.trim();
  if (!value) {
    throw new Error(
      `Falta ${SMOKE_BASE_URL_ENV}: indica la URL pública de producción, p. ej. ${SMOKE_BASE_URL_ENV}=https://<app>.vercel.app npm run test:smoke (docs/DEPLOYMENT.md §10).`,
    );
  }
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`${SMOKE_BASE_URL_ENV} no es una URL válida.`);
  }
  if (url.protocol === "https:") return url.origin;
  if (url.protocol === "http:" && LOOPBACK_HOSTNAMES.has(url.hostname.toLowerCase())) return url.origin;
  throw new Error(`${SMOKE_BASE_URL_ENV} debe ser https (http solo se admite en localhost para probar la suite).`);
}

export interface SmokeDemoCredentials {
  email: string;
  password: string;
}

/** Cuenta demo de la smoke o `null` si no se ha definido; lanza si solo hay una de las dos variables. */
export function resolveSmokeDemoCredentials(env: SmokeEnv): SmokeDemoCredentials | null {
  const email = env[SMOKE_DEMO_EMAIL_ENV]?.trim() ?? "";
  const password = env[SMOKE_DEMO_PASSWORD_ENV] ?? "";
  if (!email && !password) return null;
  if (!email || !password) {
    throw new Error(
      `Define ${SMOKE_DEMO_EMAIL_ENV} y ${SMOKE_DEMO_PASSWORD_ENV} juntas (o ninguna) para los recorridos con la cuenta demo.`,
    );
  }
  return { email, password };
}

/** `role` del payload de un JWT, o `null` si el texto no es un JWT legible. */
function jwtRole(token: string): string | null {
  const payload = token.split(".")[1];
  if (!payload) return null;
  try {
    const decoded: unknown = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (typeof decoded === "object" && decoded !== null && "role" in decoded && typeof decoded.role === "string") {
      return decoded.role;
    }
  } catch {
    return null;
  }
  return null;
}

const SECRET_PATTERNS: readonly { label: string; pattern: RegExp }[] = [
  { label: "service_role", pattern: /service_role/i },
  { label: "clave secreta de Supabase (sb_secret_)", pattern: /sb_secret_[A-Za-z0-9_-]+/ },
  { label: "nombre de variable secreta", pattern: /SUPABASE_SERVICE_ROLE_KEY|SUPABASE_SECRET_KEY/ },
];

const JWT_PATTERN = /eyJ[A-Za-z0-9_-]+\.eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g;

/**
 * Indicios de secretos en un texto servido al navegador (HTML o JS): `service_role`, claves
 * `sb_secret_…`, nombres de variables secretas o un JWT con `role` distinto de `anon`. Devuelve
 * solo la etiqueta del hallazgo, nunca el valor.
 */
export function findSecretLeaks(text: string): string[] {
  const findings = SECRET_PATTERNS.filter(({ pattern }) => pattern.test(text)).map(({ label }) => label);
  for (const token of text.match(JWT_PATTERN) ?? []) {
    const role = jwtRole(token);
    if (role !== null && role !== "anon") findings.push(`JWT con role ${role}`);
  }
  return findings;
}
