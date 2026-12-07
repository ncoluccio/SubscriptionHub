"use server";

/**
 * Mutaciones de categorías (Server Actions). Patrón común para las funcionalidades:
 *
 * 1. Validar la entrada con el esquema Zod (solo se leen los campos conocidos: un
 *    `user_id`, `created_at` o `updated_at` enviado por el cliente se ignora).
 * 2. Verificar la identidad en el servidor con `getUser()` (nunca `getSession()`); sin
 *    sesión válida no se hace nada.
 * 3. Operar con el cliente de la sesión: el `user_id` lo pone la BD (`default
 *    auth.uid()`) y RLS impide tocar filas ajenas; además se filtra por el usuario.
 * 4. Traducir los errores de la BD a mensajes fijos en español (`errors.ts`).
 * 5. Revalidar `/categories` para que el listado se actualice sin recargar.
 *
 * Devuelven `{ ok: true, data } | { ok: false, error, fieldErrors? }` (ARCHITECTURE §5).
 */
import { revalidatePath } from "next/cache";

import { createClient } from "@/lib/supabase/server";
import { validateInput, type FieldErrors } from "@/lib/validation";

import { CATEGORY_ERROR_MESSAGES, getCategoryErrorMessage } from "./errors";
import { CATEGORIES_PATH } from "./filters";
import {
  CATEGORY_FORM_FIELDS,
  DELETE_CATEGORY_FIELDS,
  UPDATE_CATEGORY_FIELDS,
  createCategorySchema,
  deleteCategorySchema,
  updateCategorySchema,
  type CategoryFormField,
  type DeleteCategoryField,
  type UpdateCategoryField,
} from "./schemas";
import type { CategorySummary } from "./types";

/** El dashboard muestra el nombre y el color de las categorías (etapa 7). */
const DASHBOARD_PATH = "/dashboard";

export type CategoryActionResult<TData, TField extends string> =
  { ok: true; data: TData } | { ok: false; error: string; fieldErrors?: FieldErrors<TField> };

export interface CategoryMutationData {
  category: CategorySummary;
  message: string;
}

const CATEGORY_COLUMNS = "id, name, color";

/** Cliente de servidor y usuario verificado, o `null` si no hay sesión válida. */
async function getAuthenticatedContext() {
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();
  if (error || !user) return null;
  return { supabase, userId: user.id };
}

/** Crea una categoría del usuario de la sesión. */
export async function createCategory(
  input: unknown,
): Promise<CategoryActionResult<CategoryMutationData, CategoryFormField>> {
  const validation = validateInput(createCategorySchema, CATEGORY_FORM_FIELDS, input);
  if (!validation.success) {
    return { ok: false, error: CATEGORY_ERROR_MESSAGES.invalidForm, fieldErrors: validation.fieldErrors };
  }

  const context = await getAuthenticatedContext();
  if (!context) return { ok: false, error: CATEGORY_ERROR_MESSAGES.sessionExpired };

  const { name, color } = validation.data;
  const { data, error } = await context.supabase
    .from("categories")
    .insert({ name, color })
    .select(CATEGORY_COLUMNS)
    .single();
  if (error) {
    const translated = getCategoryErrorMessage(error, "create");
    return {
      ok: false,
      error: translated.message,
      fieldErrors: translated.field ? { [translated.field]: translated.message } : undefined,
    };
  }

  revalidatePath(CATEGORIES_PATH);
  revalidatePath(DASHBOARD_PATH);
  return { ok: true, data: { category: data, message: `Categoría «${data.name}» creada.` } };
}

/** Cambia el nombre y el color de una categoría propia (id, user_id y created_at no cambian). */
export async function updateCategory(
  input: unknown,
): Promise<CategoryActionResult<CategoryMutationData, UpdateCategoryField>> {
  const validation = validateInput(updateCategorySchema, UPDATE_CATEGORY_FIELDS, input);
  if (!validation.success) {
    return { ok: false, error: CATEGORY_ERROR_MESSAGES.invalidForm, fieldErrors: validation.fieldErrors };
  }

  const context = await getAuthenticatedContext();
  if (!context) return { ok: false, error: CATEGORY_ERROR_MESSAGES.sessionExpired };

  const { id, name, color } = validation.data;
  const { data, error } = await context.supabase
    .from("categories")
    .update({ name, color })
    .eq("id", id)
    .eq("user_id", context.userId)
    .select(CATEGORY_COLUMNS)
    .maybeSingle();
  if (error) {
    const translated = getCategoryErrorMessage(error, "update");
    return {
      ok: false,
      error: translated.message,
      fieldErrors: translated.field ? { [translated.field]: translated.message } : undefined,
    };
  }
  // Sin filas: no existe o es de otro usuario (RLS la oculta). Misma respuesta en ambos casos.
  if (!data) return { ok: false, error: CATEGORY_ERROR_MESSAGES.notFound };

  revalidatePath(CATEGORIES_PATH);
  revalidatePath(DASHBOARD_PATH);
  return { ok: true, data: { category: data, message: `Categoría «${data.name}» actualizada.` } };
}

/**
 * Elimina una categoría propia sin suscripciones. Si tiene alguna (también si se
 * asocia una entre la comprobación de la interfaz y el borrado), la BD lo rechaza con
 * `23503` (FK NO ACTION, D2) y se responde con el mensaje de categoría en uso.
 */
export async function deleteCategory(
  input: unknown,
): Promise<CategoryActionResult<CategoryMutationData, DeleteCategoryField>> {
  const validation = validateInput(deleteCategorySchema, DELETE_CATEGORY_FIELDS, input);
  if (!validation.success) {
    return { ok: false, error: CATEGORY_ERROR_MESSAGES.notFound, fieldErrors: validation.fieldErrors };
  }

  const context = await getAuthenticatedContext();
  if (!context) return { ok: false, error: CATEGORY_ERROR_MESSAGES.sessionExpired };

  const { data, error } = await context.supabase
    .from("categories")
    .delete()
    .eq("id", validation.data.id)
    .eq("user_id", context.userId)
    .select(CATEGORY_COLUMNS)
    .maybeSingle();
  if (error) return { ok: false, error: getCategoryErrorMessage(error, "delete").message };
  if (!data) return { ok: false, error: CATEGORY_ERROR_MESSAGES.notFound };

  revalidatePath(CATEGORIES_PATH);
  revalidatePath(DASHBOARD_PATH);
  return { ok: true, data: { category: data, message: `Categoría «${data.name}» eliminada.` } };
}
