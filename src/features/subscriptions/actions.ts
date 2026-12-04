"use server";

/**
 * Mutaciones de suscripciones (Server Actions), con el patrón de categorías
 * (ARCHITECTURE §10.4 y §11.6):
 *
 * 1. Validar con el esquema Zod (solo se leen los campos conocidos: `user_id`, `currency`,
 *    `billing_anchor_day`, `created_at`… enviados por el cliente se ignoran).
 * 2. Verificar la identidad con `getUser()` (nunca `getSession()`).
 * 3. Operar con el cliente de la sesión, filtrando por `id` y por el `user_id` de la
 *    sesión y comprobando la fila afectada: una id ajena responde igual que una
 *    inexistente. `user_id` nunca se envía (default `auth.uid()`); `billing_anchor_day`
 *    lo calcula el dominio desde la fecha de inicio; `cancelled_at`, el servidor (RN-09).
 * 4. Traducir los errores de la BD a mensajes fijos en español (`errors.ts`).
 * 5. Revalidar las rutas afectadas para que la interfaz se actualice sin recargar.
 */
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { getAnchorDay, isOnBillingCalendar } from "@/lib/domain/billing";
import { compareIsoDates } from "@/lib/domain/dates";
import { fromCents } from "@/lib/domain/money";
import { createClient } from "@/lib/supabase/server";
import { validateInput, type FieldErrors } from "@/lib/validation";

import { SUBSCRIPTION_ERROR_MESSAGES, getSubscriptionErrorMessage, type SubscriptionOperation } from "./errors";
import { SUBSCRIPTIONS_PATH, subscriptionPath } from "./filters";
import {
  CHANGE_STATUS_FIELDS,
  DELETE_SUBSCRIPTION_FIELDS,
  SUBSCRIPTION_FORM_FIELDS,
  SUBSCRIPTION_MESSAGES,
  UPDATE_SUBSCRIPTION_FIELDS,
  changeStatusSchema,
  createSubscriptionSchema,
  deleteSubscriptionSchema,
  offCalendarMessage,
  updateSubscriptionSchema,
  type ChangeStatusField,
  type CreateSubscriptionInput,
  type DeleteSubscriptionField,
  type SubscriptionFormField,
  type UpdateSubscriptionField,
} from "./schemas";
import { canChangeStatus, resolveCancelledAt, statusChangeMessage } from "./status";

export type SubscriptionActionResult<TField extends string> =
  | { ok: true; data: SubscriptionMutationData }
  | { ok: false; error: string; fieldErrors?: FieldErrors<TField>; reason?: "has-payments" };

export interface SubscriptionMutationData {
  subscription: { id: string; name: string };
  message: string;
}

const CATEGORIES_PATH = "/categories";
/** El dashboard muestra los estimados, estados, renovaciones y categorías (etapa 7). */
const DASHBOARD_PATH = "/dashboard";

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

type AuthenticatedContext = NonNullable<Awaited<ReturnType<typeof getAuthenticatedContext>>>;

/** `true` si la categoría existe y es del usuario (RLS + filtro por `user_id`). */
async function isOwnCategory(context: AuthenticatedContext, categoryId: string): Promise<boolean> {
  const { data, error } = await context.supabase
    .from("categories")
    .select("id")
    .eq("id", categoryId)
    .eq("user_id", context.userId)
    .maybeSingle();
  return !error && data !== null;
}

/** Columnas que se escriben al crear o editar (nunca id, user_id, currency ni fechas de auditoría). */
function toWritableColumns(input: CreateSubscriptionInput) {
  return {
    category_id: input.categoryId,
    name: input.name,
    description: input.description,
    website_url: input.websiteUrl,
    amount: fromCents(input.amount),
    billing_cycle: input.billingCycle,
    status: input.status,
    start_date: input.startDate,
    billing_anchor_day: getAnchorDay(input.startDate),
    next_billing_date: input.nextBillingDate,
  };
}

function revalidateSubscriptions(id: string) {
  revalidatePath(SUBSCRIPTIONS_PATH);
  revalidatePath(subscriptionPath(id));
  // El número de suscripciones de cada categoría cambia al crear, eliminar o reasignar.
  revalidatePath(CATEGORIES_PATH);
  revalidatePath(DASHBOARD_PATH);
}

/** Error de la BD traducido (sin campo asociado). */
function failure<TField extends string>(
  error: { code?: string | null },
  operation: SubscriptionOperation,
): SubscriptionActionResult<TField> {
  const translated = getSubscriptionErrorMessage(error, operation);
  return { ok: false, error: translated.message, reason: translated.reason };
}

