/**
 * Traducción segura de errores del registro y la lectura de pagos a mensajes en español
 * (ARCHITECTURE §12.6). La función `register_subscription_payment` lanza `P0001` con un
 * código estable en inglés como mensaje (`period_already_paid`…); solo se reconocen los
 * códigos de la lista y nunca se muestra `message`, `details` ni `hint` tal cual. Módulo
 * puro: sin Supabase ni React.
 */
import type { RegisterPaymentField } from "./schemas";

export type PaymentOperation = "list" | "read" | "register";

/** Forma mínima de un error de PostgREST (`PostgrestError`) que se necesita aquí. */
export interface PostgrestErrorLike {
  code?: string | null;
  message?: string | null;
}

/** Códigos que devuelve `register_subscription_payment` (SQLSTATE `P0001`). */
export const PAYMENT_RPC_ERRORS = [
  "not_authenticated",
  "subscription_not_found",
  "subscription_not_active",
  "period_not_pending",
  "period_already_paid",
  "invalid_amount",
  "invalid_payment_date",
  "payment_date_in_future",
  "payment_date_before_start",
  "notes_too_long",
] as const;
export type PaymentRpcError = (typeof PAYMENT_RPC_ERRORS)[number];

export const PAYMENT_ERROR_MESSAGES = {
  invalidForm: "Revisa los campos marcados.",
  sessionExpired: "Tu sesión ha caducado o no es válida. Inicia sesión de nuevo.",
  subscriptionNotFound: "No se encontró la suscripción. Puede que se haya eliminado; recarga la página.",
  subscriptionNotActive: "Solo se pueden registrar pagos de suscripciones activas. Recarga la página.",
  conflict:
    "Esta renovación ya se registró o cambió; se han actualizado los datos. Revísalos antes de volver a intentarlo.",
  invalidAmount: "El importe no es válido: debe ser mayor que 0, como mucho 99.999,99 € y con 2 decimales.",
  invalidPaymentDate: "Introduce una fecha de pago válida.",
  paymentDateInFuture: "La fecha de pago no puede ser posterior a hoy.",
  paymentDateBeforeStart: "La fecha de pago no puede ser anterior al inicio de la suscripción.",
  notesTooLong: "Las observaciones no pueden superar los 500 caracteres.",
  invalidData: "Los datos del pago no son válidos. Revísalos e inténtalo de nuevo.",
  forbidden: "No tienes permiso para realizar esta operación.",
  loadFailed: "No se han podido cargar los pagos. Inténtalo de nuevo.",
  readFailed: "No se ha podido cargar el pago. Inténtalo de nuevo.",
  registerFailed: "No se ha podido registrar el pago. Inténtalo de nuevo.",
} as const;

export interface PaymentErrorTranslation {
  message: string;
  /** Campo del formulario al que se asocia el error. */
  field?: RegisterPaymentField;
  /**
   * `conflict`: la renovación ya se registró o cambió (petición repetida, obsoleta o
   * simultánea); la interfaz refresca los datos. `stale`: la suscripción ya no existe o no
   * está activa; también se refresca.
   */
  reason?: "conflict" | "stale";
}

const RPC_TRANSLATIONS: Readonly<Record<PaymentRpcError, PaymentErrorTranslation>> = {
  not_authenticated: { message: PAYMENT_ERROR_MESSAGES.sessionExpired },
  subscription_not_found: { message: PAYMENT_ERROR_MESSAGES.subscriptionNotFound, reason: "stale" },
  subscription_not_active: { message: PAYMENT_ERROR_MESSAGES.subscriptionNotActive, reason: "stale" },
  period_not_pending: { message: PAYMENT_ERROR_MESSAGES.conflict, reason: "conflict" },
  period_already_paid: { message: PAYMENT_ERROR_MESSAGES.conflict, reason: "conflict" },
  invalid_amount: { message: PAYMENT_ERROR_MESSAGES.invalidAmount, field: "amount" },
  invalid_payment_date: { message: PAYMENT_ERROR_MESSAGES.invalidPaymentDate, field: "paymentDate" },
  payment_date_in_future: { message: PAYMENT_ERROR_MESSAGES.paymentDateInFuture, field: "paymentDate" },
  payment_date_before_start: { message: PAYMENT_ERROR_MESSAGES.paymentDateBeforeStart, field: "paymentDate" },
  notes_too_long: { message: PAYMENT_ERROR_MESSAGES.notesTooLong, field: "notes" },
};

const RAISE_EXCEPTION = "P0001";
const UNIQUE_VIOLATION = "23505";
const INSUFFICIENT_PRIVILEGE = "42501";

/** Datos rechazados por una restricción o con formato incorrecto. */
const INVALID_DATA_CODES = new Set(["23514", "23502", "22001", "22P02", "22007", "22008", "22003"]);

/** Errores de JWT de PostgREST (token caducado, inválido o ausente). */
const SESSION_CODES = new Set(["PGRST301", "PGRST302", "PGRST303"]);

const FALLBACK: Record<PaymentOperation, string> = {
  list: PAYMENT_ERROR_MESSAGES.loadFailed,
  read: PAYMENT_ERROR_MESSAGES.readFailed,
  register: PAYMENT_ERROR_MESSAGES.registerFailed,
};

/** Código de la función si el error es uno de los conocidos (`P0001` + mensaje exacto). */
export function getPaymentRpcErrorCode(error: PostgrestErrorLike | null | undefined): PaymentRpcError | null {
  if (error?.code !== RAISE_EXCEPTION) return null;
  return PAYMENT_RPC_ERRORS.find((code) => code === error.message) ?? null;
}

/**
 * Traduce un error a un mensaje fijo en español:
 * - `P0001` con un código conocido de la función → su mensaje (con campo o motivo);
 * - `23505` al registrar (último recurso de la unicidad por renovación) → conflicto;
 * - `23514`, `23502`, `22001`, `22P02`, `22007`, `22008`, `22003` al registrar → datos no válidos;
 * - `42501` → sin permiso; JWT inválido → sesión caducada;
 * - cualquier otro (también un `P0001` desconocido) → mensaje genérico de la operación.
 */
export function getPaymentErrorMessage(
  error: PostgrestErrorLike | null | undefined,
  operation: PaymentOperation,
): PaymentErrorTranslation {
  const code = error?.code ?? "";
  if (operation === "register") {
    const rpcCode = getPaymentRpcErrorCode(error);
    if (rpcCode) return RPC_TRANSLATIONS[rpcCode];
    if (code === UNIQUE_VIOLATION) return RPC_TRANSLATIONS.period_already_paid;
    if (INVALID_DATA_CODES.has(code)) return { message: PAYMENT_ERROR_MESSAGES.invalidData };
  }
  if (code === INSUFFICIENT_PRIVILEGE) return { message: PAYMENT_ERROR_MESSAGES.forbidden };
  if (SESSION_CODES.has(code)) return { message: PAYMENT_ERROR_MESSAGES.sessionExpired };
  return { message: FALLBACK[operation] };
}
