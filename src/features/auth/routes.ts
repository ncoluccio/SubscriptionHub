/**
 * Rutas de autenticación y validación de destinos de redirección (RF-01.4).
 * Módulo puro (sin Next ni Supabase): lo usan el proxy, las Server Actions, el
 * callback `/auth/confirm` y los formularios.
 */

/** Destino por defecto tras iniciar sesión o confirmar el correo. */
export const DEFAULT_AUTHENTICATED_PATH = "/dashboard";
export const LOGIN_PATH = "/login";
export const REGISTER_PATH = "/register";
export const FORGOT_PASSWORD_PATH = "/forgot-password";
export const RESET_PASSWORD_PATH = "/reset-password";
export const AUTH_CONFIRM_PATH = "/auth/confirm";
export const SIGN_OUT_PATH = "/auth/signout";

/**
 * Campo del formulario de cierre de sesión que elige el destino. Solo admite
 * `SIGN_OUT_TO_REGISTER` («Crear una cuenta» del aviso de modo demo, etapa 12); cualquier
 * otro valor lleva al login.
 */
export const SIGN_OUT_NEXT_PARAM = "next";
export const SIGN_OUT_TO_REGISTER = "register";

/** Nombre del parámetro que conserva el destino interno al pedir el login. */
export const NEXT_PARAM = "next";

/**
 * Secciones privadas (requieren sesión). Son también la lista blanca de destinos
 * admitidos tras el login: la propia sección o una subruta suya.
 */
export const PRIVATE_SECTIONS = ["/dashboard", "/subscriptions", "/categories", "/payments"] as const;

/** Páginas de acceso: con sesión iniciada se redirige a `/dashboard`. */
export const GUEST_ONLY_PATHS = [LOGIN_PATH, REGISTER_PATH] as const;

/**
 * Rutas públicas de autenticación. `/forgot-password` es accesible con o sin sesión;
 * `/reset-password` exige la sesión de recuperación (la comprueba la propia página).
 */
export const PUBLIC_AUTH_PATHS = [LOGIN_PATH, REGISTER_PATH, FORGOT_PASSWORD_PATH, RESET_PASSWORD_PATH] as const;

/** Un segmento de ruta seguro: minúsculas, dígitos y guiones (p. ej. `new`) o un UUID. */
const SAFE_SEGMENT = /^[a-z0-9-]{1,64}$/;
const MAX_REDIRECT_LENGTH = 512;

function matchesSection(pathname: string, section: string): boolean {
  return pathname === section || pathname.startsWith(`${section}/`);
}

/** `true` si la ruta pertenece a una sección privada (`/dashboard`, `/subscriptions/…`, …). */
export function isPrivatePath(pathname: string): boolean {
  return PRIVATE_SECTIONS.some((section) => matchesSection(pathname, section));
}

/** `true` si la ruta es una página solo para usuarios sin sesión (`/login`, `/register`). */
export function isGuestOnlyPath(pathname: string): boolean {
  return GUEST_ONLY_PATHS.some((path) => pathname === path);
}

/**
 * Devuelve `value` si es un destino interno autorizado; si no, `null`.
 *
 * Solo se aceptan rutas relativas de la lista blanca (`PRIVATE_SECTIONS` y sus
 * subrutas) con segmentos `[a-z0-9-]`, sin query ni fragmento. Así se rechazan, sin
 * necesidad de decodificar, URLs absolutas (`https://…`), protocolo relativo
 * (`//evil.com`), barras invertidas (`/\evil.com`), esquemas (`javascript:`),
 * codificaciones (`%2F`, `%5C`), recorridos (`/dashboard/..`), caracteres de control
 * y espacios.
 */
export function parseSafeRedirectPath(value: unknown): string | null {
  if (typeof value !== "string") return null;
  if (value.length === 0 || value.length > MAX_REDIRECT_LENGTH) return null;
  if (!value.startsWith("/")) return null;

  const segments = value.slice(1).split("/");
  if (!segments.every((segment) => SAFE_SEGMENT.test(segment))) return null;

  return isPrivatePath(value) ? value : null;
}

/** Destino interno autorizado o, si no lo es, `/dashboard`. */
export function getSafeRedirectPath(value: unknown, fallback: string = DEFAULT_AUTHENTICATED_PATH): string {
  return parseSafeRedirectPath(value) ?? fallback;
}

/** URL relativa de `/login` que conserva el destino interno (solo si es válido). */
export function buildLoginPath(next?: string | null): string {
  const safeNext = parseSafeRedirectPath(next);
  if (!safeNext || safeNext === DEFAULT_AUTHENTICATED_PATH) return LOGIN_PATH;
  return `${LOGIN_PATH}?${new URLSearchParams({ [NEXT_PARAM]: safeNext }).toString()}`;
}

/**
 * Comprobación CSRF de un formulario propio: la petición es del mismo origen si la
 * cabecera `Origin` coincide con el host. Los navegadores siempre envían `Origin` en un
 * POST; si falta (cliente que no es un navegador) no hay riesgo de CSRF y se acepta.
 * Un `Origin` opaco (`null`) o de otro sitio se rechaza.
 */
export function isSameOriginRequest(origin: string | null, host: string | null): boolean {
  if (origin === null) return true;
  if (!host) return false;
  try {
    const url = new URL(origin);
    return (url.protocol === "http:" || url.protocol === "https:") && url.host === host.toLowerCase();
  } catch {
    return false;
  }
}

/**
 * Destino tras cerrar la sesión (`POST /auth/signout`): el registro si el formulario lo pide
 * con `SIGN_OUT_TO_REGISTER` («Crear una cuenta» desde el modo demo) y, en cualquier otro
 * caso, el login con el aviso de sesión cerrada. Lista cerrada: nunca se redirige a un valor
 * enviado por el cliente.
 */
export function getSignOutRedirectPath(next: unknown): string {
  return next === SIGN_OUT_TO_REGISTER ? REGISTER_PATH : `${LOGIN_PATH}?notice=signed-out`;
}
