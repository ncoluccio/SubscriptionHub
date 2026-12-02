import { createServerClient } from "@supabase/ssr";
import type { User } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";

import type { Database } from "@/types/database";

import { getSessionCookieOptions } from "./cookie-options";
import { getSupabasePublicEnv } from "./env";

export interface SessionUpdate {
  /** Respuesta que continúa la petición con las cookies de sesión actualizadas. */
  response: NextResponse;
  /** Usuario verificado por el servidor de Auth, o `null` si no hay sesión válida. */
  user: User | null;
}

/**
 * Refresca la sesión de Supabase en el proxy de Next.js (patrón oficial de
 * @supabase/ssr): lee las cookies de la petición, renueva el access token si ha
 * caducado (usando el refresh token) y escribe las cookies nuevas tanto en la
 * petición (para los Server Components de esta misma petición) como en la respuesta
 * (para el navegador), junto con las cabeceras anti-caché que indica la librería.
 *
 * La identidad se verifica con `getUser()`, que valida el token contra el servidor de
 * Auth y detecta sesiones cerradas o revocadas (si no existe, borra las cookies).
 * Nunca se usa `getSession()` como fuente de confianza.
 */
export async function updateSession(request: NextRequest): Promise<SessionUpdate> {
  let response = NextResponse.next({ request });
  const { url, publishableKey } = getSupabasePublicEnv();

  const supabase = createServerClient<Database>(url, publishableKey, {
    cookieOptions: getSessionCookieOptions(),
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) response.cookies.set(name, value, options);
        for (const [key, value] of Object.entries(headers)) response.headers.set(key, value);
      },
    },
  });

  // No debe ejecutarse código entre createServerClient y esta llamada: es la que
  // dispara el refresco de la sesión (si hace falta) antes de generar la respuesta.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return { response, user };
}

/**
 * Crea una redirección que conserva las cookies y cabeceras escritas por
 * `updateSession` (sesión renovada o borrada), como exige @supabase/ssr al devolver
 * una respuesta distinta de la original.
 */
export function redirectWithSession(from: NextResponse, destination: URL): NextResponse {
  const redirect = NextResponse.redirect(destination);
  for (const cookie of from.cookies.getAll()) redirect.cookies.set(cookie);
  for (const header of ["cache-control", "expires", "pragma"]) {
    const value = from.headers.get(header);
    if (value) redirect.headers.set(header, value);
  }
  return redirect;
}
