/**
 * Reglas de facturación (RN-01 a RN-07). Módulo puro: sin React, Next ni Supabase.
 *
 * - Costes (RN-01, RN-04): coste anual en céntimos enteros; el equivalente mensual es el
 *   coste anual / 12, calculado una sola vez y redondeado half-up al céntimo solo al
 *   presentar. Los totales suman costes anuales enteros y dividen entre 12 al final.
 * - Calendario de renovaciones (RN-05, RN-06, D5): `start_date + n × periodo` con n ≥ 1
 *   y el día ancla (= día de la fecha de inicio) limitado al último día de cada mes. Es
 *   exactamente lo que exigen las checks de la BD.
 */
import {
  addDays,
  addMonthsClamped,
  compareIsoDates,
  daysBetween,
  monthsBetween,
  parseIsoDate,
  type IsoDate,
} from "./dates";

export const BILLING_CYCLES = ["monthly", "quarterly", "semiannual", "yearly"] as const;
export type BillingCycle = (typeof BILLING_CYCLES)[number];

export const SUBSCRIPTION_STATUSES = ["active", "paused", "cancelled"] as const;
export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number];

/** Meses de cada periodo. */
export const CYCLE_MONTHS: Readonly<Record<BillingCycle, number>> = {
  monthly: 1,
  quarterly: 3,
  semiannual: 6,
  yearly: 12,
};

/** Periodos por año (RN-01). */
export const PERIODS_PER_YEAR: Readonly<Record<BillingCycle, number>> = {
  monthly: 12,
  quarterly: 4,
  semiannual: 2,
  yearly: 1,
};

/** Días (incluidos) que una renovación se considera «próxima» (indicador del listado). */
export const SOON_DAYS = 7;

// -----------------------------------------------------------------------------
// Costes (RN-01 a RN-04)
// -----------------------------------------------------------------------------

/** Coste anual en céntimos enteros (RN-01): importe × 12, × 4, × 2 o × 1. */
export function annualCostCents(amountCents: number, cycle: BillingCycle): number {
  return amountCents * PERIODS_PER_YEAR[cycle];
}

/**
 * Equivalente mensual de un coste anual: / 12 redondeado half-up al céntimo (RN-04).
 * Solo para presentar: nunca se suman equivalentes mensuales ya redondeados.
 */
export function monthlyFromAnnualCents(annualCents: number): number {
  return Math.floor((annualCents + 6) / 12);
}

export interface BillableSubscription {
  amountCents: number;
  billingCycle: BillingCycle;
  status: SubscriptionStatus;
}

export interface SpendingSummary {
  /** Suma de los costes anuales de las suscripciones activas (céntimos enteros). */
  annualCents: number;
  /** Gasto anual / 12, redondeado half-up una sola vez sobre el total (RN-03, RN-04). */
  monthlyCents: number;
}

/** Gasto anual y mensual estimado: solo cuentan las `active` (RN-02, RN-03). */
export function summarizeSpending(subscriptions: readonly BillableSubscription[]): SpendingSummary {
  const annualCents = subscriptions
    .filter((subscription) => subscription.status === "active")
    .reduce((total, subscription) => total + annualCostCents(subscription.amountCents, subscription.billingCycle), 0);
  return { annualCents, monthlyCents: monthlyFromAnnualCents(annualCents) };
}

export interface SubscriptionsSummary extends SpendingSummary {
  total: number;
  active: number;
  paused: number;
  cancelled: number;
}

/** Totales generales del listado: número por estado y gasto estimado de las activas. */
export function summarizeSubscriptions(subscriptions: readonly BillableSubscription[]): SubscriptionsSummary {
  const count = (status: SubscriptionStatus) =>
    subscriptions.filter((subscription) => subscription.status === status).length;
  return {
    total: subscriptions.length,
    active: count("active"),
    paused: count("paused"),
    cancelled: count("cancelled"),
    ...summarizeSpending(subscriptions),
  };
}

// -----------------------------------------------------------------------------
// Calendario de renovaciones (RN-05, RN-06, D5)
// -----------------------------------------------------------------------------

/** Día ancla de una suscripción: el día del mes de la fecha de inicio (D5). */
export function getAnchorDay(startDate: IsoDate): number {
  const parts = parseIsoDate(startDate);
  if (!parts) throw new RangeError(`Fecha no válida: ${startDate}`);
  return parts.day;
}

/** Renovación número `n` (n ≥ 1) del calendario: inicio + n periodos, con el día ancla. */
export function getRenewalDate(startDate: IsoDate, cycle: BillingCycle, n: number): IsoDate {
  if (!Number.isInteger(n) || n < 1) throw new RangeError("El número de renovación debe ser un entero ≥ 1");
  return addMonthsClamped(startDate, n * CYCLE_MONTHS[cycle], getAnchorDay(startDate));
}