/** Error de la BD al guardar: la categoría no disponible se asocia a su campo. */
function saveFailure(
  error: { code?: string | null },
  operation: "create" | "update",
): { ok: false; error: string; fieldErrors?: FieldErrors<"categoryId"> } {
  const translated = getSubscriptionErrorMessage(error, operation);
  return {
    ok: false,
    error: translated.message,
    fieldErrors: translated.field ? { [translated.field]: translated.message } : undefined,
  };
}

/** Crea una suscripción del usuario de la sesión. */
export async function createSubscription(input: unknown): Promise<SubscriptionActionResult<SubscriptionFormField>> {
  const validation = validateInput(createSubscriptionSchema, SUBSCRIPTION_FORM_FIELDS, input);
  if (!validation.success) {
    return { ok: false, error: SUBSCRIPTION_ERROR_MESSAGES.invalidForm, fieldErrors: validation.fieldErrors };
  }

  const context = await getAuthenticatedContext();
  if (!context) return { ok: false, error: SUBSCRIPTION_ERROR_MESSAGES.sessionExpired };

  const values = validation.data;
  if (values.categoryId !== null && !(await isOwnCategory(context, values.categoryId))) {
    const message = SUBSCRIPTION_ERROR_MESSAGES.categoryUnavailable;
    return { ok: false, error: message, fieldErrors: { categoryId: message } };
  }

  const { data, error } = await context.supabase
    .from("subscriptions")
    .insert({
      ...toWritableColumns(values),
      cancelled_at: resolveCancelledAt(values.status, { status: "active", cancelledAt: null }, new Date()),
    })
    .select("id, name")
    .single();
  if (error) return saveFailure(error, "create");

  revalidateSubscriptions(data.id);
  return { ok: true, data: { subscription: data, message: `Suscripción «${data.name}» creada.` } };
}

/** Modifica cualquier campo de una suscripción propia (id, user_id, currency y created_at no cambian). */
export async function updateSubscription(input: unknown): Promise<SubscriptionActionResult<UpdateSubscriptionField>> {
  const validation = validateInput(updateSubscriptionSchema, UPDATE_SUBSCRIPTION_FIELDS, input);
  if (!validation.success) {
    return { ok: false, error: SUBSCRIPTION_ERROR_MESSAGES.invalidForm, fieldErrors: validation.fieldErrors };
  }

  const context = await getAuthenticatedContext();
  if (!context) return { ok: false, error: SUBSCRIPTION_ERROR_MESSAGES.sessionExpired };

  const { id, ...values } = validation.data;
  const current = await context.supabase
    .from("subscriptions")
    .select("status, cancelled_at")
    .eq("id", id)
    .eq("user_id", context.userId)
    .maybeSingle();
  if (current.error) return failure(current.error, "update");
  // Sin fila: no existe o es de otro usuario (RLS la oculta). Misma respuesta en ambos casos.
  if (!current.data) return { ok: false, error: SUBSCRIPTION_ERROR_MESSAGES.notFound };

  if (values.categoryId !== null && !(await isOwnCategory(context, values.categoryId))) {
    const message = SUBSCRIPTION_ERROR_MESSAGES.categoryUnavailable;
    return { ok: false, error: message, fieldErrors: { categoryId: message } };
  }

  const { data, error } = await context.supabase
    .from("subscriptions")
    .update({
      ...toWritableColumns(values),
      cancelled_at: resolveCancelledAt(
        values.status,
        { status: current.data.status, cancelledAt: current.data.cancelled_at },
        new Date(),
      ),
    })
    .eq("id", id)
    .eq("user_id", context.userId)
    .select("id, name")
    .maybeSingle();
  if (error) return saveFailure(error, "update");
  if (!data) return { ok: false, error: SUBSCRIPTION_ERROR_MESSAGES.notFound };

  revalidateSubscriptions(data.id);
  return { ok: true, data: { subscription: data, message: `Suscripción «${data.name}» actualizada.` } };
}

/**
 * Pausa, cancela o reactiva una suscripción propia (RF-03.4). Al cancelar se fija
 * `cancelled_at`; en otro estado se limpia (RN-09). Al reactivar, `nextBillingDate`
 * (opcional) sustituye a la renovación almacenada si está en su calendario; sin ella se
 * conserva. No se generan pagos.
 */
