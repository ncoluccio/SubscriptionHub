/**
 * Traducción segura de errores de Supabase Auth a mensajes en español.
 *
 * Nunca se muestra `error.message` (texto interno en inglés, con detalles del
 * servidor): solo se usa el `code` estable de Supabase Auth para elegir un mensaje
 * fijo. Los mensajes no permiten averiguar si una cuenta existe (sin enumeración).
 * Módulo puro: sin Supabase ni React.
 */

export type AuthOperation = "login" | "register" | "forgotPassword" | "resetPassword" | "confirm" | "logout";

/** Forma mínima de un error de Supabase Auth (`AuthError`) que se necesita aquí. */
export interface AuthErrorLike {
  code?: string | null;
  status?: number | null;
}

export const AUTH_ERROR_MESSAGES = {
  invalidCredentials: "Email o contraseña incorrectos.",
  emailNotConfirmed:
    "Debes confirmar tu correo electrónico antes de iniciar sesión. Revisa tu bandeja de entrada y abre el enlace que te hemos enviado.",
  registerFailed: "No se ha podido completar el registro. Revisa los datos e inténtalo de nuevo.",
  weakPassword: "La contraseña no es lo bastante segura. Elige otra de al menos 8 caracteres.",
  samePassword: "La nueva contraseña debe ser distinta de la actual.",
  rateLimited: "Has realizado demasiados intentos. Espera unos minutos y vuelve a intentarlo.",
  signupDisabled: "El registro de nuevas cuentas no está disponible en este momento.",
  linkInvalid: "El enlace no es válido, ya se ha utilizado o ha caducado. Solicita uno nuevo.",
  sessionExpired: "Tu sesión ha caducado o no es válida. Inicia sesión de nuevo.",
  logoutFailed: "No se ha podido cerrar la sesión. Inténtalo de nuevo.",
  unexpected: "Se ha producido un error inesperado. Inténtalo de nuevo más tarde.",
} as const;

/** Mensajes de éxito de los formularios de autenticación. */
export const AUTH_SUCCESS_MESSAGES = {
  register:
    "Te hemos enviado un correo de confirmación. Abre el enlace del mensaje para activar tu cuenta y después inicia sesión.",
  forgotPassword:
    "Si existe una cuenta con ese correo, recibirás un enlace para restablecer la contraseña. Revisa tu bandeja de entrada.",
} as const;

const RATE_LIMIT_CODES = new Set(["over_request_rate_limit", "over_email_send_rate_limit", "over_sms_send_rate_limit"]);
const SESSION_CODES = new Set([
  "session_not_found",
  "session_expired",
  "refresh_token_not_found",
  "refresh_token_already_used",
  "bad_jwt",
  "no_authorization",
  "reauthentication_needed",
]);
const LINK_CODES = new Set([
  "otp_expired",
  "otp_disabled",
  "flow_state_expired",
  "flow_state_not_found",
  "bad_code_verifier",
]);

/** Mensaje en español, seguro para mostrar, para un error de Supabase Auth en una operación. */
export function getAuthErrorMessage(error: AuthErrorLike | null | undefined, operation: AuthOperation): string {
  const code = error?.code ?? "";

  if (RATE_LIMIT_CODES.has(code) || error?.status === 429) return AUTH_ERROR_MESSAGES.rateLimited;

  switch (operation) {
    case "login":
      if (code === "email_not_confirmed") return AUTH_ERROR_MESSAGES.emailNotConfirmed;
      // Credenciales incorrectas, usuario inexistente o cualquier otro rechazo: el mismo
      // mensaje genérico (RF-01.2), para no revelar si la cuenta existe.
      if (code === "invalid_credentials" || code === "user_not_found" || error?.status === 400) {
        return AUTH_ERROR_MESSAGES.invalidCredentials;
      }
      return AUTH_ERROR_MESSAGES.unexpected;
    case "register":
      if (code === "signup_disabled" || code === "email_provider_disabled") return AUTH_ERROR_MESSAGES.signupDisabled;
      if (code === "weak_password") return AUTH_ERROR_MESSAGES.weakPassword;
      // `email_address_invalid` y otros rechazos que no dependen de que la cuenta exista
      // (`user_already_exists`, `email_exists` y los 429 los resuelve antes
      // `getRegisterOutcome` como éxito neutro).
      if (error?.status === 400 || error?.status === 422) return AUTH_ERROR_MESSAGES.registerFailed;
      return AUTH_ERROR_MESSAGES.unexpected;
    case "resetPassword":
      if (code === "same_password") return AUTH_ERROR_MESSAGES.samePassword;
      if (code === "weak_password") return AUTH_ERROR_MESSAGES.weakPassword;
      if (SESSION_CODES.has(code) || error?.status === 401 || error?.status === 403) {
        return AUTH_ERROR_MESSAGES.linkInvalid;
      }
      return AUTH_ERROR_MESSAGES.unexpected;
    case "confirm":
      if (LINK_CODES.has(code) || error?.status === 401 || error?.status === 403 || error?.status === 404) {
        return AUTH_ERROR_MESSAGES.linkInvalid;
      }
      return AUTH_ERROR_MESSAGES.unexpected;
    case "logout":
      return AUTH_ERROR_MESSAGES.logoutFailed;
    case "forgotPassword":
      return AUTH_ERROR_MESSAGES.unexpected;
  }
}

