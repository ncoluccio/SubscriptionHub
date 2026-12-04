/**
 * Modelo de presentación del dashboard (etapa 7). Módulo puro: sin React, Next ni Supabase.
 *
 * Transforma los datos leídos (`queries.ts`) en lo que pinta la interfaz, con los cálculos
 * del dominio (`src/lib/domain/dashboard.ts`) y el formato ya aplicado (EUR y porcentajes
 * `es-ES`, fechas `dd/mm/aaaa`). Se ejecuta en el servidor: los componentes (también los
 * gráficos, que son Client Components) solo reciben datos ya transformados y no calculan.
 */
import { UNCATEGORIZED_COLOR } from "@/features/categories/colors";
import { paymentDetailLabel, paymentPath } from "@/features/payments/filters";
import type { PayableSubscription, PaymentCategory, PaymentItem } from "@/features/payments/types";
import { subscriptionPath } from "@/features/subscriptions/filters";
import { BILLING_CYCLE_LABELS, BILLING_CYCLE_UNITS, UNCATEGORIZED_LABEL } from "@/features/subscriptions/labels";
import type { CategoryOption } from "@/features/subscriptions/types";
import type { RenewalIndicator, SubscriptionStatus } from "@/lib/domain/billing";
import {
  EVOLUTION_MONTHS,
  DASHBOARD_LIST_LIMIT,
  categoryBreakdown,
  formatPercent,
  latestPayments,
  monthlyPaymentsSeries,
  overdueRenewals,
  statusDistribution,
  summarizeDashboard,
  upcomingRenewals,
  type EvolutionPeriod,
} from "@/lib/domain/dashboard";
import { formatDate, type IsoDate } from "@/lib/domain/dates";
import { formatEUR } from "@/lib/domain/money";

import {
  CURRENT_MONTH_SUFFIX,
  STATUS_PLURAL_LABELS,
  UPCOMING_GROUP_LABELS,
  formatCount,
  formatDaysOverdue,
  formatDaysUntil,
  formatMonthLong,
  formatMonthShort,
} from "./labels";
import type { DashboardData, DashboardSubscriptionItem } from "./types";

export interface DashboardIndicatorsView {
  /** Gasto mensual estimado (anual de las activas / 12, half-up). */
  monthlyEstimated: string;
  /** Gasto anual estimado (suma de costes anuales de las activas). */
  annualEstimated: string;
  /** Pagado (registrado) en el mes natural de hoy. */
  paidThisMonth: string;
  /** «N pagos» del mes. */
  paymentsThisMonth: string;
  /** Número de activas. */
  activeCount: string;
  /** «de M suscripciones». */
  activeOfTotal: string;
  paidThisYear: string;
  pausedCount: string;
  cancelledCount: string;
  overdueCount: string;
  /** Importe actual de las renovaciones de hoy a hoy + 30 (activas, no vencidas). */
  upcomingAmount: string;
  /** «N renovaciones». */
  upcomingCount: string;
}

export interface CategorySliceView {
  key: string;
  name: string;
  color: string;
  /** Valor del gráfico: coste anual exacto en céntimos (proporcional al mensual). */
  value: number;
  monthly: string;
  annual: string;
  percent: string;
  /** «N suscripciones». */
  subscriptions: string;
}

export interface CategoryChartView {
  slices: CategorySliceView[];
  totalMonthly: string;
  totalAnnual: string;
  /** «100,0 %» (referencia de la fila de total). */
  totalPercent: string;
}

export interface MonthBarView {
  key: string;
  /** Etiqueta del eje: «dic 26». */
  short: string;
  /** Etiqueta completa (tooltip y tabla): «diciembre de 2026» (+ «en curso»). */
  long: string;
  /** Valor del gráfico: céntimos pagados en el mes. */
  value: number;
  amount: string;
  /** «N pagos». */
  payments: string;
  current: boolean;
}

export interface EvolutionView {
  /** Barras por periodo del selector (6 o 12 meses), en orden cronológico. */
  periods: Record<EvolutionPeriod, MonthBarView[]>;
  /** Total pagado de cada periodo. */
  totals: Record<EvolutionPeriod, string>;
}

