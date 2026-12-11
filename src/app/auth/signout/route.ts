import { NextResponse, type NextRequest } from "next/server";

import { SIGN_OUT_NEXT_PARAM, getSignOutRedirectPath, isSameOriginRequest } from "@/features/auth/routes";
import { createClient } from "@/lib/supabase/server";

/** Campo `next` del formulario, o `null` si el cuerpo no es un formulario. */
async function readNextField(request: NextRequest): Promise<FormDataEntryValue | null> {
  try {
    return (await request.formData()).get(SIGN_OUT_NEXT_PARAM);
  } catch {
    return null;
  }
}

/**
 * Cierre de sesión (`POST /auth/signout`, formulario HTML normal).
 *
 * - Revoca la sesión actual en Supabase Auth y borra las cookies (`scope: "local"`
 *   borra las cookies siempre, aunque falle la red).
 * - Responde con una redirección 303 a `/login`: el navegador hace una navegación
 *   COMPLETA, de modo que se descarta todo el estado del cliente (caché del router y
 *   páginas conservadas por `<Activity>` de Cache Components) y ningún dato privado
 *   queda en memoria ni en el DOM tras salir.
 * - «Crear una cuenta» del aviso de modo demo (etapa 12) envía `next=register` y termina en
 *   `/register`; cualquier otro valor se ignora (`getSignOutRedirectPath`, lista cerrada).
 * - Solo acepta peticiones del mismo origen (protección CSRF de un formulario propio).
 */
export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request.headers.get("origin"), request.headers.get("host"))) {
    return new NextResponse("Origen no permitido", { status: 403 });
  }

  const destination = getSignOutRedirectPath(await readNextField(request));
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });

  const response = NextResponse.redirect(new URL(destination, request.url), 303);
  response.headers.set("Cache-Control", "private, no-cache, no-store, max-age=0, must-revalidate");
  return response;
}
