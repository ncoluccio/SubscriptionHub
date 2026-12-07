import { createBrowserClient } from "@supabase/ssr";

import type { Database } from "@/types/database";

import { getSessionCookieOptions } from "./cookie-options";
import { getSupabasePublicEnv } from "./env";

/**
 * Cliente de Supabase para Client Components (navegador). Usa la clave publicable y
 * la sesión guardada en cookies; RLS limita el acceso a los datos del usuario.
 */
export function createClient() {
  const { url, publishableKey } = getSupabasePublicEnv();
  return createBrowserClient<Database>(url, publishableKey, { cookieOptions: getSessionCookieOptions() });
}
