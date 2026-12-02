import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";

import {
  FORGOT_PASSWORD_PATH,
  LOGIN_PATH,
  NEXT_PARAM,
  RESET_PASSWORD_PATH,
  getSafeRedirectPath,
} from "@/features/auth/routes";
import { createClient } from "@/lib/supabase/server";

/** Tipos de enlace que acepta este callback (confirmación de registro y recuperación). */
const ALLOWED_TYPES = ["email", "signup", "recovery"] as const satisfies readonly EmailOtpType[];
type AllowedType = (typeof ALLOWED_TYPES)[number];

function parseType(value: string | null): AllowedType | null {
  return ALLOWED_TYPES.find((type) => type === value) ?? null;
}

/** Los token_hash de Supabase Auth son hexadecimales; cualquier otro valor se rechaza sin consultar. */
const TOKEN_HASH_PATTERN = /^[A-Za-z0-9_-]{1,256}$/;

/**
 * Callback de los enlaces de correo de Supabase Auth (flujo `token_hash` recomendado
 * por @supabase/ssr): verifica el token en el servidor con `verifyOtp`, que crea la
 * sesión en cookies, y redirige a un destino interno.
 *
 * - Confirmación de registro (`type=email|signup`) → `next` autorizado o `/dashboard`.
 * - Recuperación (`type=recovery`) → siempre `/reset-password`.
 * - Enlace inválido, usado o caducado → `/login` o `/forgot-password` con un aviso fijo.
 */
/** Redirección relativa al propio sitio que no se puede almacenar en caché (puede llevar cookies de sesión). */
function redirectTo(request: NextRequest, path: string): NextResponse {
  const response = NextResponse.redirect(new URL(path, request.url));
  response.headers.set("Cache-Control", "private, no-cache, no-store, max-age=0, must-revalidate");
  return response;
}

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const tokenHash = searchParams.get("token_hash");
  const type = parseType(searchParams.get("type"));
  const failurePath = `${type === "recovery" ? FORGOT_PASSWORD_PATH : LOGIN_PATH}?notice=link-invalid`;

  if (!type || !tokenHash || !TOKEN_HASH_PATTERN.test(tokenHash)) return redirectTo(request, failurePath);

  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
  if (error) return redirectTo(request, failurePath);

  return redirectTo(
    request,
    type === "recovery" ? RESET_PASSWORD_PATH : getSafeRedirectPath(searchParams.get(NEXT_PARAM)),
  );
}