/**
 * Renovación siguiente a `billingPeriod` (etapa 6): el periodo abonado + 1/3/6/12 meses con
 * el día ancla limitado al último día del mes destino (RN-06). Se calcula desde el periodo
 * pagado, nunca desde la fecha de pago: un pago anticipado o atrasado avanza exactamente
 * un periodo. Es el mismo cálculo que `private.add_billing_period` en la BD (la función
 * `register_subscription_payment` decide la fecha real); el cliente solo lo usa para
 * previsualizarla. Paridad verificada en `tests/integration/payments-renewal-parity.test.ts`.
 */
export function nextBillingDateAfter(billingPeriod: IsoDate, cycle: BillingCycle, anchorDay: number): IsoDate {
  if (!Number.isInteger(anchorDay) || anchorDay < 1 || anchorDay > 31) {
    throw new RangeError("El día ancla debe ser un entero entre 1 y 31");
  }
  return addMonthsClamped(billingPeriod, CYCLE_MONTHS[cycle], anchorDay);
}

/**
 * `true` si `date` es una renovación del calendario (n ≥ 1): estrictamente posterior al
 * inicio, en un mes múltiplo del periodo y con el día ancla ajustado al mes. Equivale a
 * las checks de la BD con la condición adicional de la aplicación (posterior al inicio).
 */
export function isOnBillingCalendar(startDate: IsoDate, cycle: BillingCycle, date: IsoDate): boolean {
  if (!parseIsoDate(startDate) || !parseIsoDate(date)) return false;
  const months = monthsBetween(startDate, date);
  const cycleMonths = CYCLE_MONTHS[cycle];
  if (months < cycleMonths || months % cycleMonths !== 0) return false;
  return getRenewalDate(startDate, cycle, months / cycleMonths) === date;
}

/**
 * Primera renovación del calendario (n ≥ 1) que es ≥ `minDate`. Con `minDate` = hoy es la
 * próxima renovación que se propone (RN-05): para una suscripción que empieza hoy o en el
 * futuro, inicio + 1 periodo; para una preexistente, la primera renovación ≥ hoy.
 */
export function nextRenewalOnOrAfter(startDate: IsoDate, cycle: BillingCycle, minDate: IsoDate): IsoDate {
  const cycleMonths = CYCLE_MONTHS[cycle];
  // Primer candidato: el periodo del mes de minDate (o el primero si minDate es anterior).
  let n = Math.max(1, Math.floor(monthsBetween(startDate, minDate) / cycleMonths));
  let candidate = getRenewalDate(startDate, cycle, n);
  while (compareIsoDates(candidate, minDate) < 0) {
    n += 1;
    candidate = getRenewalDate(startDate, cycle, n);
  }
  return candidate;
}

/** Próxima renovación propuesta para el formulario y la reactivación (RN-05, RN-08). */
export function proposeNextBillingDate(startDate: IsoDate, cycle: BillingCycle, today: IsoDate): IsoDate {
  return nextRenewalOnOrAfter(startDate, cycle, today);
}

/**
 * Renovación del calendario (n ≥ 1) más cercana a `date`, para sugerirla cuando el
 * usuario escribe una fecha fuera de calendario. A igual distancia, la anterior.
 */
export function nearestBillingDate(startDate: IsoDate, cycle: BillingCycle, date: IsoDate): IsoDate {
  const after = nextRenewalOnOrAfter(startDate, cycle, date);
  const n = monthsBetween(startDate, after) / CYCLE_MONTHS[cycle];
  if (n <= 1) return after;
  const before = getRenewalDate(startDate, cycle, n - 1);
  return daysBetween(before, date) <= daysBetween(date, after) ? before : after;
}

// -----------------------------------------------------------------------------
// Indicador de renovación del listado (solo `active`, RN-07, RN-08)
// -----------------------------------------------------------------------------

export type RenewalIndicator = "overdue" | "today" | "soon" | "upcoming";

/**
 * Indicador de la próxima renovación respecto a hoy (Europe/Madrid): vencida (< hoy),
 * hoy, próxima (de mañana a hoy + 7, ambos incluidos) o futura (> hoy + 7). `null` para
 * las suscripciones pausadas o canceladas, que no tienen próxima renovación (RN-07).
 */
export function getRenewalIndicator(
  nextBillingDate: IsoDate,
  status: SubscriptionStatus,
  today: IsoDate,
): RenewalIndicator | null {
  if (status !== "active") return null;
  const comparison = compareIsoDates(nextBillingDate, today);
  if (comparison < 0) return "overdue";
  if (comparison === 0) return "today";
  return compareIsoDates(nextBillingDate, addDays(today, SOON_DAYS)) <= 0 ? "soon" : "upcoming";
}

/** `true` si la renovación almacenada de una suscripción activa ya ha pasado. */
export function isRenewalOverdue(nextBillingDate: IsoDate, today: IsoDate): boolean {
  return compareIsoDates(nextBillingDate, today) < 0;
}
