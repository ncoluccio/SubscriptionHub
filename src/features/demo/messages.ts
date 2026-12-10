/**
 * Modo demo (etapa 12, ADR-15): textos, nombre visible del usuario y traducción segura de errores. Módulo puro (sin
 * Supabase ni React), cubierto por tests/unit/demo-messages.test.ts.
 *
 * Como en el resto de la aplicación, nunca se muestra `error.message` de Supabase: solo se
 * usa el `code` estable o el estado HTTP para elegir un mensaje fijo en español.
 */

/** Forma mínima de un error de Supabase Auth (`AuthError`) que se necesita aquí. */
export interface DemoAuthErrorLike {
  code?: string | null;
  status?: number | null;
}

export const DEMO_ERROR_MESSAGES = {
  /** Los usuarios anónimos están desactivados en el proyecto de Supabase. */
  disabled:
    "El modo demo no está disponible en este momento. Puedes crear una cuenta gratuita para probar la aplicación.",
  /** Límite de tasa de creación de usuarios anónimos (`rate_limit.anonymous_users`). */
  rateLimited:
    "Se han iniciado demasiadas demos en poco tiempo. Espera unos minutos y vuelve a intentarlo, o crea una cuenta.",
  /** Fallo de red o del servicio de autenticación (sin respuesta o 5xx). */
  unavailable: "No se ha podido conectar con el servicio. Comprueba tu conexión e inténtalo de nuevo.",
  /** La sesión demo se abrió, pero no se pudieron cargar los datos de ejemplo. */
  dataFailed: "No se han podido preparar los datos de ejemplo. Inténtalo de nuevo.",
  /** Cualquier otro rechazo. */
  unexpected: "No se ha podido iniciar la demo. Inténtalo de nuevo más tarde.",
} as const;

const DISABLED_CODES = new Set(["anonymous_provider_disabled", "signup_disabled"]);
const RATE_LIMIT_CODES = new Set(["over_request_rate_limit"]);

/** Mensaje en español, seguro para mostrar, para un error de `signInAnonymously`. */
export function getDemoSignInErrorMessage(error: DemoAuthErrorLike | null | undefined): string {
  const code = error?.code ?? "";
  const status = error?.status ?? null;

  if (RATE_LIMIT_CODES.has(code) || status === 429) return DEMO_ERROR_MESSAGES.rateLimited;
  if (DISABLED_CODES.has(code)) return DEMO_ERROR_MESSAGES.disabled;
  // supabase-js marca los fallos de red con `AuthRetryableFetchError` (estado 0 o sin estado).
  if (status === null || status === 0 || status >= 500) return DEMO_ERROR_MESSAGES.unavailable;
  return DEMO_ERROR_MESSAGES.unexpected;
}

/** Texto del aviso de modo demo que se muestra en todas las páginas privadas. */
export const DEMO_NOTICE = {
  title: "Estás en modo demo:",
  message: "los datos son de ejemplo y se eliminarán en 24 h.",
  createAccount: "Crear una cuenta",
  createAccountHint: "Al crear una cuenta se cierra la sesión demo y sus datos no se conservan.",
} as const;

/** Nombre que se muestra en lugar del email para un usuario anónimo (sesión demo). */
export const DEMO_USER_LABEL = "Usuario demo";

/** Identidad mínima para decidir cómo nombrar al usuario en la interfaz. */
export interface UserIdentity {
  email: string;
  isAnonymous: boolean;
}

/**
 * Nombre visible del usuario: su email o, en una sesión demo (anónima, sin email),
 * «Usuario demo». Una cuenta sin email que no sea anónima no debería existir; si existe,
 * también se muestra «Usuario demo» antes que un texto vacío.
 */
export function getUserDisplayLabel(user: UserIdentity): string {
  const email = user.email.trim();
  if (user.isAnonymous || email === "") return DEMO_USER_LABEL;
  return email;
}
