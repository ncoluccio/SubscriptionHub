import type { NextRequest } from "next/server";

import {
  DEFAULT_AUTHENTICATED_PATH,
  LOGIN_PATH,
  NEXT_PARAM,
  buildLoginPath,
  getSafeRedirectPath,
  isGuestOnlyPath,
  isPrivatePath,
} from "@/features/auth/routes";
import { redirectWithSession, updateSession } from "@/lib/supabase/proxy";

/** Cabecera que impide almacenar respuestas que dependen de la sesión (navegador, CDN o proxies). */
const NO_STORE = "private, no-cache, no-store, max-age=0, must-revalidate";

/**
 * Proxy de Next.js 16 (antes `middleware`): renueva la sesión de Supabase en cada
 * petición y aplica redirecciones optimistas (RF-01.4). NO es la única barrera: el
 * layout privado, las páginas y las Server Actions vuelven a verificar la identidad
 * en el servidor (`src/features/auth/session.ts`).
 */
export async function proxy(request: NextRequest) {
  const { response, user } = await updateSession(request);
  const { pathname } = request.nextUrl;
  const isNavigation = request.method === "GET" || request.method === "HEAD";
  const isPrivate = isPrivatePath(pathname);

  // Solo se redirigen navegaciones: las Server Actions (POST) verifican la sesión por sí mismas.
  if (isNavigation) {
    let destination: string | null = null;
    if (pathname === "/") destination = user ? DEFAULT_AUTHENTICATED_PATH : LOGIN_PATH;
    else if (isPrivate && !user) destination = buildLoginPath(pathname);
    else if (isGuestOnlyPath(pathname) && user) {
      destination = getSafeRedirectPath(request.nextUrl.searchParams.get(NEXT_PARAM));
    }

    if (destination) {
      const redirect = redirectWithSession(response, new URL(destination, request.url));
      redirect.headers.set("Cache-Control", NO_STORE);
      return redirect;
    }
  }

  if (isPrivate || user) response.headers.set("Cache-Control", NO_STORE);
  return response;
}

export const config = {
  matcher: [
    // Todas las rutas salvo los recursos estáticos (no necesitan sesión).
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
