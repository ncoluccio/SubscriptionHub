import { redirect } from "next/navigation";

import { DEFAULT_AUTHENTICATED_PATH, LOGIN_PATH } from "@/features/auth/routes";
import { getCurrentUser } from "@/features/auth/session";

/** Ruta bloqueante: decide en el servidor según la sesión (no hay contenido estático). */
export const instant = false;

/**
 * `/` redirige según el estado de la sesión (RF-01.4). El proxy ya lo hace antes de
 * llegar aquí; esta página es la segunda barrera si el proxy no se ejecutara.
 */
export default async function Home() {
  const user = await getCurrentUser();
  redirect(user ? DEFAULT_AUTHENTICATED_PATH : LOGIN_PATH);
}