export async function changeSubscriptionStatus(input: unknown): Promise<SubscriptionActionResult<ChangeStatusField>> {
  const validation = validateInput(changeStatusSchema, CHANGE_STATUS_FIELDS, input);
  if (!validation.success) {
    const fieldErrors = validation.fieldErrors;
    const error = fieldErrors.id ? SUBSCRIPTION_ERROR_MESSAGES.notFound : SUBSCRIPTION_ERROR_MESSAGES.invalidForm;
    return { ok: false, error, fieldErrors };
  }

  const context = await getAuthenticatedContext();
  if (!context) return { ok: false, error: SUBSCRIPTION_ERROR_MESSAGES.sessionExpired };

  const { id, status, nextBillingDate } = validation.data;
  const current = await context.supabase
    .from("subscriptions")
    .select("status, cancelled_at, start_date, billing_cycle")
    .eq("id", id)
    .eq("user_id", context.userId)
    .maybeSingle();
  if (current.error) return failure(current.error, "status");
  if (!current.data) return { ok: false, error: SUBSCRIPTION_ERROR_MESSAGES.notFound };
  if (!canChangeStatus(current.data.status, status)) {
    return { ok: false, error: SUBSCRIPTION_ERROR_MESSAGES.sameStatus };
  }

  const patch: { status: typeof status; cancelled_at: string | null; next_billing_date?: string } = {
    status,
    cancelled_at: resolveCancelledAt(
      status,
      { status: current.data.status, cancelledAt: current.data.cancelled_at },
      new Date(),
    ),
  };
  if (nextBillingDate !== null && status === "active") {
    const { start_date: startDate, billing_cycle: cycle } = current.data;
    if (compareIsoDates(nextBillingDate, startDate) <= 0) {
      const message = SUBSCRIPTION_MESSAGES.nextBillingNotAfterStart;
      return { ok: false, error: message, fieldErrors: { nextBillingDate: message } };
    }
    if (!isOnBillingCalendar(startDate, cycle, nextBillingDate)) {
      const message = offCalendarMessage(startDate, cycle, nextBillingDate);
      return { ok: false, error: message, fieldErrors: { nextBillingDate: message } };
    }
    patch.next_billing_date = nextBillingDate;
  }

  const { data, error } = await context.supabase
    .from("subscriptions")
    .update(patch)
    .eq("id", id)
    .eq("user_id", context.userId)
    .select("id, name")
    .maybeSingle();
  if (error) return failure(error, "status");
  if (!data) return { ok: false, error: SUBSCRIPTION_ERROR_MESSAGES.notFound };

  revalidateSubscriptions(data.id);
  return { ok: true, data: { subscription: data, message: statusChangeMessage(data.name, status) } };
}

/**
 * Elimina una suscripción propia sin pagos (RF-03.5, D3). Si tiene pagos (comprobación
 * previa y, ante concurrencia, el `23503` de la FK NO ACTION), no se elimina y se ofrece
 * cancelarla. Desde el detalle (`returnToList`), vuelve al listado.
 */
export async function deleteSubscription(input: unknown): Promise<SubscriptionActionResult<DeleteSubscriptionField>> {
  const validation = validateInput(deleteSubscriptionSchema, DELETE_SUBSCRIPTION_FIELDS, input);
  if (!validation.success) {
    return { ok: false, error: SUBSCRIPTION_ERROR_MESSAGES.notFound, fieldErrors: validation.fieldErrors };
  }

  const context = await getAuthenticatedContext();
  if (!context) return { ok: false, error: SUBSCRIPTION_ERROR_MESSAGES.sessionExpired };

  const { id, returnToList } = validation.data;
  const current = await context.supabase
    .from("subscriptions")
    .select("id, payments(count)")
    .eq("id", id)
    .eq("user_id", context.userId)
    .maybeSingle();
  if (current.error) return failure(current.error, "delete");
  if (!current.data) return { ok: false, error: SUBSCRIPTION_ERROR_MESSAGES.notFound };
  if ((current.data.payments[0]?.count ?? 0) > 0) {
    return { ok: false, error: SUBSCRIPTION_ERROR_MESSAGES.hasPayments, reason: "has-payments" };
  }

  const { data, error } = await context.supabase
    .from("subscriptions")
    .delete()
    .eq("id", id)
    .eq("user_id", context.userId)
    .select("id, name")
    .maybeSingle();
  if (error) return failure(error, "delete");
  if (!data) return { ok: false, error: SUBSCRIPTION_ERROR_MESSAGES.notFound };

  revalidatePath(SUBSCRIPTIONS_PATH);
  revalidatePath(CATEGORIES_PATH);
  revalidatePath(DASHBOARD_PATH);
  // Desde el detalle: la página de la suscripción eliminada ya no existe.
  if (returnToList) redirect(SUBSCRIPTIONS_PATH);
  return { ok: true, data: { subscription: data, message: `Suscripción «${data.name}» eliminada.` } };
}
