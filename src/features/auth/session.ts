import { redirect } from "next/navigation";
import { cache } from "react";

import { createClient } from "@/lib/supabase/server";

import { buildLoginPath } from "./routes";

/** Datos mínimos del usuario autenticado que necesita la interfaz. */
export interface AuthenticatedUser {
  id: string;
  /** Email de la cuenta; vacío en una sesión demo (usuario anónimo, etapa 12). */
  email: string;
  /** `true` en una sesión demo: usuario anónimo de Supabase Auth (claim `is_anonymous`). */
  isAnonymous: boolean;
}

/**
 * Usuario de la sesión actual, verificado en el servidor (capa de acceso a datos).
 *
 * Usa `getUser()`, que valida el access token contra el servidor de Supabase Auth en
 * cada petición: una sesión cerrada, revocada o manipulada devuelve `null`. Nunca se
 * confía en `getSession()` en el servidor. `cache` evita repetir la consulta dentro
 * de una misma petición (layout + página); no se comparte entre peticiones ni usuarios.
 */
export const getCurrentUser = cache(async (): Promise<AuthenticatedUser | null> => {
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();
  if (error || !user) return null;
  return { id: user.id, email: user.email ?? "", isAnonymous: user.is_anonymous === true };
});

/**
 * Exige una sesión válida: si no la hay, redirige a `/login` conservando `next`
 * (solo si es un destino interno autorizado).
 */
export async function requireUser(nextPath?: string): Promise<AuthenticatedUser> {
  const user = await getCurrentUser();
  if (!user) redirect(buildLoginPath(nextPath));
  return user;
}
