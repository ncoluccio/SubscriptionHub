/**
 * Gasto real registrado (etapa 6, RF-04). Módulo puro: sin React, Next ni Supabase.
 *
 * - Suma importes HISTÓRICOS de pagos en céntimos enteros: no depende del precio actual
 *   de la suscripción ni de su estado (cuentan también los pagos de suscripciones
 *   pausadas o canceladas, RN-10).
 * - El mes y el año se evalúan con la fecha de pago (`payment_date`, `YYYY-MM-DD`) frente a
 *   "hoy" en Europe/Madrid (RN-08), que se recibe como parámetro (tests deterministas).
 * - Es distinto del gasto recurrente ESTIMADO (`billing.ts`), que se calcula con los
 *   precios actuales de las suscripciones activas.
 * Reutilizable por el dashboard (etapa 7, RF-05.6).
 */
import { compareIsoDates, parseIsoDate, type IsoDate } from "./dates";

/** Datos mínimos de un pago para sumar. */
export interface SummablePayment {
  amountCents: number;
  paymentDate: IsoDate;
}

export interface PaymentsSummary {
  /** Pagos con fecha de pago en el mes de `today`. */
  monthCents: number;
  /** Pagos con fecha de pago en el año de `today`. */
  yearCents: number;
  /** Todos los pagos. */
  totalCents: number;
  /** Número de pagos. */
  count: number;
}

/** Suma de importes en céntimos enteros. */
export function sumPaymentsCents(payments: readonly Pick<SummablePayment, "amountCents">[]): number {
  return payments.reduce((total, payment) => total + payment.amountCents, 0);
}

/** `true` si la fecha está entre `from` y `to` (ambos incluidos; un extremo `null` no limita). */
export function isDateInRange(date: IsoDate, from: IsoDate | null, to: IsoDate | null): boolean {
  if (from !== null && compareIsoDates(date, from) < 0) return false;
  if (to !== null && compareIsoDates(date, to) > 0) return false;
  return true;
}

/** Pagos con fecha de pago en el rango (ambos extremos incluidos). */
export function paymentsInRange<T extends SummablePayment>(
  payments: readonly T[],
  from: IsoDate | null,
  to: IsoDate | null,
): T[] {
  return payments.filter((payment) => isDateInRange(payment.paymentDate, from, to));
}

/** Total de los pagos con fecha de pago en el rango (ambos extremos incluidos). */
export function sumPaymentsInRange(
  payments: readonly SummablePayment[],
  from: IsoDate | null,
  to: IsoDate | null,
): number {
  return sumPaymentsCents(paymentsInRange(payments, from, to));
}

/**
 * Resumen del gasto real registrado: total del mes y del año de `today` (por la fecha de
 * pago), total histórico y número de pagos.
 */
export function summarizePayments(payments: readonly SummablePayment[], today: IsoDate): PaymentsSummary {
  const now = parseIsoDate(today);
  if (!now) throw new RangeError(`Fecha no válida: ${today}`);
  let monthCents = 0;
  let yearCents = 0;
  for (const payment of payments) {
    const date = parseIsoDate(payment.paymentDate);
    if (!date || date.year !== now.year) continue;
    yearCents += payment.amountCents;
    if (date.month === now.month) monthCents += payment.amountCents;
  }
  return { monthCents, yearCents, totalCents: sumPaymentsCents(payments), count: payments.length };
}

/**
 * Límites que los pagos ya registrados imponen a las fechas de su suscripción (etapa 9,
 * QA-002 y QA-003). Cada extremo es `null` si la suscripción no tiene pagos. La BD aplica la
 * misma regla en el trigger `subscriptions_guard_paid_periods`.
 */
export interface PaidPeriodBounds {
  /** Fecha de pago más antigua. */
  firstPaymentDate: IsoDate | null;
  /** Renovación abonada más antigua. */
  firstBillingPeriod: IsoDate | null;
  /** Renovación abonada más reciente. */
  lastBillingPeriod: IsoDate | null;
}

/**
 * `true` si `nextBillingDate` es igual o anterior a una renovación ya abonada: la renovación
 * pendiente nunca puede volver a un periodo pagado (quedaría vencida y sin poder abonarse).
 */
export function isNextBillingAlreadyPaid(nextBillingDate: IsoDate, bounds: PaidPeriodBounds): boolean {
  return bounds.lastBillingPeriod !== null && compareIsoDates(nextBillingDate, bounds.lastBillingPeriod) <= 0;
}

/**
 * `true` si `startDate` deja algún pago fuera de la suscripción: posterior a la fecha de un
 * pago (RN-10: pago ≥ inicio) o igual o posterior a una renovación abonada (D5: las
 * renovaciones son posteriores al inicio).
 */
export function isStartAfterPayments(startDate: IsoDate, bounds: PaidPeriodBounds): boolean {
  if (bounds.firstPaymentDate !== null && compareIsoDates(startDate, bounds.firstPaymentDate) > 0) return true;
  return bounds.firstBillingPeriod !== null && compareIsoDates(startDate, bounds.firstBillingPeriod) >= 0;
}
