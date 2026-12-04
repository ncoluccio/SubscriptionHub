/**
 * Lecturas de pagos (capa de acceso a datos, solo servidor: Server Components).
 *
 * Cliente de servidor con la sesión del usuario (clave publicable): RLS limita las filas a
 * las del usuario y, además, se filtra por su `user_id` verificado en el servidor. El
 * historial llega en UNA consulta con la suscripción y su categoría actual embebidas
 * (`subscription:subscriptions(..., category:categories(...))`, FK compuestas), sin N+1.
 *
 * Los listados se leen COMPLETOS (H1 etapa 6): PostgREST corta cada respuesta en
 * `max_rows` (1000), así que se paginan con `fetchAllRows` por clave (keyset, issue #24) en
 * el orden del historial (`payment_date desc, created_at desc, id desc`, total y determinista).
 */
import type { SupabaseClient } from "@supabase/supabase-js";

import { toCents } from "@/lib/domain/money";
import { fetchAllRows, keysetFilter, type FetchPage } from "@/lib/supabase/fetch-all";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database";

import { getPaymentErrorMessage } from "./errors";
import { sortOptionsByName, sortPayments } from "./filters";
import { paymentIdSchema } from "./schemas";
import type { PayableSubscription, PaymentFilterOption, PaymentItem } from "./types";

export type QueryResult<TData> = { ok: true; data: TData } | { ok: false; error: string };

const PAYMENT_SELECT =
  "id, amount, payment_date, billing_period, notes, created_at, subscription:subscriptions(id, name, status, category:categories(id, name, color))";

const PAYABLE_SUBSCRIPTION_SELECT =
  "id, name, amount, billing_cycle, status, start_date, billing_anchor_day, next_billing_date";

type PaymentRow = {
  id: string;
  amount: number;
  payment_date: string;
  billing_period: string;
  notes: string | null;
  created_at: string;
  subscription: {
    id: string;
    name: string;
    status: PaymentItem["subscription"]["status"];
    category: { id: string; name: string; color: string } | null;
  };
};

type PayableSubscriptionRow = {
  id: string;
  name: string;
  amount: number;
  billing_cycle: PayableSubscription["billingCycle"];
  status: PayableSubscription["status"];
  start_date: string;
  billing_anchor_day: number;
  next_billing_date: string;
};

/**
 * Página del historial de pagos del usuario (de una suscripción si se indica) para
 * `fetchAllRows`: orden total en la BD (más recientes primero: `payment_date desc,
 * created_at desc, id desc`) y, tras la primera página, solo los pagos POSTERIORES en ese
 * orden a la última fila leída (keyset con empates de fecha y `created_at`, issue #24).
 * Exportada para los tests de integración de la paginación.
 */
export function paymentsPage(
  supabase: SupabaseClient<Database>,
  userId: string,
  subscriptionId?: string,
): FetchPage<PaymentRow> {
  return (after, pageSize) => {
    let query = supabase.from("payments").select(PAYMENT_SELECT, { count: "exact" }).eq("user_id", userId);
    if (subscriptionId !== undefined) query = query.eq("subscription_id", subscriptionId);
    if (after) {
      query = query.or(
        keysetFilter([
          { column: "payment_date", ascending: false, value: after.payment_date },
          { column: "created_at", ascending: false, value: after.created_at },
          { column: "id", ascending: false, value: after.id },
        ]),
      );
    }
    return query
      .order("payment_date", { ascending: false })
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(pageSize);
  };
}

/**
 * Suscripciones (selector y filtro) y categorías (filtro) por páginas: orden total por `id`
 * y, tras la primera página, solo las filas con `id` mayor que la última leída (keyset).
 */
function payableSubscriptionsPage(
  supabase: SupabaseClient<Database>,
  userId: string,
): FetchPage<PayableSubscriptionRow> {
  return (after, pageSize) => {
    const query = supabase
      .from("subscriptions")
      .select(PAYABLE_SUBSCRIPTION_SELECT, { count: "exact" })
      .eq("user_id", userId);
    return (after ? query.gt("id", after.id) : query).order("id").limit(pageSize);
  };
}

function categoryOptionsPage(supabase: SupabaseClient<Database>, userId: string): FetchPage<PaymentFilterOption> {
  return (after, pageSize) => {
    const query = supabase.from("categories").select("id, name", { count: "exact" }).eq("user_id", userId);
    return (after ? query.gt("id", after.id) : query).order("id").limit(pageSize);
  };
}

