/**
 * Esquemas Zod de categorías (RF-02), compartidos por el cliente (validación en línea)
 * y las Server Actions (validación en el servidor). Módulo puro: sin React, Next ni
 * Supabase. Reflejan las restricciones de la BD (D8): nombre de 1 a 50 caracteres sin
 * contar los espacios de los extremos y color `#rrggbb` en minúsculas. La unicidad del
 * nombre por usuario la garantiza la BD (índice único `(user_id, lower(name))`).
 */
import { z } from "@/lib/zod";

import { UNCATEGORIZED_COLOR, normalizeHexColor } from "./colors";

/** Longitud máxima del nombre (check `categories_name_length` de la BD). */
export const CATEGORY_NAME_MAX_LENGTH = 50;

export const CATEGORY_MESSAGES = {
  nameRequired: "Introduce un nombre para la categoría.",
  nameTooLong: `El nombre no puede superar los ${CATEGORY_NAME_MAX_LENGTH} caracteres.`,
  nameDuplicate: "Ya tienes una categoría con ese nombre.",
  colorRequired: "Elige un color.",
  colorInvalid: "Introduce un color hexadecimal válido de 6 dígitos (por ejemplo, #3b82f6).",
  colorReserved: "Ese gris está reservado para «Sin categoría». Elige otro color.",
  idInvalid: "La categoría indicada no es válida.",
} as const;

/** Convierte cualquier valor de formulario en texto (los ausentes o no textuales, en ""). */
function asText(value: unknown): string {
  return typeof value === "string" ? value : "";
}

/**
 * Normaliza un nombre de categoría: forma Unicode NFC (dos escrituras de "Música"
 * cuentan como el mismo nombre) y sin espacios en los extremos.
 */
export function normalizeCategoryName(value: string): string {
  return value.normalize("NFC").trim();
}

/** Longitud en caracteres (puntos de código), igual que `char_length` de PostgreSQL. */
export function characterLength(value: string): number {
  return Array.from(value).length;
}

export const categoryNameSchema = z
  .preprocess(asText, z.string())
  .transform(normalizeCategoryName)
  .pipe(
    z
      .string()
      .min(1, CATEGORY_MESSAGES.nameRequired)
      .refine((name) => characterLength(name) <= CATEGORY_NAME_MAX_LENGTH, CATEGORY_MESSAGES.nameTooLong),
  );

export const categoryColorSchema = z.preprocess(asText, z.string()).transform((value, ctx) => {
  if (value.trim() === "") {
    ctx.addIssue({ code: "custom", message: CATEGORY_MESSAGES.colorRequired });
    return z.NEVER;
  }
  const color = normalizeHexColor(value);
  if (color === null) {
    ctx.addIssue({ code: "custom", message: CATEGORY_MESSAGES.colorInvalid });
    return z.NEVER;
  }
  if (color === UNCATEGORIZED_COLOR) {
    ctx.addIssue({ code: "custom", message: CATEGORY_MESSAGES.colorReserved });
    return z.NEVER;
  }
  return color;
});

export const categoryIdSchema = z.preprocess(asText, z.string()).pipe(z.uuid(CATEGORY_MESSAGES.idInvalid));

export const createCategorySchema = z.object({
  name: categoryNameSchema,
  color: categoryColorSchema,
});

export const updateCategorySchema = z.object({
  id: categoryIdSchema,
  name: categoryNameSchema,
  color: categoryColorSchema,
});

export const deleteCategorySchema = z.object({
  id: categoryIdSchema,
});

/** Campos que se leen de cada petición: cualquier otro (p. ej. `user_id`) se ignora. */
export const CATEGORY_FORM_FIELDS = ["name", "color"] as const;
export const UPDATE_CATEGORY_FIELDS = ["id", "name", "color"] as const;
export const DELETE_CATEGORY_FIELDS = ["id"] as const;

export type CategoryFormField = (typeof CATEGORY_FORM_FIELDS)[number];
export type UpdateCategoryField = (typeof UPDATE_CATEGORY_FIELDS)[number];
export type DeleteCategoryField = (typeof DELETE_CATEGORY_FIELDS)[number];

export type CreateCategoryInput = z.infer<typeof createCategorySchema>;
export type UpdateCategoryInput = z.infer<typeof updateCategorySchema>;
export type DeleteCategoryInput = z.infer<typeof deleteCategorySchema>;
