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
 *
 * Coherencia con los pagos (etapa 9, QA-001 a QA-003, ARCHITECTURE §12.12): la edición usa
 * control de concurrencia optimista (`updated_at` que vio el formulario) y no reescribe la
 * próxima renovación si no ha cambiado; una renovación ya abonada o un inicio posterior a los
 * pagos se rechazan aquí con un mensaje en el campo y, para cualquier cliente de la API, en
 * el trigger `subscriptions_guard_paid_periods`.
 */
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { getAnchorDay, isOnBillingCalendar } from "@/lib/domain/billing";
import { compareIsoDates } from "@/lib/domain/dates";
import { fromCents } from "@/lib/domain/money";
import { isNextBillingAlreadyPaid, isStartAfterPayments, type PaidPeriodBounds } from "@/lib/domain/payments";
import { createClient } from "@/lib/supabase/server";
import { validateInput, type FieldErrors } from "@/lib/validation";

import {
  SUBSCRIPTION_ERROR_MESSAGES,
  getSubscriptionErrorMessage,
  type SubscriptionErrorField,
  type SubscriptionOperation,
} from "./errors";
import { SUBSCRIPTIONS_PATH, subscriptionPath } from "./filters";
import { SUBSCRIPTION_SELECT, toSubscriptionItem } from "./queries";
import {
  CHANGE_STATUS_FIELDS,
  DELETE_SUBSCRIPTION_FIELDS,
  SUBSCRIPTION_FORM_FIELDS,
  SUBSCRIPTION_MESSAGES,
  SUBSCRIPTION_VERSION_FIELDS,
  UPDATE_SUBSCRIPTION_FIELDS,
  changeStatusSchema,
  createSubscriptionSchema,
  deleteSubscriptionSchema,
  offCalendarMessage,
  subscriptionVersionSchema,
  updateSubscriptionSchema,
  type ChangeStatusField,
  type CreateSubscriptionInput,
  type DeleteSubscriptionField,
  type SubscriptionFormField,
  type UpdateSubscriptionField,
} from "./schemas";
import { canChangeStatus, resolveCancelledAt, statusChangeMessage } from "./status";
import type { SubscriptionItem } from "./types";

export type SubscriptionActionResult<TField extends string> =
  | { ok: true; data: SubscriptionMutationData }
  | { ok: false; error: string; fieldErrors?: FieldErrors<TField>; reason?: SubscriptionFailureReason };

/**
 * Motivos que la interfaz trata aparte: `has-payments` (ofrecer cancelar en vez de eliminar)
 * y `conflict` (la suscripción cambió desde que se abrió el formulario: se refresca la vista).
 */
export type SubscriptionFailureReason = "has-payments" | "conflict";

