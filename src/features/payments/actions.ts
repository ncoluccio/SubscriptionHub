"use server";

/**
 * Registro de pagos (Server Action), con el patrón de categorías y suscripciones
 * (ARCHITECTURE §10.4, §12.5):
 *
 * 1. Validar con el esquema Zod (solo se leen los campos conocidos: `user_id`,
 *    `next_billing_date`… enviados por el cliente se ignoran). Fecha de pago no futura en
 *    Europe/Madrid.
 * 2. Verificar la identidad con `getUser()` (nunca `getSession()`).
 * 3. Llamar a la función `register_subscription_payment` con el cliente de la sesión,
 *    enviando el periodo que el usuario confirmó (nunca se recalcula aquí ni se envía una
 *    próxima renovación calculada en el navegador): la BD comprueba que es la renovación
 *    pendiente, inserta el pago y avanza la renovación en una sola transacción.
 * 4. Traducir los errores a mensajes fijos en español (`errors.ts`).
 * 5. Revalidar las rutas afectadas (historial, listado y detalle de la suscripción).
 */
import { revalidatePath } from "next/cache";

import { formatDate, todayInMadrid } from "@/lib/domain/dates";
import { fromCents } from "@/lib/domain/money";
import { createClient } from "@/lib/supabase/server";
import { validateInput, type FieldErrors } from "@/lib/validation";
import { SUBSCRIPTION_SELECT, toSubscriptionItem } from "@/features/subscriptions/queries";
import type { SubscriptionItem } from "@/features/subscriptions/types";

import { PAYMENT_ERROR_MESSAGES, getPaymentErrorMessage } from "./errors";
import { PAYMENTS_PATH, paymentPath } from "./filters";
import { REGISTER_PAYMENT_FIELDS, registerPaymentSchema, type RegisterPaymentField } from "./schemas";

const SUBSCRIPTIONS_PATH = "/subscriptions";
const DASHBOARD_PATH = "/dashboard";

export interface RegisterPaymentData {
  paymentId: string;
  subscriptionId: string;
  /** Nueva próxima renovación decidida por la BD. */
  nextBillingDate: string;
  message: string;
  /**
   * Suscripción tras el pago (renovación avanzada y nuevo `updated_at`), leída de nuevo con la
   * sesión; `undefined` si esa lectura falla (el pago ya está registrado). La interfaz la usa
   * si se abre otro diálogo antes de que llegue la página revalidada (H1 etapa 10).
   */
  subscription?: SubscriptionItem;
}

export type RegisterPaymentResult =
  | { ok: true; data: RegisterPaymentData }
  | {
      ok: false;
      error: string;
      fieldErrors?: FieldErrors<RegisterPaymentField>;
      /** `conflict`/`stale`: la interfaz refresca los datos (renovación ya registrada o cambiada). */
      reason?: "conflict" | "stale";
    };

/** Registra el pago de la renovación pendiente de una suscripción propia y activa (RF-04.1). */
export async function registerPayment(input: unknown): Promise<RegisterPaymentResult> {
  const validation = validateInput(registerPaymentSchema({ today: todayInMadrid() }), REGISTER_PAYMENT_FIELDS, input);
  if (!validation.success) {
    return { ok: false, error: PAYMENT_ERROR_MESSAGES.invalidForm, fieldErrors: validation.fieldErrors };
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) return { ok: false, error: PAYMENT_ERROR_MESSAGES.sessionExpired };

  const values = validation.data;
  const { data, error } = await supabase
    .rpc("register_subscription_payment", {
      p_subscription_id: values.subscriptionId,
      p_billing_period: values.billingPeriod,
      p_amount: fromCents(values.amount),
      p_payment_date: values.paymentDate,
      p_notes: values.notes ?? undefined,
    })
    .single();
  if (error) {
    const translated = getPaymentErrorMessage(error, "register");
    if (translated.reason) {
      // La renovación ya no es la que vio el usuario: se actualizan las vistas.
      revalidatePath(PAYMENTS_PATH);
      revalidatePath(SUBSCRIPTIONS_PATH);
      revalidatePath(`${SUBSCRIPTIONS_PATH}/${values.subscriptionId}`);
    }
    return {
      ok: false,
      error: translated.message,
      fieldErrors: translated.field ? { [translated.field]: translated.message } : undefined,
      reason: translated.reason,
    };
  }

  revalidatePath(PAYMENTS_PATH);
  revalidatePath(paymentPath(data.payment_id));
  revalidatePath(SUBSCRIPTIONS_PATH);
  revalidatePath(`${SUBSCRIPTIONS_PATH}/${data.subscription_id}`);
  revalidatePath(DASHBOARD_PATH);
  const latest = await supabase
    .from("subscriptions")
    .select(SUBSCRIPTION_SELECT)
    .eq("id", data.subscription_id)
    .eq("user_id", user.id)
    .maybeSingle();
  return {
    ok: true,
    data: {
      paymentId: data.payment_id,
      subscriptionId: data.subscription_id,
      nextBillingDate: data.next_billing_date,
      message: `Pago de «${data.subscription_name}» registrado. Próxima renovación: ${formatDate(data.next_billing_date)}.`,
      subscription: latest.data ? toSubscriptionItem(latest.data) : undefined,
    },
  };
}
