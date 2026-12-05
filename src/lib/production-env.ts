/**
 * Comprobación de las variables de entorno en el build de PRODUCCIÓN de Vercel (etapa 10,
 * ARCHITECTURE §7.1). La invoca `next.config.ts` en `next build` solo cuando Vercel indica
 * `VERCEL_ENV=production`: si falta una variable o su valor no sirve, el build se detiene con un
 * mensaje que dice qué variable corregir, en lugar de publicar una app que falla al usarse
 * (sin Supabase) o que construye enlaces de Auth y cookies sin `Secure` (sin URL pública).
 *
 * Fuera de Vercel producción (desarrollo, CI, E2E y despliegues de vista previa) no hace nada:
 * el build de la CI no define estas variables y los E2E usan URLs `http://localhost`.
 *
 * Módulo puro: sin React, Next ni Supabase.
 */

/** Variables que la app necesita en producción (las únicas que usa; nunca `service_role`). */
export const PRODUCTION_ENV_VARS = [
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
  "NEXT_PUBLIC_SITE_URL",
] as const;

export interface ProductionEnvSource {
  VERCEL_ENV?: string | undefined;
  NEXT_PUBLIC_SUPABASE_URL?: string | undefined;
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?: string | undefined;
  NEXT_PUBLIC_SITE_URL?: string | undefined;
}

export class ProductionEnvError extends Error {
  constructor(problems: readonly string[]) {
    super(
      `[configuración] El build de producción se ha detenido: ${problems.join(" ")} ` +
        "Corrige las variables en Vercel → Settings → Environment Variables (entorno Production) y vuelve a desplegar (docs/DEPLOYMENT.md §6).",
    );
    this.name = "ProductionEnvError";
  }
}

function isHttpsUrl(value: string): boolean {
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

/** `role` del payload de un JWT (claves heredadas `anon`/`service_role`), o `null` si no lo es. */
function jwtRole(token: string): string | null {
  const parts = token.split(".");
  if (parts.length !== 3 || !parts[1]) return null;
  try {
    const payload: unknown = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
    if (typeof payload === "object" && payload !== null && "role" in payload && typeof payload.role === "string") {
      return payload.role;
    }
  } catch {
    return null;
  }
  return null;
}

/** `true` si la clave es secreta (nunca debe llegar al navegador): `sb_secret_…` o un JWT `service_role`. */
export function isSecretSupabaseKey(key: string): boolean {
  return key.startsWith("sb_secret_") || jwtRole(key) === "service_role";
}

/** Lista de problemas de las variables de producción (vacía si todo es correcto). */
export function findProductionEnvProblems(source: ProductionEnvSource): string[] {
  const problems: string[] = [];
  const supabaseUrl = source.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? "";
  const publishableKey = source.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ?? "";
  const siteUrl = source.NEXT_PUBLIC_SITE_URL?.trim() ?? "";

  if (!supabaseUrl) problems.push("Falta NEXT_PUBLIC_SUPABASE_URL (Project URL de Supabase).");
  else if (!isHttpsUrl(supabaseUrl)) problems.push("NEXT_PUBLIC_SUPABASE_URL debe ser una URL https válida.");

  if (!publishableKey) {
    problems.push("Falta NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (clave publicable de Supabase).");
  } else if (isSecretSupabaseKey(publishableKey)) {
    problems.push(
      "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY contiene una clave SECRETA (secret/service_role): usa la clave publicable y rota la secreta en Supabase.",
    );
  }

  if (!siteUrl) problems.push("Falta NEXT_PUBLIC_SITE_URL (URL pública https de la app).");
  else if (!isHttpsUrl(siteUrl)) problems.push("NEXT_PUBLIC_SITE_URL debe ser una URL https válida.");

  return problems;
}

/**
 * Línea que el build de producción escribe en su log cuando la comprobación se ejecuta y pasa
 * (sin valores: solo nombres de variables). Sirve para confirmar en el log de Vercel que la
 * validación se ejecutó de verdad (docs/PRODUCTION_CHECKLIST.md §2, H2 etapa 10).
 */
export const PRODUCTION_ENV_VALIDATED_MESSAGE = `[configuración] Variables de producción validadas (VERCEL_ENV=production): ${PRODUCTION_ENV_VARS.join(", ")}.`;

/**
 * Comprueba las variables si es el build de producción de Vercel y lanza `ProductionEnvError`
 * si alguna no sirve. Devuelve `validated` si la comprobación se ejecutó y pasó, o `skipped`
 * fuera de Vercel producción (quien la llama escribe `PRODUCTION_ENV_VALIDATED_MESSAGE`).
 */
export function assertProductionEnv(source: ProductionEnvSource): "validated" | "skipped" {
  if (source.VERCEL_ENV?.trim() !== "production") return "skipped";
  const problems = findProductionEnvProblems(source);
  if (problems.length > 0) throw new ProductionEnvError(problems);
  return "validated";
}
