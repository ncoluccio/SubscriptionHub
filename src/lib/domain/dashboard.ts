/**
 * Cálculos del dashboard (etapa 7, RF-05). Módulo puro: sin React, Next ni Supabase.
 *
 * Reutiliza las reglas de las etapas 5 y 6 sin duplicarlas:
 * - Gasto ESTIMADO (RN-01 a RN-04): `summarizeSubscriptions`/`annualCostCents` de
 *   `billing.ts`, con los precios actuales de las suscripciones `active`; se suman costes
 *   anuales en céntimos enteros y se divide entre 12 una sola vez, al final.
 * - Gasto REAL registrado: `summarizePayments`/`paymentsInRange` de `payments.ts`, con el
 *   importe histórico de cada pago, de suscripciones en cualquier estado.
 * - Renovaciones: la fecha ALMACENADA (`next_billing_date`), que nunca se avanza aquí
 *   (RN-05 etapa 5), clasificada con `getRenewalIndicator` (solo `active`, RN-07).
 *
 * Todas las funciones reciben `today` (Europe/Madrid, RN-08) y son deterministas.
 */
import {
  annualCostCents,
  getRenewalIndicator,
  monthlyFromAnnualCents,
  summarizeSubscriptions,
  type BillingCycle,
  type RenewalIndicator,
  type SubscriptionStatus,
  type SubscriptionsSummary,
  SUBSCRIPTION_STATUSES,
} from "./billing";
import { addDays, compareIsoDates, daysBetween, parseIsoDate, toIsoDate, type IsoDate } from "./dates";
import { paymentsInRange, summarizePayments } from "./payments";

/** Meses naturales que cubre la evolución de pagos (incluido el actual). */
export const EVOLUTION_MONTHS = 12;
/** Periodos que ofrece el selector de la evolución. */
export const EVOLUTION_PERIODS = [6, 12] as const;
export type EvolutionPeriod = (typeof EVOLUTION_PERIODS)[number];
/** Días (incluidos) de la ventana de próximas renovaciones (RF-05.4): de hoy a hoy + 30. */
export const UPCOMING_DAYS = 30;
/** Elementos que muestran los listados del dashboard (renovaciones y últimos pagos). */
export const DASHBOARD_LIST_LIMIT = 5;

/** Categoría embebida de una suscripción (`null` = «Sin categoría»). */
export interface DashboardCategory {
  id: string;
  name: string;
  color: string;
}

/** Datos de una suscripción que necesita el dashboard (importe actual en céntimos). */
export interface DashboardSubscription {
  id: string;
  name: string;
  amountCents: number;
  billingCycle: BillingCycle;
  status: SubscriptionStatus;
  /** Renovación pendiente almacenada (nunca se avanza al mostrarla). */
  nextBillingDate: IsoDate;
  category: DashboardCategory | null;
}

/** Datos de un pago que necesitan las sumas (importe histórico en céntimos). */
export interface DashboardPayment {
  id: string;
  amountCents: number;
  paymentDate: IsoDate;
  /** Marca de tiempo de registro (`timestamptz`), para desempatar el orden. */
  createdAt: string;
}

const nameCollator = new Intl.Collator("es", { sensitivity: "base", numeric: true });

function requireDate(value: IsoDate) {
  const parts = parseIsoDate(value);
  if (!parts) throw new RangeError(`Fecha no válida: ${value}`);
  return parts;
}

// -----------------------------------------------------------------------------
// Meses naturales
// -----------------------------------------------------------------------------

/** Mes natural (año y mes 1–12). */
export interface CalendarMonth {
  year: number;
  month: number;
}

/** Mes natural desplazado `delta` meses (negativo = anterior), con el cambio de año. */
export function shiftMonth({ year, month }: CalendarMonth, delta: number): CalendarMonth {
  const index = year * 12 + (month - 1) + delta;
  const targetYear = Math.floor(index / 12);
  return { year: targetYear, month: index - targetYear * 12 + 1 };
}