export interface RenewalSubscriptionView {
  id: string;
  name: string;
  href: string;
  categoryName: string;
  categoryColor: string;
  /** Importe actual: «12,99 €». */
  amount: string;
  /** «Mensual». */
  cycle: string;
  /** «12,99 € / mes». */
  amountPerPeriod: string;
  date: string;
  dateIso: IsoDate;
}

export interface UpcomingRenewalView extends RenewalSubscriptionView {
  indicator: Exclude<RenewalIndicator, "overdue">;
  group: string;
  /** «Hoy», «Mañana», «En N días». */
  daysText: string;
}

export interface OverdueRenewalView extends RenewalSubscriptionView {
  /** «hace N días». */
  daysText: string;
}

export interface StatusShareView {
  status: SubscriptionStatus;
  label: string;
  count: number;
  percent: string;
  /** Proporción 0–1 (anchura de la barra). */
  share: number;
  /** Anchura CSS de la barra («33.333%»). */
  barWidth: string;
}

export interface LatestPaymentView {
  id: string;
  subscriptionId: string;
  subscriptionName: string;
  subscriptionHref: string;
  category: PaymentCategory | null;
  amount: string;
  date: string;
  dateIso: IsoDate;
  href: string;
  detailLabel: string;
}

export interface DashboardModel {
  /** `true` si el usuario no tiene ninguna suscripción. */
  isEmpty: boolean;
  hasPayments: boolean;
  indicators: DashboardIndicatorsView;
  categories: CategoryChartView;
  evolution: EvolutionView;
  upcoming: { items: UpcomingRenewalView[]; total: number; totalText: string };
  overdue: { items: OverdueRenewalView[]; total: number };
  statuses: { items: StatusShareView[]; total: number; totalText: string };
  latestPayments: LatestPaymentView[];
  /** Activas a las que se puede registrar un pago (diálogo «Registrar pago»). */
  payableSubscriptions: PayableSubscription[];
  /** Categorías para el diálogo «Nueva suscripción». */
  categoryOptions: CategoryOption[];
}

function toRenewalSubscription(subscription: DashboardSubscriptionItem): RenewalSubscriptionView {
  const amount = formatEUR(subscription.amountCents);
  return {
    id: subscription.id,
    name: subscription.name,
    href: subscriptionPath(subscription.id),
    categoryName: subscription.category?.name ?? UNCATEGORIZED_LABEL,
    categoryColor: subscription.category?.color ?? UNCATEGORIZED_COLOR,
    amount,
    cycle: BILLING_CYCLE_LABELS[subscription.billingCycle],
    amountPerPeriod: `${amount} / ${BILLING_CYCLE_UNITS[subscription.billingCycle]}`,
    date: formatDate(subscription.nextBillingDate),
    dateIso: subscription.nextBillingDate,
  };
}

function toPayable(subscription: DashboardSubscriptionItem): PayableSubscription {
  return {
    id: subscription.id,
    name: subscription.name,
    amountCents: subscription.amountCents,
    billingCycle: subscription.billingCycle,
    status: subscription.status,
    startDate: subscription.startDate,
    billingAnchorDay: subscription.billingAnchorDay,
    nextBillingDate: subscription.nextBillingDate,
  };
}

function toLatestPayment(payment: PaymentItem): LatestPaymentView {
  return {
    id: payment.id,
    subscriptionId: payment.subscription.id,
    subscriptionName: payment.subscription.name,
    subscriptionHref: subscriptionPath(payment.subscription.id),
    category: payment.subscription.category,
    amount: formatEUR(payment.amountCents),
    date: formatDate(payment.paymentDate),
    dateIso: payment.paymentDate,
    href: paymentPath(payment.id),
    detailLabel: paymentDetailLabel(payment),
  };
}

const collator = new Intl.Collator("es", { sensitivity: "base", numeric: true });