export interface SubscriptionMutationData {
  subscription: { id: string; name: string };
  message: string;
  /**
   * Suscripción tal como quedó tras editarla o cambiar su estado (con su nuevo `updated_at`).
   * La interfaz la usa si vuelve a abrir un diálogo antes de que llegue la página revalidada
   * (H1 etapa 10: si no, «Editar» enviaba la versión anterior y daba un falso conflicto).
   */
  latest?: SubscriptionItem;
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

/**
 * Límites que imponen los pagos de la suscripción (fecha de pago más antigua y primera y
 * última renovación abonadas), con tres lecturas de una fila en paralelo. `null` si falla la
 * lectura.
 */
async function getPaidPeriodBounds(
  context: AuthenticatedContext,
  subscriptionId: string,
): Promise<PaidPeriodBounds | null> {
  const payments = () =>
    context.supabase
      .from("payments")
      .select("payment_date, billing_period")
      .eq("subscription_id", subscriptionId)
      .eq("user_id", context.userId);
  const [byPaymentDate, byFirstPeriod, byLastPeriod] = await Promise.all([
    payments().order("payment_date", { ascending: true }).limit(1).maybeSingle(),
    payments().order("billing_period", { ascending: true }).limit(1).maybeSingle(),
    payments().order("billing_period", { ascending: false }).limit(1).maybeSingle(),
  ]);
  if (byPaymentDate.error || byFirstPeriod.error || byLastPeriod.error) return null;
  return {
    firstPaymentDate: byPaymentDate.data?.payment_date ?? null,
    firstBillingPeriod: byFirstPeriod.data?.billing_period ?? null,
    lastBillingPeriod: byLastPeriod.data?.billing_period ?? null,
  };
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
  error: { code?: string | null; message?: string | null },
  operation: SubscriptionOperation,
): SubscriptionActionResult<TField> {
  const translated = getSubscriptionErrorMessage(error, operation);
  return { ok: false, error: translated.message, reason: translated.reason };
}

/** Error de la BD al guardar: la categoría no disponible y las fechas frente a los pagos se asocian a su campo. */
function saveFailure(
  error: { code?: string | null; message?: string | null },
  operation: "create" | "update",
): { ok: false; error: string; fieldErrors?: FieldErrors<SubscriptionErrorField> } {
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

/** Conflicto de concurrencia: la suscripción cambió desde que se abrió el formulario (QA-001). */
const CONFLICT = { ok: false, error: SUBSCRIPTION_ERROR_MESSAGES.conflict, reason: "conflict" } as const;

/**
 * Modifica cualquier campo de una suscripción propia (id, user_id, currency y created_at no
 * cambian). Control de concurrencia optimista (QA-001): el formulario envía el `updated_at`
 * que vio (`expectedUpdatedAt`) y el UPDATE solo afecta a la fila si sigue siendo esa versión;
 * si otra pestaña registró un pago o editó la suscripción, se devuelve `reason: "conflict"`
 * sin guardar nada. La próxima renovación solo se escribe si el usuario la cambió, y nunca a
 * un periodo ya abonado (QA-002); la fecha de inicio nunca queda después de los pagos (QA-003).
 */
export async function updateSubscription(input: unknown): Promise<SubscriptionActionResult<UpdateSubscriptionField>> {
  const validation = validateInput(updateSubscriptionSchema, UPDATE_SUBSCRIPTION_FIELDS, input);
  if (!validation.success) {
    return { ok: false, error: SUBSCRIPTION_ERROR_MESSAGES.invalidForm, fieldErrors: validation.fieldErrors };
  }
  const version = validateInput(subscriptionVersionSchema, SUBSCRIPTION_VERSION_FIELDS, input);
  if (!version.success) return CONFLICT;
  const { expectedUpdatedAt } = version.data;

  const context = await getAuthenticatedContext();
  if (!context) return { ok: false, error: SUBSCRIPTION_ERROR_MESSAGES.sessionExpired };

  const { id, ...values } = validation.data;
  const current = await context.supabase
    .from("subscriptions")
    .select("status, cancelled_at, start_date, next_billing_date, updated_at")
    .eq("id", id)
    .eq("user_id", context.userId)
    .maybeSingle();
  if (current.error) return failure(current.error, "update");
  // Sin fila: no existe o es de otro usuario (RLS la oculta). Misma respuesta en ambos casos.
  if (!current.data) return { ok: false, error: SUBSCRIPTION_ERROR_MESSAGES.notFound };
  // Comprobación rápida de la versión (la definitiva es el filtro del UPDATE, en la BD).
  if (Date.parse(current.data.updated_at) !== Date.parse(expectedUpdatedAt)) return CONFLICT;

  if (values.categoryId !== null && !(await isOwnCategory(context, values.categoryId))) {
    const message = SUBSCRIPTION_ERROR_MESSAGES.categoryUnavailable;
    return { ok: false, error: message, fieldErrors: { categoryId: message } };
  }

  const nextBillingChanged = values.nextBillingDate !== current.data.next_billing_date;
  const startChanged = values.startDate !== current.data.start_date;
  if (nextBillingChanged || startChanged) {
    const bounds = await getPaidPeriodBounds(context, id);
    if (!bounds) return { ok: false, error: SUBSCRIPTION_ERROR_MESSAGES.updateFailed };
    if (startChanged && isStartAfterPayments(values.startDate, bounds)) {
      const message = SUBSCRIPTION_ERROR_MESSAGES.startDateAfterPayments;
      return { ok: false, error: message, fieldErrors: { startDate: message } };
    }
    if (nextBillingChanged && isNextBillingAlreadyPaid(values.nextBillingDate, bounds)) {
      const message = SUBSCRIPTION_ERROR_MESSAGES.nextBillingAlreadyPaid;
      return { ok: false, error: message, fieldErrors: { nextBillingDate: message } };
    }
  }

  const { next_billing_date: nextBillingDate, ...columns } = toWritableColumns(values);
  const { data, error } = await context.supabase
    .from("subscriptions")
    .update({
      ...columns,
      // Solo si el usuario la cambió: nunca se reescribe la renovación con el valor que vio.
      ...(nextBillingChanged ? { next_billing_date: nextBillingDate } : {}),
      cancelled_at: resolveCancelledAt(
        values.status,
        { status: current.data.status, cancelledAt: current.data.cancelled_at },
        new Date(),
      ),
    })
    .eq("id", id)
    .eq("user_id", context.userId)
    .eq("updated_at", expectedUpdatedAt)
    .select(SUBSCRIPTION_SELECT)
    .maybeSingle();
  if (error) return saveFailure(error, "update");
  // La fila existía al leerla: si el UPDATE no la encuentra, cambió (o se eliminó) entretanto.
  if (!data) return CONFLICT;

  revalidateSubscriptions(data.id);
  return {
    ok: true,
    data: {
      subscription: { id: data.id, name: data.name },
      message: `Suscripción «${data.name}» actualizada.`,
      latest: toSubscriptionItem(data),
    },
  };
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
    .select("status, cancelled_at, start_date, billing_cycle, next_billing_date")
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
    if (nextBillingDate !== current.data.next_billing_date) {
      // Nunca se reactiva con una renovación ya abonada (QA-002; también lo impide el trigger).
      const bounds = await getPaidPeriodBounds(context, id);
      if (!bounds) return { ok: false, error: SUBSCRIPTION_ERROR_MESSAGES.statusFailed };
      if (isNextBillingAlreadyPaid(nextBillingDate, bounds)) {
        const message = SUBSCRIPTION_ERROR_MESSAGES.nextBillingAlreadyPaid;
        return { ok: false, error: message, fieldErrors: { nextBillingDate: message } };
      }
      patch.next_billing_date = nextBillingDate;
    }
  }

  const { data, error } = await context.supabase
    .from("subscriptions")
    .update(patch)
    .eq("id", id)
    .eq("user_id", context.userId)
    .select(SUBSCRIPTION_SELECT)
    .maybeSingle();
  if (error) return failure(error, "status");
  if (!data) return { ok: false, error: SUBSCRIPTION_ERROR_MESSAGES.notFound };

  revalidateSubscriptions(data.id);
  return {
    ok: true,
    data: {
      subscription: { id: data.id, name: data.name },
      message: statusChangeMessage(data.name, status),
      latest: toSubscriptionItem(data),
    },
  };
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