/** Clave `YYYY-MM` de un mes natural. */
export function monthKey({ year, month }: CalendarMonth): string {
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}`;
}

/** Primer día de un mes natural. */
export function firstDayOfMonth(month: CalendarMonth): IsoDate {
  return toIsoDate({ ...month, day: 1 });
}

/**
 * Primer día del rango de pagos que lee el dashboard: el día 1 del mes de hace `months - 1`
 * meses. Con 12 cubre 12 meses naturales (incluido el actual) y, por tanto, todo el año en
 * curso (enero está como mucho 11 meses antes). Ej.: hoy 2026-03-15 → 2025-04-01.
 */
export function paymentsRangeStart(today: IsoDate, months: number = EVOLUTION_MONTHS): IsoDate {
  if (!Number.isInteger(months) || months < 1) throw new RangeError("El número de meses debe ser un entero ≥ 1");
  const { year, month } = requireDate(today);
  return firstDayOfMonth(shiftMonth({ year, month }, -(months - 1)));
}

/** Primer y último día del mes natural de `date`. */
export function monthBounds(date: IsoDate): { from: IsoDate; to: IsoDate } {
  const { year, month } = requireDate(date);
  const next = shiftMonth({ year, month }, 1);
  return { from: firstDayOfMonth({ year, month }), to: addDays(firstDayOfMonth(next), -1) };
}

// -----------------------------------------------------------------------------
// Indicadores
// -----------------------------------------------------------------------------

export interface DashboardIndicators {
  /** Número por estado y gasto ESTIMADO de las activas (`summarizeSubscriptions`). */
  subscriptions: SubscriptionsSummary;
  /** Pagado (importe histórico) con fecha de pago en el mes natural de hoy. */
  paidThisMonthCents: number;
  /** Número de pagos con fecha de pago en el mes natural de hoy. */
  paymentsThisMonth: number;
  /** Pagado con fecha de pago en el año natural de hoy. */
  paidThisYearCents: number;
  /** Activas con la renovación almacenada anterior a hoy. */
  overdueCount: number;
  /** Activas con la renovación almacenada entre hoy y hoy + 30 (ambos incluidos). */
  upcomingCount: number;
  /** Suma del importe ACTUAL de esas renovaciones (una por suscripción). */
  upcomingCents: number;
}

/**
 * Indicadores del dashboard. `payments` debe incluir, como mínimo, todos los pagos del año
 * en curso (el dashboard lee los de los últimos 12 meses naturales): el mes y el año se
 * evalúan por la fecha de pago frente a `today`, sin depender del estado de la suscripción.
 */
export function summarizeDashboard(
  subscriptions: readonly DashboardSubscription[],
  payments: readonly DashboardPayment[],
  today: IsoDate,
): DashboardIndicators {
  const paid = summarizePayments(payments, today);
  const { from, to } = monthBounds(today);
  const upcoming = upcomingRenewals(subscriptions, today);
  return {
    subscriptions: summarizeSubscriptions(subscriptions),
    paidThisMonthCents: paid.monthCents,
    paymentsThisMonth: paymentsInRange(payments, from, to).length,
    paidThisYearCents: paid.yearCents,
    overdueCount: overdueRenewals(subscriptions, today).length,
    upcomingCount: upcoming.length,
    upcomingCents: upcoming.reduce((total, renewal) => total + renewal.subscription.amountCents, 0),
  };
}

// -----------------------------------------------------------------------------
// Gasto estimado por categoría (RF-05.5, RN-03)
// -----------------------------------------------------------------------------

export interface CategorySpending {
  /** Id de la categoría o `null` para «Sin categoría». */
  categoryId: string | null;
  /** Nombre de la categoría (o el texto de «Sin categoría»). */
  name: string;
  color: string;
  /** Suma de los costes anuales de sus activas (céntimos enteros, sin redondeo). */
  annualCents: number;
  /** Equivalente mensual de ESE total (/ 12 half-up, solo para mostrar). */
  monthlyCents: number;
  /** Proporción exacta sobre el total anual (`annual / totalAnnual`), entre 0 y 1. */
  share: number;
  /** Número de suscripciones activas de la categoría. */
  count: number;
}

export interface CategoryBreakdown {
  categories: CategorySpending[];
  /** Total anual de las activas: la referencia del gráfico (RN-03). */
  totalAnnualCents: number;
  /** Total mensual (/ 12 una sola vez sobre el total). */
  totalMonthlyCents: number;
}

/**
 * Gasto estimado de las activas agrupado por categoría: se suman los costes ANUALES en
 * céntimos por categoría y solo se divide entre 12 al presentar cada grupo (RN-03, RN-04).
 * La suma de los mensuales redondeados puede diferir del total en hasta 1 céntimo por
 * categoría, y la de los porcentajes redondeados del 100 %: el total es la referencia y no se
 * ajusta ninguna porción. Excluye las categorías sin coste activo. Orden estable: de mayor a
 * menor coste; a igual coste, por nombre (español) y después por id.
 */
export function categoryBreakdown(
  subscriptions: readonly DashboardSubscription[],
  uncategorized: { name: string; color: string },
): CategoryBreakdown {
  const groups = new Map<string, { category: DashboardCategory | null; annualCents: number; count: number }>();
  for (const subscription of subscriptions) {
    if (subscription.status !== "active") continue;
    const key = subscription.category?.id ?? "";
    const group = groups.get(key) ?? { category: subscription.category, annualCents: 0, count: 0 };
    group.annualCents += annualCostCents(subscription.amountCents, subscription.billingCycle);
    group.count += 1;
    groups.set(key, group);
  }
  const totalAnnualCents = [...groups.values()].reduce((total, group) => total + group.annualCents, 0);
  const categories = [...groups.values()]
    .filter((group) => group.annualCents > 0)
    .map((group): CategorySpending => ({
      categoryId: group.category?.id ?? null,
      name: group.category?.name ?? uncategorized.name,
      color: group.category?.color ?? uncategorized.color,
      annualCents: group.annualCents,
      monthlyCents: monthlyFromAnnualCents(group.annualCents),
      share: totalAnnualCents === 0 ? 0 : group.annualCents / totalAnnualCents,
      count: group.count,
    }))
    .sort(
      (a, b) =>
        b.annualCents - a.annualCents ||
        nameCollator.compare(a.name, b.name) ||
        (a.categoryId ?? "").localeCompare(b.categoryId ?? ""),
    );
  return { categories, totalAnnualCents, totalMonthlyCents: monthlyFromAnnualCents(totalAnnualCents) };
}

// -----------------------------------------------------------------------------
// Evolución de pagos reales por mes
// -----------------------------------------------------------------------------

export interface MonthlyPayments extends CalendarMonth {
  /** `YYYY-MM`. */
  key: string;
  /** Suma de los importes históricos con fecha de pago en el mes. */
  totalCents: number;
  count: number;
  /** `true` para el mes natural de hoy (en curso). */
  current: boolean;
}

/**
 * Pagos reales agrupados por mes natural de la fecha de pago: los `months` últimos meses
 * (incluido el actual), en orden cronológico, con 0 en los meses sin pagos. Cuentan los pagos
 * de suscripciones en cualquier estado con su importe histórico. No proyecta nada futuro:
 * los pagos fuera del rango (anteriores o posteriores a hoy) se ignoran.
 */
export function monthlyPaymentsSeries(
  payments: readonly DashboardPayment[],
  today: IsoDate,
  months: number = EVOLUTION_MONTHS,
): MonthlyPayments[] {
  const from = paymentsRangeStart(today, months);
  const { year, month } = requireDate(today);
  const series = Array.from({ length: months }, (_, index): MonthlyPayments => {
    const calendarMonth = shiftMonth({ year, month }, index - (months - 1));
    return {
      ...calendarMonth,
      key: monthKey(calendarMonth),
      totalCents: 0,
      count: 0,
      current: index === months - 1,
    };
  });
  const byKey = new Map(series.map((item) => [item.key, item]));
  for (const payment of paymentsInRange(payments, from, today)) {
    const item = byKey.get(payment.paymentDate.slice(0, 7));
    if (!item) continue;
    item.totalCents += payment.amountCents;
    item.count += 1;
  }
  return series;
}

// -----------------------------------------------------------------------------
// Renovaciones (RF-05.4, RN-07)
// -----------------------------------------------------------------------------

export interface UpcomingRenewal<T extends DashboardSubscription = DashboardSubscription> {
  subscription: T;
  /** Días desde hoy (0 = hoy). */
  daysUntil: number;
  /** `today` (hoy), `soon` (mañana a hoy + 7) o `upcoming` (hasta hoy + 30). */
  indicator: Exclude<RenewalIndicator, "overdue">;
}

function byDateThenName<T extends DashboardSubscription>(a: T, b: T): number {
  return (
    compareIsoDates(a.nextBillingDate, b.nextBillingDate) ||
    nameCollator.compare(a.name, b.name) ||
    a.id.localeCompare(b.id)
  );
}

/**
 * Próximas renovaciones: suscripciones ACTIVAS con la renovación almacenada entre hoy y
 * hoy + `days` (ambos incluidos; a `days + 1` queda fuera), por fecha ascendente y, a igual
 * fecha, por nombre. Excluye pausadas, canceladas y vencidas. Nunca modifica fechas.
 */
export function upcomingRenewals<T extends DashboardSubscription>(
  subscriptions: readonly T[],
  today: IsoDate,
  days: number = UPCOMING_DAYS,
): UpcomingRenewal<T>[] {
  const limit = addDays(today, days);
  const result: UpcomingRenewal<T>[] = [];
  for (const subscription of [...subscriptions].sort(byDateThenName)) {
    const indicator = getRenewalIndicator(subscription.nextBillingDate, subscription.status, today);
    if (indicator === null || indicator === "overdue") continue;
    if (compareIsoDates(subscription.nextBillingDate, limit) > 0) continue;
    result.push({ subscription, daysUntil: daysBetween(today, subscription.nextBillingDate), indicator });
  }
  return result;
}

export interface OverdueRenewal<T extends DashboardSubscription = DashboardSubscription> {
  subscription: T;
  /** Días transcurridos desde la renovación pendiente (≥ 1). */
  daysOverdue: number;
}

/**
 * Renovaciones vencidas: activas con la renovación almacenada anterior a hoy, de la más
 * antigua a la más reciente (a igual fecha, por nombre). El importe que se muestra es el
 * del periodo pendiente registrado, no una deuda acumulada.
 */
export function overdueRenewals<T extends DashboardSubscription>(
  subscriptions: readonly T[],
  today: IsoDate,
): OverdueRenewal<T>[] {
  return [...subscriptions]
    .filter(
      (subscription) => getRenewalIndicator(subscription.nextBillingDate, subscription.status, today) === "overdue",
    )
    .sort(byDateThenName)
    .map((subscription) => ({ subscription, daysOverdue: daysBetween(subscription.nextBillingDate, today) }));
}

// -----------------------------------------------------------------------------
// Distribución por estado (RF-05.3)
// -----------------------------------------------------------------------------

export interface StatusShare {
  status: SubscriptionStatus;
  count: number;
  /** Proporción sobre el total de suscripciones (0 si no hay ninguna: sin dividir entre 0). */
  share: number;
}

/** Número y proporción de suscripciones por estado (activas, pausadas, canceladas). */
export function statusDistribution(subscriptions: readonly Pick<DashboardSubscription, "status">[]): StatusShare[] {
  const total = subscriptions.length;
  return SUBSCRIPTION_STATUSES.map((status) => {
    const count = subscriptions.filter((subscription) => subscription.status === status).length;
    return { status, count, share: total === 0 ? 0 : count / total };
  });
}

// -----------------------------------------------------------------------------
// Últimos pagos
// -----------------------------------------------------------------------------

/**
 * Los `limit` pagos más recientes: fecha de pago descendente y, a igual fecha, registro más
 * reciente primero (`created_at`) y después `id` descendente (mismo orden total que la BD,
 * con la precisión de microsegundos de `created_at`).
 */
export function latestPayments<T extends DashboardPayment>(
  payments: readonly T[],
  limit: number = DASHBOARD_LIST_LIMIT,
): T[] {
  return [...payments]
    .sort(
      (a, b) =>
        compareIsoDates(b.paymentDate, a.paymentDate) ||
        compareText(b.createdAt, a.createdAt) ||
        compareText(b.id, a.id),
    )
    .slice(0, Math.max(0, limit));
}

/**
 * Comparación de texto (como `payments/filters.ts`): `created_at` llega de PostgREST en ISO 8601
 * con microsegundos y el mismo formato en todas las filas, así que el orden del texto es el
 * cronológico con la precisión de la BD. `Date.parse` truncaría a milisegundos (H1 etapa 7).
 */
function compareText(a: string, b: string): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

// -----------------------------------------------------------------------------
// Formato
// -----------------------------------------------------------------------------

const percentFormatter = new Intl.NumberFormat("es-ES", {
  style: "percent",
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

/** Proporción como porcentaje `es-ES` con un decimal (`0.351` → «35,1 %»). */
export function formatPercent(share: number): string {
  if (!Number.isFinite(share)) throw new RangeError("Proporción no válida");
  return percentFormatter.format(share);
}
