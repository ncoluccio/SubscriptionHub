"use server";

import { redirect } from "next/navigation";

import { DEFAULT_AUTHENTICATED_PATH } from "@/features/auth/routes";
import { createClient } from "@/lib/supabase/server";

import { DEMO_ERROR_MESSAGES, getDemoSignInErrorMessage } from "./messages";

/**
 * Resultado de `startDemo`. Si todo va bien la acción redirige al dashboard (no devuelve
 * nada); solo devuelve la rama de error, con un mensaje fijo en español.
 */
export type DemoActionResult = { ok: false; error: string };

/** Estado del botón «Probar demo» (`null` antes del primer intento). */
export type DemoActionState = DemoActionResult | null;

/**
 * «Probar demo» (etapa 12, ADR-15): abre una sesión ANÓNIMA de Supabase Auth, carga los
 * datos de ejemplo de esa cuenta con la RPC `create_demo_data` y redirige al dashboard.
 *
 * - No recibe datos del cliente (el botón no envía campos): no hay nada que validar con
 *   Zod. La identidad sale siempre de la sesión, y la RPC solo actúa sobre `auth.uid()` y
 *   rechaza a los usuarios que no son anónimos.
 * - Si ya hay una sesión registrada (p. ej. una pestaña antigua del login), no se toca: se
 *   redirige al dashboard sin abrir otra sesión ni cargar datos de ejemplo.
 * - Si ya hay una sesión demo, se reutiliza (la RPC es idempotente) en lugar de crear otro
 *   usuario anónimo.
 * - Si la carga de datos falla en una sesión recién abierta, se cierra esa sesión para no
 *   dejar una demo vacía; el siguiente intento empieza de cero.
 * - El límite de tasa lo aplica Supabase Auth (`rate_limit.anonymous_users`); los errores
 *   se traducen con `getDemoSignInErrorMessage`, nunca con el texto interno.
 */
export async function startDemo(): Promise<DemoActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user && !user.is_anonymous) redirect(DEFAULT_AUTHENTICATED_PATH);

  const newSession = !user;
  if (newSession) {
    const { error } = await supabase.auth.signInAnonymously();
    if (error) return { ok: false, error: getDemoSignInErrorMessage(error) };
  }

  const { error } = await supabase.rpc("create_demo_data");
  if (error) {
    if (newSession) await supabase.auth.signOut({ scope: "local" });
    return { ok: false, error: DEMO_ERROR_MESSAGES.dataFailed };
  }

  redirect(DEFAULT_AUTHENTICATED_PATH);
}
