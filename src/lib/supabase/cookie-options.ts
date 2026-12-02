import type { CookieOptionsWithName } from "@supabase/ssr";

import { getSiteUrl } from "@/lib/site-url";

/**
 * Atributos de las cookies de sesión de Supabase (`sb-<ref>-auth-token`), comunes a
 * los clientes de servidor, del proxy y del navegador (ARCHITECTURE §4.3):
 *
 * - `SameSite=Lax` y `Path=/` (los valores por defecto de @supabase/ssr): la cookie no
 *   viaja en peticiones `POST` de otros sitios (CSRF) pero sí al abrir un enlace.
 * - `Secure` cuando el sitio se sirve por HTTPS (`NEXT_PUBLIC_SITE_URL` https, es decir,
 *   producción): la cookie nunca viaja por HTTP en claro. En local (`http://localhost`)
 *   no se marca para que funcionen el desarrollo, los E2E y las peticiones con curl.
 * - Sin `HttpOnly`: el cliente de navegador de @supabase/ssr (`createBrowserClient`) lee
 *   y escribe la sesión con `document.cookie`, incompatible con `HttpOnly`. Mitigación:
 *   la app no usa ese cliente en ninguna pantalla, no guarda tokens en `localStorage` y
 *   no inyecta HTML sin escapar (React); ver la decisión en ARCHITECTURE §4.8.
 *
 * `maxAge` lo fija siempre la librería (400 días; la validez real la marca el refresh
 * token en Supabase Auth).
 */
export function getSessionCookieOptions(siteUrl: string = getSiteUrl()): CookieOptionsWithName {
  return {
    path: "/",
    sameSite: "lax",
    httpOnly: false,
    secure: new URL(siteUrl).protocol === "https:",
  };
}