/** Modelo completo del dashboard a partir de los datos leídos y de hoy (Europe/Madrid). */
export function buildDashboardModel(data: DashboardData, today: IsoDate): DashboardModel {
  const { subscriptions, payments } = data;
  const indicators = summarizeDashboard(subscriptions, payments, today);
  const summary = indicators.subscriptions;
  const breakdown = categoryBreakdown(subscriptions, { name: UNCATEGORIZED_LABEL, color: UNCATEGORIZED_COLOR });
  const series = monthlyPaymentsSeries(payments, today, EVOLUTION_MONTHS);
  const upcoming = upcomingRenewals(subscriptions, today);
  const overdue = overdueRenewals(subscriptions, today);

  const bars: MonthBarView[] = series.map((month) => ({
    key: month.key,
    short: formatMonthShort(month),
    long: month.current ? `${formatMonthLong(month)} (${CURRENT_MONTH_SUFFIX})` : formatMonthLong(month),
    value: month.totalCents,
    amount: formatEUR(month.totalCents),
    payments: formatCount(month.count, "pago", "pagos"),
    current: month.current,
  }));
  const periodBars = (period: EvolutionPeriod) => bars.slice(bars.length - period);
  const periodTotal = (period: EvolutionPeriod) =>
    formatEUR(series.slice(series.length - period).reduce((total, month) => total + month.totalCents, 0));

  return {
    isEmpty: subscriptions.length === 0,
    hasPayments: data.latestPayments.length > 0,
    indicators: {
      monthlyEstimated: formatEUR(summary.monthlyCents),
      annualEstimated: formatEUR(summary.annualCents),
      paidThisMonth: formatEUR(indicators.paidThisMonthCents),
      paymentsThisMonth: formatCount(indicators.paymentsThisMonth, "pago", "pagos"),
      activeCount: String(summary.active),
      activeOfTotal: `de ${formatCount(summary.total, "suscripción", "suscripciones")}`,
      paidThisYear: formatEUR(indicators.paidThisYearCents),
      pausedCount: String(summary.paused),
      cancelledCount: String(summary.cancelled),
      overdueCount: String(indicators.overdueCount),
      upcomingAmount: formatEUR(indicators.upcomingCents),
      upcomingCount: formatCount(indicators.upcomingCount, "renovación", "renovaciones"),
    },
    categories: {
      slices: breakdown.categories.map((category) => ({
        key: category.categoryId ?? "none",
        name: category.name,
        color: category.color,
        value: category.annualCents,
        monthly: formatEUR(category.monthlyCents),
        annual: formatEUR(category.annualCents),
        percent: formatPercent(category.share),
        subscriptions: formatCount(category.count, "suscripción", "suscripciones"),
      })),
      totalMonthly: formatEUR(breakdown.totalMonthlyCents),
      totalAnnual: formatEUR(breakdown.totalAnnualCents),
      totalPercent: formatPercent(breakdown.totalAnnualCents === 0 ? 0 : 1),
    },
    evolution: {
      periods: { 6: periodBars(6), 12: periodBars(12) },
      totals: { 6: periodTotal(6), 12: periodTotal(12) },
    },
    upcoming: {
      items: upcoming.slice(0, DASHBOARD_LIST_LIMIT).map(({ subscription, daysUntil, indicator }) => ({
        ...toRenewalSubscription(subscription),
        indicator,
        group: UPCOMING_GROUP_LABELS[indicator],
        daysText: formatDaysUntil(daysUntil),
      })),
      total: upcoming.length,
      totalText: formatCount(upcoming.length, "renovación", "renovaciones"),
    },
    overdue: {
      items: overdue.map(({ subscription, daysOverdue }) => ({
        ...toRenewalSubscription(subscription),
        daysText: formatDaysOverdue(daysOverdue),
      })),
      total: overdue.length,
    },
    statuses: {
      items: statusDistribution(subscriptions).map(({ status, count, share }) => ({
        status,
        label: STATUS_PLURAL_LABELS[status],
        count,
        percent: formatPercent(share),
        share,
        barWidth: `${share * 100}%`,
      })),
      total: summary.total,
      totalText: formatCount(summary.total, "suscripción", "suscripciones"),
    },
    latestPayments: latestPayments(data.latestPayments, DASHBOARD_LIST_LIMIT).map(toLatestPayment),
    payableSubscriptions: subscriptions
      .filter((subscription) => subscription.status === "active")
      .map(toPayable)
      .sort((a, b) => collator.compare(a.name, b.name) || a.id.localeCompare(b.id)),
    categoryOptions: data.categories,
  };
}
