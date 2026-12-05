/**
 * Traducción segura de errores de PostgreSQL/PostgREST a mensajes en español para las
 * operaciones de suscripciones. Nunca se muestra `error.message` ni `details` (texto
 * interno con nombres de restricciones o valores): solo se usa el `code` estable para
 * elegir un mensaje fijo. Módulo puro: sin Supabase ni React.
 */

export type SubscriptionOperation = "list" | "read" | "create" | "update" | "status" | "delete";

/** Forma mínima de un error de PostgREST (`PostgrestError`) que se necesita aquí. */
export interface PostgrestErrorLike {
  code?: string | null;
  /** Solo se compara con los códigos conocidos del trigger (`P0001`); nunca se muestra. */
  message?: string | null;
}

export const SUBSCRIPTION_ERROR_MESSAGES = {
  invalidForm: "Revisa los campos marcados.",
  notFound: "No se encontró la suscripción. Puede que se haya eliminado; recarga la página.",
  categoryUnavailable: "La categoría elegida ya no existe o no es tuya. Elige otra o «Sin categoría».",
  hasPayments:
    "No se puede eliminar esta suscripción porque tiene pagos registrados. Puedes cancelarla para conservar su historial.",
  sameStatus: "La suscripción ya está en ese estado.",
  conflict:
    "La suscripción ha cambiado mientras la editabas (por ejemplo, se ha registrado un pago). No se ha guardado nada: cierra el formulario y vuelve a abrirlo para editar los datos actualizados.",
  nextBillingAlreadyPaid:
    "Esa renovación ya está pagada. La próxima renovación debe ser posterior al último periodo abonado.",
  startDateAfterPayments:
    "La fecha de inicio no puede ser posterior a los pagos ya registrados ni coincidir con una renovación abonada.",
  invalidData: "Los datos de la suscripción no son válidos. Revísalos e inténtalo de nuevo.",
  forbidden: "No tienes permiso para realizar esta operación.",
  sessionExpired: "Tu sesión ha caducado o no es válida. Inicia sesión de nuevo.",
  loadFailed: "No se han podido cargar las suscripciones. Inténtalo de nuevo.",
  readFailed: "No se ha podido cargar la suscripción. Inténtalo de nuevo.",
  createFailed: "No se ha podido crear la suscripción. Inténtalo de nuevo.",
  updateFailed: "No se han podido guardar los cambios. Inténtalo de nuevo.",
  statusFailed: "No se ha podido cambiar el estado. Inténtalo de nuevo.",
  deleteFailed: "No se ha podido eliminar la suscripción. Inténtalo de nuevo.",
} as const;

const PG_CODES = {
  foreignKeyViolation: "23503",
  insufficientPrivilege: "42501",
  raiseException: "P0001",
} as const;

/** Datos rechazados por una restricción o con formato incorrecto. */
const INVALID_DATA_CODES = new Set(["23514", "23502", "22001", "22P02", "22007", "22008"]);

/** Errores de JWT de PostgREST (token caducado, inválido o ausente). */
const SESSION_CODES = new Set(["PGRST301", "PGRST302", "PGRST303"]);

const FALLBACK: Record<SubscriptionOperation, string> = {
  list: SUBSCRIPTION_ERROR_MESSAGES.loadFailed,
  read: SUBSCRIPTION_ERROR_MESSAGES.readFailed,
  create: SUBSCRIPTION_ERROR_MESSAGES.createFailed,
  update: SUBSCRIPTION_ERROR_MESSAGES.updateFailed,
  status: SUBSCRIPTION_ERROR_MESSAGES.statusFailed,
  delete: SUBSCRIPTION_ERROR_MESSAGES.deleteFailed,
};

/** Campos del formulario a los que se puede asociar un error de la BD. */
export type SubscriptionErrorField = "categoryId" | "startDate" | "nextBillingDate";

export interface SubscriptionErrorTranslation {
  message: string;
  /** Campo del formulario al que se asocia el error (categoría no disponible o fechas frente a los pagos). */
  field?: SubscriptionErrorField;
  /** Motivo que la interfaz trata aparte (ofrecer cancelar si tiene pagos). */
  reason?: "has-payments";
}

/** Códigos del trigger `subscriptions_guard_paid_periods` (SQLSTATE `P0001`), con su campo. */
const GUARD_ERRORS = {
  next_billing_already_paid: { message: SUBSCRIPTION_ERROR_MESSAGES.nextBillingAlreadyPaid, field: "nextBillingDate" },
  start_date_after_payments: { message: SUBSCRIPTION_ERROR_MESSAGES.startDateAfterPayments, field: "startDate" },
} as const satisfies Record<string, SubscriptionErrorTranslation>;

function isGuardCode(value: string): value is keyof typeof GUARD_ERRORS {
  return Object.hasOwn(GUARD_ERRORS, value);
}

/**
 * Traduce un error de la BD a un mensaje fijo en español:
 * - `23503` al eliminar (FK de `payments`, D3) → tiene pagos (ofrece cancelarla);
 * - `23503` o `42501` al crear o editar → la categoría no existe o no es propia (FK
 *   compuesta y RLS `with check`, D2/RN-12), asociado al campo de categoría. La
 *   aplicación nunca envía columnas protegidas, así que un `42501` al escribir solo
 *   puede venir de la categoría;
 * - `P0001` con un código del trigger de periodos abonados al editar o cambiar el estado
 *   (QA-002, QA-003) → su mensaje, asociado a la próxima renovación o a la fecha de inicio;
 * - `23514`, `23502`, `22001`, `22P02`, `22007`, `22008` al escribir → datos no válidos;
 * - `42501` en otras operaciones → sin permiso; JWT inválido → sesión caducada;
 * - cualquier otro (o sin código) → mensaje genérico de la operación, sin detalles.
 */
export function getSubscriptionErrorMessage(
  error: PostgrestErrorLike | null | undefined,
  operation: SubscriptionOperation,
): SubscriptionErrorTranslation {
  const code = error?.code ?? "";
  const isWrite = operation !== "list" && operation !== "read";
  const isSave = operation === "create" || operation === "update";
  if (code === PG_CODES.foreignKeyViolation && operation === "delete") {
    return { message: SUBSCRIPTION_ERROR_MESSAGES.hasPayments, reason: "has-payments" };
  }
  const guardCode = error?.message ?? "";
  if (
    (operation === "update" || operation === "status") &&
    code === PG_CODES.raiseException &&
    isGuardCode(guardCode)
  ) {
    return { ...GUARD_ERRORS[guardCode] };
  }
  if (isSave && (code === PG_CODES.foreignKeyViolation || code === PG_CODES.insufficientPrivilege)) {
    return { message: SUBSCRIPTION_ERROR_MESSAGES.categoryUnavailable, field: "categoryId" };
  }
  if (isWrite && INVALID_DATA_CODES.has(code)) return { message: SUBSCRIPTION_ERROR_MESSAGES.invalidData };
  if (code === PG_CODES.insufficientPrivilege) return { message: SUBSCRIPTION_ERROR_MESSAGES.forbidden };
  if (SESSION_CODES.has(code)) return { message: SUBSCRIPTION_ERROR_MESSAGES.sessionExpired };
  return { message: FALLBACK[operation] };
}