/**
 * Códigos con los que Supabase Auth indica que el email ya tiene una cuenta. Con la
 * confirmación de correo activada, `signUp` responde `user_already_exists` (422) a un
 * email ya confirmado (comprobado en tests/integration/auth.test.ts).
 */
const ACCOUNT_EXISTS_CODES = new Set(["user_already_exists", "email_exists"]);

/** Resultado visible de un intento de registro. */
export type RegisterOutcome = { ok: true; message: string } | { ok: false; error: string };

export interface RegisterOutcomeOptions {
  /** Destino del aviso de límite (por defecto, `console.warn`: log del servidor). */
  warn?: (message: string) => void;
}

/** Formato de los `code` de Supabase Auth (p. ej. `over_email_send_rate_limit`). */
const AUTH_CODE_FORMAT = /^[a-z0-9_]{1,64}$/;

/**
 * Aviso para el log del servidor cuando el registro recibe un 429 y se muestra la
 * respuesta neutra (H9, issue #7): sin él, un límite global del proyecto (p. ej. el de
 * correos por hora en producción) pasaría sin dejar rastro. Solo incluye el `code` de
 * Supabase (validado contra su formato; si no lo cumple, `desconocido`): nunca el email,
 * la contraseña ni el mensaje interno. Texto fijo sin la palabra «Error» para que la
 * revisión del log de los E2E no lo confunda con un fallo del servidor.
 */
export function getRegisterRateLimitWarning(code: string | null | undefined): string {
  const safeCode = code && AUTH_CODE_FORMAT.test(code) ? code : "desconocido";
  return `[auth] Registro limitado por Supabase Auth (429); se muestra la respuesta neutra. Código: ${safeCode}`;
}

/**
 * Decide qué ve el usuario tras `signUp` sin revelar si el email ya estaba registrado
 * (RF-01.1). Reciben el mismo mensaje neutro de éxito: un email nuevo, una cuenta ya
 * confirmada (`user_already_exists`/`email_exists`), una cuenta pendiente de confirmar
 * (Supabase reenvía el correo o, dentro de `max_frequency`, responde 429) y cualquier
 * límite (429). Solo se comunican los errores que no dependen de que la cuenta exista
 * (registro desactivado, contraseña rechazada, datos inválidos, fallo del servicio).
 * Los 429 neutralizados se registran en el servidor con `getRegisterRateLimitWarning`.
 */
export function getRegisterOutcome(
  error: AuthErrorLike | null | undefined,
  { warn = console.warn }: RegisterOutcomeOptions = {},
): RegisterOutcome {
  const code = error?.code ?? "";
  if (error && (RATE_LIMIT_CODES.has(code) || error.status === 429)) {
    warn(getRegisterRateLimitWarning(code));
    return { ok: true, message: AUTH_SUCCESS_MESSAGES.register };
  }
  const neutral = !error || ACCOUNT_EXISTS_CODES.has(code);
  if (neutral) return { ok: true, message: AUTH_SUCCESS_MESSAGES.register };
  return { ok: false, error: getAuthErrorMessage(error, "register") };
}

/**
 * Avisos que se muestran en las páginas de acceso a partir de un código en la URL
 * (`/login?error=…`, `/forgot-password?error=…`). Solo se aceptan estos códigos: nunca
 * se refleja texto arbitrario de la URL.
 */
export const AUTH_NOTICE_MESSAGES = {
  "link-invalid": AUTH_ERROR_MESSAGES.linkInvalid,
  "session-expired": AUTH_ERROR_MESSAGES.sessionExpired,
  "password-updated": "Tu contraseña se ha actualizado. Ya puedes iniciar sesión con la nueva contraseña.",
  "signed-out": "Has cerrado la sesión.",
} as const;

export type AuthNoticeCode = keyof typeof AUTH_NOTICE_MESSAGES;

function isAuthNoticeCode(value: string): value is AuthNoticeCode {
  return Object.hasOwn(AUTH_NOTICE_MESSAGES, value);
}

/** Mensaje del aviso para un código de la URL, o `null` si el código no es conocido. */
export function getAuthNotice(code: unknown): { code: AuthNoticeCode; message: string } | null {
  if (typeof code !== "string" || !isAuthNoticeCode(code)) return null;
  return { code, message: AUTH_NOTICE_MESSAGES[code] };
}
