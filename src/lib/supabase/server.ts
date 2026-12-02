import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { connection } from "next/server";

import type { Database } from "@/types/database";

import { getSessionCookieOptions } from "./cookie-options";
import { getSupabasePublicEnv } from "./env";

/**
 * Cliente de Supabase para Server Components, Server Actions y Route Handlers.
 * Opera siempre como el usuario de la sesión (cookies) con la clave publicable:
 * RLS limita el acceso a sus propios datos. Crear uno nuevo por petición.
 *
 * `await connection()`: supabase-js lee el reloj de forma síncrona (`Date.now()`) al
 * cargar la sesión. Con Cache Components, Next.js trata esa E/S síncrona durante el
 * prerender (también en el de cada petición) como un error ("encountered the unstable
 * value Date.now() while prerendering"), y `instant = false` no lo resuelve. La solución
 * documentada es esperar a `connection()` antes de la llamada, para que se ejecute solo
 * en tiempo de petición (node_modules/next/dist/docs/01-app/02-guides/
 * migrating-to-cache-components.md, «Fix synchronous IO»). No cambia nada en Server
 * Actions ni Route Handlers, que siempre se ejecutan en tiempo de petición.
 */
export async function createClient() {
  await connection();
  const cookieStore = await cookies();
  const { url, publishableKey } = getSupabasePublicEnv();

  return createServerClient<Database>(url, publishableKey, {
    cookieOptions: getSessionCookieOptions(),
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Desde un Server Component no se pueden escribir cookies: el refresco de la
          // sesión lo hace el proxy de Next.js (src/proxy.ts) antes de renderizar.
        }
      },
    },
  });
}
