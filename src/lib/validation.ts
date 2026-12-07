/**
 * Validación de formularios con Zod, común a todas las funcionalidades (autenticación,
 * categorías, suscripciones, pagos). La usan el cliente (validación en línea) y las
 * Server Actions (validación en el servidor). Módulo puro: sin React, Next ni Supabase.
 */
import type { z } from "zod";

/** Errores por campo: el primer mensaje de cada campo. */
export type FieldErrors<TField extends string> = Partial<Record<TField, string>>;

export type ValidationResult<TOutput, TField extends string> =
  { success: true; data: TOutput } | { success: false; fieldErrors: FieldErrors<TField> };

function isField<TField extends string>(fields: readonly TField[], value: PropertyKey | undefined): value is TField {
  return typeof value === "string" && fields.some((field) => field === value);
}

/**
 * Valida la entrada de un formulario con un esquema y devuelve los datos o el primer
 * error de cada campo, listo para mostrar. Solo se leen los campos indicados, así que
 * cualquier otro valor enviado por el cliente (p. ej. `user_id`) se ignora.
 */
export function validateInput<TOutput, TField extends string>(
  schema: z.ZodType<TOutput>,
  fields: readonly TField[],
  input: unknown,
): ValidationResult<TOutput, TField> {
  const source: Readonly<Record<string, unknown>> = isRecord(input) ? input : {};
  const picked: Record<string, unknown> = {};
  for (const field of fields) picked[field] = source[field];

  const parsed = schema.safeParse(picked);
  if (parsed.success) return { success: true, data: parsed.data };

  const fieldErrors: FieldErrors<TField> = {};
  for (const issue of parsed.error.issues) {
    const field = issue.path[0];
    if (isField(fields, field) && fieldErrors[field] === undefined) fieldErrors[field] = issue.message;
  }
  return { success: false, fieldErrors };
}

/** `true` si el valor es un objeto plano indexable (no `null` ni un array). */
export function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
