/**
 * Lecturas del dashboard (capa de acceso a datos, solo servidor: Server Components).
 *
 * Cliente de servidor con la sesión del usuario (clave publicable): RLS limita las filas a
 * las del usuario y, además, se filtra por su `user_id` verificado en el servidor. Cuatro
 * consultas en paralelo, cada una con solo las columnas necesarias y sin N+1:
 *
 * 1. Suscripciones (todas, con la categoría embebida): estimados, estados y renovaciones.
 * 2. Pagos del rango (`payment_date` desde el día 1 del mes de hace 11 meses): pagado este
 *    mes y este año y evolución de 12 meses. Nunca todo el historial.
 * 3. Últimos 5 pagos de todo el historial (pueden ser anteriores al rango), con la
 *    suscripción y su categoría actual embebidas.
 * 4. Categorías (todas): selector del diálogo «Nueva suscripción» (las embebidas en 1 solo
 *    incluyen las que están en uso).
 *
 * Los listados 1, 2 y 4 se leen COMPLETOS con `fetchAllRows` por clave (PostgREST corta cada
 * respuesta en `max_rows`, H1 etapa 6; issue #24). Sin RPC, vistas ni tablas nuevas: el
 * volumen es personal y las sumas se hacen en el dominio (`src/lib/domain/dashboard.ts`).
 */
import type { SupabaseClient } from "@supabase/supabase-js";

import { sortByName } from "@/features/subscriptions/filters";
import type { CategoryOption } from "@/features/subscriptions/types";
import type { PaymentItem } from "@/features/payments/types";
import { paymentsRangeStart, type DashboardPayment } from "@/lib/domain/dashboard";
import type { IsoDate } from "@/lib/domain/dates";
import { toCents } from "@/lib/domain/money";
import { fetchAllRows, keysetFilter, type FetchPage } from "@/lib/supabase/fetch-all";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database";

import { DASHBOARD_ERROR_MESSAGE } from "./labels";
import type { DashboardData, DashboardSubscriptionItem } from "./types";

export type QueryResult<TData> = { ok: true; data: TData } | { ok: false; error: string };

type DashboardClient = SupabaseClient<Database>;

const SUBSCRIPTION_SELECT =
  "id, name, amount, billing_cycle, status, start_date, billing_anchor_day, next_billing_date, category:categories(id, name, color)";

const RANGE_PAYMENT_SELECT = "id, amount, payment_date, created_at";

const LATEST_PAYMENT_SELECT =
  "id, amount, payment_date, billing_period, notes, created_at, subscription:subscriptions(id, name, status, category:categories(id, name, color))";

type SubscriptionRow = {
  id: string;
  name: string;
  amount: number;
  billing_cycle: DashboardSubscriptionItem["billingCycle"];
  status: DashboardSubscriptionItem["status"];
  start_date: string;
  billing_anchor_day: number;
  next_billing_date: string;
  category: { id: string; name: string; color: string } | null;
};

type RangePaymentRow = { id: string; amount: number; payment_date: string; created_at: string };

/** Suscripciones del usuario por páginas: orden total por `id` y continuación por clave. */
export function dashboardSubscriptionsPage(client: DashboardClient, userId: string): FetchPage<SubscriptionRow> {
  return (after, pageSize) => {
    const query = client.from("subscriptions").select(SUBSCRIPTION_SELECT, { count: "exact" }).eq("user_id", userId);
    return (after ? query.gt("id", after.id) : query).order("id").limit(pageSize);
  };
}

/**
 * Pagos del usuario con fecha de pago entre `from` y `to` (incluidos) por páginas: orden total
 * `payment_date desc, created_at desc, id desc` y continuación por clave (issue #24).
 */
export function dashboardPaymentsPage(
  client: DashboardClient,
  userId: string,
  from: IsoDate,
  to: IsoDate,
): FetchPage<RangePaymentRow> {
  return (after, pageSize) => {
    let query = client
      .from("payments")
      .select(RANGE_PAYMENT_SELECT, { count: "exact" })
      .eq("user_id", userId)
      .gte("payment_date", from)
      .lte("payment_date", to);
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

function categoriesPage(client: DashboardClient, userId: string): FetchPage<CategoryOption> {
  return (after, pageSize) => {
    const query = client.from("categories").select("id, name, color", { count: "exact" }).eq("user_id", userId);
    return (after ? query.gt("id", after.id) : query).order("id").limit(pageSize);
  };
}

function toSubscription(row: SubscriptionRow): DashboardSubscriptionItem {
  return {
    id: row.id,
    name: row.name,
    amountCents: toCents(row.amount),
    billingCycle: row.billing_cycle,
    status: row.status,
    startDate: row.start_date,
    billingAnchorDay: row.billing_anchor_day,
    nextBillingDate: row.next_billing_date,
    category: row.category,
  };
}

function toPayment(row: RangePaymentRow): DashboardPayment {
  return { id: row.id, amountCents: toCents(row.amount), paymentDate: row.payment_date, createdAt: row.created_at };
}

/**
 * Lee los datos del dashboard con el cliente indicado (el de la sesión en la app; el de un
 * usuario de prueba en los tests de integración). `today` = hoy en Europe/Madrid. Si una
 * consulta falla, devuelve el error (nunca ceros: un error no es un resultado vacío).
 */
export async function loadDashboardData(
  client: DashboardClient,
  userId: string,
  today: IsoDate,
): Promise<QueryResult<DashboardData>> {
  const [subscriptions, payments, latest, categories] = await Promise.all([
    fetchAllRows(dashboardSubscriptionsPage(client, userId)),
    fetchAllRows(dashboardPaymentsPage(client, userId, paymentsRangeStart(today), today)),
    client
      .from("payments")
      .select(LATEST_PAYMENT_SELECT)
      .eq("user_id", userId)
      .order("payment_date", { ascending: false })
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(5),
    fetchAllRows(categoriesPage(client, userId)),
  ]);
  if (subscriptions.error || payments.error || latest.error || categories.error) {
    return { ok: false, error: DASHBOARD_ERROR_MESSAGE };
  }
  return {
    ok: true,
    data: {
      subscriptions: subscriptions.data.map(toSubscription),
      payments: payments.data.map(toPayment),
      latestPayments: latest.data.map((row): PaymentItem => ({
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
      })),
      categories: sortByName(categories.data),
    },
  };
}

/** Datos del dashboard del usuario de la sesión (Server Component). */
export async function getDashboardData(userId: string, today: IsoDate): Promise<QueryResult<DashboardData>> {
  const client = await createClient();
  return loadDashboardData(client, userId, today);
}