function toPaymentItem(row: PaymentRow): PaymentItem {
  return {
    id: row.id,
    amountCents: toCents(row.amount),
    paymentDate: row.payment_date,
    billingPeriod: row.billing_period,
    notes: row.notes,
    createdAt: row.created_at,
    subscription: {
      id: row.subscription.id,
      name: row.subscription.name,
      status: row.subscription.status,
      category: row.subscription.category,
    },
  };
}

/** Suscripción a la que se puede registrar un pago, con el importe en céntimos. */
export function toPayableSubscription(row: PayableSubscriptionRow): PayableSubscription {
  return {
    id: row.id,
    name: row.name,
    amountCents: toCents(row.amount),
    billingCycle: row.billing_cycle,
    status: row.status,
    startDate: row.start_date,
    billingAnchorDay: row.billing_anchor_day,
    nextBillingDate: row.next_billing_date,
  };
}

export interface PaymentsPageData {
  /** Todos los pagos del usuario, por fecha de pago descendente. */
  payments: PaymentItem[];
  /** Suscripciones activas (selector del formulario «Registrar pago»). */
  activeSubscriptions: PayableSubscription[];
  /** Todas las suscripciones (filtro por suscripción). */
  subscriptions: PaymentFilterOption[];
  /** Categorías del usuario (filtro por categoría). */
  categories: PaymentFilterOption[];
}

/**
 * Historial completo del usuario (una consulta con la suscripción y su categoría), sus
 * suscripciones (selector y filtro) y sus categorías (filtro), en paralelo.
 */
export async function listPaymentsPageData(userId: string): Promise<QueryResult<PaymentsPageData>> {
  const supabase = await createClient();
  const [payments, subscriptions, categories] = await Promise.all([
    fetchAllRows(paymentsPage(supabase, userId)),
    fetchAllRows(payableSubscriptionsPage(supabase, userId)),
    fetchAllRows(categoryOptionsPage(supabase, userId)),
  ]);
  if (payments.error) return { ok: false, error: getPaymentErrorMessage(payments.error, "list").message };
  if (subscriptions.error) return { ok: false, error: getPaymentErrorMessage(subscriptions.error, "list").message };
  if (categories.error) return { ok: false, error: getPaymentErrorMessage(categories.error, "list").message };
  const allSubscriptions = sortOptionsByName(subscriptions.data.map(toPayableSubscription));
  return {
    ok: true,
    data: {
      payments: sortPayments(payments.data.map(toPaymentItem), "date-desc"),
      activeSubscriptions: allSubscriptions.filter((subscription) => subscription.status === "active"),
      subscriptions: allSubscriptions.map(({ id, name }) => ({ id, name })),
      categories: sortOptionsByName(categories.data),
    },
  };
}

/**
 * Pagos de una suscripción propia (historial del detalle), por fecha de pago descendente.
 * Misma consulta y transformación que el historial general, filtrada por suscripción.
 */
export async function listSubscriptionPayments(
  userId: string,
  subscriptionId: string,
): Promise<QueryResult<PaymentItem[]>> {
  // Id mal formada: la página mostrará «no encontrada»; no se consulta la BD.
  if (!paymentIdSchema.safeParse(subscriptionId).success) return { ok: true, data: [] };
  const supabase = await createClient();
  const { data, error } = await fetchAllRows(paymentsPage(supabase, userId, subscriptionId));
  if (error) return { ok: false, error: getPaymentErrorMessage(error, "list").message };
  return { ok: true, data: sortPayments(data.map(toPaymentItem), "date-desc") };
}

/**
 * Un pago propio. `data: null` si no existe, la id no es válida o es de otro usuario (RLS
 * lo oculta): la página muestra «Pago no encontrado» en todos los casos.
 */
export async function getPaymentDetail(userId: string, id: string): Promise<QueryResult<PaymentItem | null>> {
  if (!paymentIdSchema.safeParse(id).success) return { ok: true, data: null };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("payments")
    .select(PAYMENT_SELECT)
    .eq("id", id)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) return { ok: false, error: getPaymentErrorMessage(error, "read").message };
  return { ok: true, data: data ? toPaymentItem(data) : null };
}
