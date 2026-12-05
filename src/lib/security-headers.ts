/**
 * Cabeceras de seguridad HTTP de todas las respuestas (etapa 9, QA-004; ARCHITECTURE §14.1).
 * Las aplica `next.config.ts` → `headers()`. Módulo puro: sin React, Next ni Supabase.
 *
 * CSP estática con `'unsafe-inline'` en `script-src` y `style-src` (decisión justificada en
 * ARCHITECTURE §14.1): Next inyecta scripts en línea para la hidratación (`self.__next_f`),
 * `next-themes` añade su script de tema antes de pintar y Recharts/Sonner usan estilos en
 * línea. La alternativa con *nonce* obligaría a renderizar todas las rutas por petición
 * (incompatible con el prerenderizado parcial de `cacheComponents`). El resto de directivas
 * sí son restrictivas: sin orígenes externos salvo la API de Supabase en `connect-src`, sin
 * marcos (`frame-ancestors 'none'`), sin `<object>`, `<base>` ni formularios externos.
 * `'unsafe-eval'` solo en `next dev` (React lo usa para reconstruir pilas de llamadas).
 */

export interface SecurityHeadersOptions {
  /** `NEXT_PUBLIC_SUPABASE_URL`: su origen se permite en `connect-src` (cliente de navegador). */
  supabaseUrl?: string | undefined;
  /** `true` en `next dev`: añade `'unsafe-eval'` a `script-src`. */
  isDev: boolean;
}

export interface HttpHeader {
  key: string;
  value: string;
}

/** Origen (`https://xyz.supabase.co`) de una URL http(s) válida, o `null`. */
export function httpOrigin(value: string | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value.trim());
    return url.protocol === "https:" || url.protocol === "http:" ? url.origin : null;
  } catch {
    return null;
  }
}

/** Valor de `Content-Security-Policy`. */
export function buildContentSecurityPolicy({ supabaseUrl, isDev }: SecurityHeadersOptions): string {
  const supabaseOrigin = httpOrigin(supabaseUrl);
  const directives: [string, ...string[]][] = [
    ["default-src", "'self'"],
    ["script-src", "'self'", "'unsafe-inline'", ...(isDev ? ["'unsafe-eval'"] : [])],
    ["style-src", "'self'", "'unsafe-inline'"],
    ["img-src", "'self'", "data:", "blob:"],
    ["font-src", "'self'"],
    ["connect-src", "'self'", ...(supabaseOrigin ? [supabaseOrigin] : [])],
    ["frame-ancestors", "'none'"],
    ["base-uri", "'self'"],
    ["form-action", "'self'"],
    ["object-src", "'none'"],
  ];
  return directives.map((directive) => directive.join(" ")).join("; ");
}

/** Cabeceras de seguridad para `/:path*`. */
export function buildSecurityHeaders(options: SecurityHeadersOptions): HttpHeader[] {
  return [
    { key: "Content-Security-Policy", value: buildContentSecurityPolicy(options) },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
  ];
}
