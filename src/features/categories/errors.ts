/**
 * Traducción segura de errores de PostgreSQL/PostgREST a mensajes en español para las
 * operaciones de categorías. Nunca se muestra `error.message` ni `details` (texto
 * interno, en inglés, con nombres de restricciones o valores): solo se usa el `code`
 * estable para elegir un mensaje fijo. Módulo puro: sin Supabase ni React.
 */

export type CategoryOperation = "list" | "create" | "update" | "delete";

/** Forma mínima de un error de PostgREST (`PostgrestError`) que se necesita aquí. */
export interface PostgrestErrorLike {
  code?: string | null;
}

export const CATEGORY_ERROR_MESSAGES = {
  invalidForm: "Revisa los campos marcados.",
  duplicate: "Ya tienes una categoría con ese nombre.",
  inUse:
    "No se puede eliminar esta categoría porque tiene suscripciones vinculadas. Reasígnalas antes a otra categoría o a «Sin categoría».",
  invalidData: "Los datos de la categoría no son válidos. Revísalos e inténtalo de nuevo.",
  notFound: "La categoría no existe o no tienes acceso a ella. Recarga la página.",
  forbidden: "No tienes permiso para realizar esta operación.",
  sessionExpired: "Tu sesión ha caducado o no es válida. Inicia sesión de nuevo.",
  loadFailed: "No se han podido cargar las categorías. Inténtalo de nuevo.",
  createFailed: "No se ha podido crear la categoría. Inténtalo de nuevo.",
  updateFailed: "No se han podido guardar los cambios. Inténtalo de nuevo.",
  deleteFailed: "No se ha podido eliminar la categoría. Inténtalo de nuevo.",
} as const;

/** Códigos de PostgreSQL que se traducen. */
const PG_CODES = {
  uniqueViolation: "23505",
  foreignKeyViolation: "23503",
  insufficientPrivilege: "42501",
} as const;

/** Datos rechazados por una restricción o con formato incorrecto. */
const INVALID_DATA_CODES = new Set(["23514", "23502", "22001", "22P02"]);

/** Errores de JWT de PostgREST (token caducado, inválido o ausente). */
const SESSION_CODES = new Set(["PGRST301", "PGRST302", "PGRST303"]);

const FALLBACK: Record<CategoryOperation, string> = {
  list: CATEGORY_ERROR_MESSAGES.loadFailed,
  create: CATEGORY_ERROR_MESSAGES.createFailed,
  update: CATEGORY_ERROR_MESSAGES.updateFailed,
  delete: CATEGORY_ERROR_MESSAGES.deleteFailed,
};

export interface CategoryErrorTranslation {
  message: string;
  /** Campo del formulario al que se asocia el error (nombre duplicado). */
  field?: "name";
}

/**
 * Traduce un error de la BD a un mensaje fijo en español:
 * - `23505` al crear o editar (índice único `(user_id, lower(name))`) → nombre
 *   duplicado, asociado al campo `name` (también cuando dos peticiones compiten);
 * - `23503` al eliminar (FK de `subscriptions`) → categoría en uso;
 * - `23514`, `23502`, `22001`, `22P02` al escribir → datos no válidos;
 * - `42501` (RLS o falta de privilegios) → sin permiso; JWT inválido → sesión caducada;
 * - cualquier otro (o sin código) → mensaje genérico de la operación, sin detalles.
 */
export function getCategoryErrorMessage(
  error: PostgrestErrorLike | null | undefined,
  operation: CategoryOperation,
): CategoryErrorTranslation {
  const code = error?.code ?? "";
  const isWrite = operation !== "list";
  if (code === PG_CODES.uniqueViolation && (operation === "create" || operation === "update")) {
    return { message: CATEGORY_ERROR_MESSAGES.duplicate, field: "name" };
  }
  if (code === PG_CODES.foreignKeyViolation && operation === "delete") {
    return { message: CATEGORY_ERROR_MESSAGES.inUse };
  }
  if (isWrite && INVALID_DATA_CODES.has(code)) return { message: CATEGORY_ERROR_MESSAGES.invalidData };
  if (code === PG_CODES.insufficientPrivilege) return { message: CATEGORY_ERROR_MESSAGES.forbidden };
  if (SESSION_CODES.has(code)) return { message: CATEGORY_ERROR_MESSAGES.sessionExpired };
  return { message: FALLBACK[operation] };
}
