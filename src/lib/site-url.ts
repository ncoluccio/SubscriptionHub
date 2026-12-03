/**
 * URL base pública de la aplicación (`NEXT_PUBLIC_SITE_URL`), usada para construir
 * las URL de retorno de Supabase Auth y decidir si las cookies de sesión llevan
 * `Secure`. Si falta o no es una URL http(s) válida, se usa el valor de desarrollo
 * local.
 *
 * En producción (`NODE_ENV=production`) ese respaldo es un error de configuración:
 * se emite un aviso claro en el log del servidor en lugar de
 * fallar, porque el impacto es acotado (las plantillas de correo usan `{{ .SiteURL }}`
 * de Supabase y este rechaza `redirectTo` fuera de su lista) y romper el registro o el
 * build por esta variable sería peor (el build de CI no la define). Vitest usa
 * `NODE_ENV=test`, así que los tests no avisan salvo que lo pidan.
 *
 * El aviso sale una vez por instancia de este módulo, no por proceso: en `next start`
 * el proxy y el servidor de la app cargan cada uno su propia copia del módulo, así que
 * puede aparecer dos veces en el log, una por cada uno (observado por Testing; H8,
 * issue #7). Basta para detectar el error de configuración.
 */
export const DEFAULT_SITE_URL = "http://localhost:3000";

export const MISSING_SITE_URL_WARNING =
  "[configuración] NEXT_PUBLIC_SITE_URL falta o no es una URL http(s) válida en producción: " +
  `se usa ${DEFAULT_SITE_URL}. Defínela con la URL pública del sitio (ARCHITECTURE §4.6).`;

export interface SiteUrlOptions {
  /** Entorno de producción (por defecto, `NODE_ENV === "production"`). */
  production?: boolean;
  /** Destino del aviso (por defecto, `console.warn`). */
  warn?: (message: string) => void;
}

/** Aviso ya emitido por esta instancia del módulo (ver arriba: no es global al proceso). */
let warned = false;

/** Solo para tests: permite volver a emitir el aviso. */
export function resetSiteUrlWarning(): void {
  warned = false;
}

function parseSiteUrl(value: string | undefined): string | null {
  const candidate = value?.trim();
  if (!candidate) return null;
  try {
    const url = new URL(candidate);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.origin;
  } catch {
    return null;
  }
}

export function getSiteUrl(
  value: string | undefined = process.env.NEXT_PUBLIC_SITE_URL,
  { production = process.env.NODE_ENV === "production", warn = console.warn }: SiteUrlOptions = {},
): string {
  const siteUrl = parseSiteUrl(value);
  if (siteUrl) return siteUrl;
  if (production && !warned) {
    warned = true;
    warn(MISSING_SITE_URL_WARNING);
  }
  return DEFAULT_SITE_URL;
}
