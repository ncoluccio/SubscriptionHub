/**
 * Lecturas de suscripciones (capa de acceso a datos, solo servidor: Server Components).
 *
 * Cliente de servidor con la sesión del usuario (clave publicable): RLS limita las filas a
 * las del usuario y, además, se filtra por su `user_id` verificado en el servidor. La
 * categoría y el número de pagos llegan en la MISMA consulta (relaciones embebidas de
 * PostgREST `category:categories(...)` y `payments(count)`), sin N+1.
 */
import { fetchAllRows } from "@/lib/supabase/fetch-all";
import { createClient } from "@/lib/supabase/server";
import { toCents } from "@/lib/domain/money";

import { getSubscriptionErrorMessage } from "./errors";
import { sortByName } from "./filters";
import { subscriptionIdSchema } from "./schemas";
import type { CategoryOption, SubscriptionItem } from "./types";

export type QueryResult<TData> = { ok: true; data: TData } | { ok: false; error: string };

const SUBSCRIPTION_SELECT =
  "id, name, description, website_url, amount, billing_cycle, status, start_date, billing_anchor_day, next_billing_date, cancelled_at, created_at, updated_at, category:categories(id, name, color), payments(count)";

type SubscriptionRow = {
  id: string;
  name: string;
  description: string | null;
  website_url: string | null;
  amount: number;
  billing_cycle: SubscriptionItem["billingCycle"];
  status: SubscriptionItem["status"];
  start_date: string;
  billing_anchor_day: number;
  next_billing_date: string;
  cancelled_at: string | null;
  created_at: string;
  updated_at: string;
  category: CategoryOption | null;
  payments: { count: number }[];
};

function toSubscriptionItem(row: SubscriptionRow): SubscriptionItem {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    websiteUrl: row.website_url,
    amountCents: toCents(row.amount),
    billingCycle: row.billing_cycle,
    status: row.status,
    startDate: row.start_date,
    billingAnchorDay: row.billing_anchor_day,
    nextBillingDate: row.next_billing_date,
    cancelledAt: row.cancelled_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    category: row.category,
    paymentCount: row.payments[0]?.count ?? 0,
  };
}

export interface SubscriptionsPageData {
  subscriptions: SubscriptionItem[];
  categories: CategoryOption[];
}

/**
 * Suscripciones del usuario (una consulta, con categoría y número de pagos) y sus
 * categorías (para el selector y el filtro), en paralelo.
 */
export async function listSubscriptionsPageData(userId: string): Promise<QueryResult<SubscriptionsPageData>> {
  const supabase = await createClient();
  // Listados completos (H1 etapa 6): paginados por encima de `max_rows` con orden total.
  const [subscriptions, categories] = await Promise.all([
    fetchAllRows((from, to) =>
      supabase
        .from("subscriptions")
        .select(SUBSCRIPTION_SELECT, { count: "exact" })
        .eq("user_id", userId)
        .order("id")
        .range(from, to),
    ),
    fetchAllRows((from, to) =>
      supabase
        .from("categories")
        .select("id, name, color", { count: "exact" })
        .eq("user_id", userId)
        .order("id")
        .range(from, to),
    ),
  ]);
  if (subscriptions.error) {
    return { ok: false, error: getSubscriptionErrorMessage(subscriptions.error, "list").message };
  }
  if (categories.error) return { ok: false, error: getSubscriptionErrorMessage(categories.error, "list").message };
  return {
    ok: true,
    data: {
      subscriptions: subscriptions.data.map(toSubscriptionItem),
      categories: sortByName(categories.data),
    },
  };
}

export interface SubscriptionDetailData {
  subscription: SubscriptionItem;
  categories: CategoryOption[];
}

/**
 * Una suscripción propia con sus categorías (para editarla). `data: null` si no existe o
 * es de otro usuario (RLS la oculta): la página muestra «Suscripción no encontrada» en
 * ambos casos, sin revelar la existencia de datos ajenos (con streaming, HTTP 200 +
 * `noindex`; ARCHITECTURE §11.8).
 */
export async function getSubscriptionDetail(
  userId: string,
  id: string,
): Promise<QueryResult<SubscriptionDetailData | null>> {
  if (!subscriptionIdSchema.safeParse(id).success) return { ok: true, data: null };
  const supabase = await createClient();
  const [subscription, categories] = await Promise.all([
    supabase.from("subscriptions").select(SUBSCRIPTION_SELECT).eq("id", id).eq("user_id", userId).maybeSingle(),
    fetchAllRows((from, to) =>
      supabase
        .from("categories")
        .select("id, name, color", { count: "exact" })
        .eq("user_id", userId)
        .order("id")
        .range(from, to),
    ),
  ]);
  if (subscription.error) {
    return { ok: false, error: getSubscriptionErrorMessage(subscription.error, "read").message };
  }
  if (categories.error) return { ok: false, error: getSubscriptionErrorMessage(categories.error, "read").message };
  if (!subscription.data) return { ok: true, data: null };
  return {
    ok: true,
    data: { subscription: toSubscriptionItem(subscription.data), categories: sortByName(categories.data) },
  };
}
