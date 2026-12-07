/**
 * Búsqueda, filtros, orden y parámetros de la URL del historial de pagos (RF-04.3).
 * Módulo puro: sin React, Next ni Supabase. Como en suscripciones, el historial se lee
 * con una sola consulta y se filtra y ordena en memoria; los filtros viven en la URL y un
 * parámetro no válido se ignora (valor por defecto), nunca es un error.
 */
import { compareIsoDates, formatDate, isIsoDate, type IsoDate } from "@/lib/domain/dates";

import type { PaymentItem } from "./types";

/** Ruta del historial de pagos. */
export const PAYMENTS_PATH = "/payments";
/** Ruta del detalle de un pago. */
export function paymentPath(id: string): string {
  return `${PAYMENTS_PATH}/${id}`;
}

/** Nombre accesible del enlace al detalle de un pago (historial, detalle y dashboard). */
export function paymentDetailLabel(payment: Pick<PaymentItem, "paymentDate" | "subscription">): string {
  return `Ver detalle del pago de ${payment.subscription.name} del ${formatDate(payment.paymentDate)}`;
}

/** Valor del filtro de categoría para «Sin categoría». */
export const NO_CATEGORY_FILTER = "none";

/** Longitud máxima del texto de búsqueda que se conserva. */
export const PAYMENT_SEARCH_MAX_LENGTH = 100;

export const PAYMENT_SORT_OPTIONS = [
  "date-desc",
  "date-asc",
  "amount-desc",
  "amount-asc",
  "name-asc",
  "name-desc",
] as const;
export type PaymentSort = (typeof PAYMENT_SORT_OPTIONS)[number];
export const DEFAULT_PAYMENT_SORT: PaymentSort = "date-desc";

export const PAYMENT_SORT_LABELS: Readonly<Record<PaymentSort, string>> = {
  "date-desc": "Fecha de pago (más reciente)",
  "date-asc": "Fecha de pago (más antigua)",
  "amount-desc": "Importe (mayor a menor)",
  "amount-asc": "Importe (menor a mayor)",
  "name-asc": "Suscripción (A-Z)",
  "name-desc": "Suscripción (Z-A)",
};

export const MONTH_LABELS = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
] as const;

/** Parámetros de la URL. */
export const PAYMENT_FILTER_PARAMS = {
  q: "q",
  subscription: "subscription",
  category: "category",
  from: "from",
  to: "to",
  month: "month",
  year: "year",
  sort: "sort",
} as const;

export interface PaymentFilters {
  /** Texto de búsqueda (nombre de la suscripción y observaciones). */
  q: string;
  /** UUID de una suscripción propia o `null` (todas). */
  subscription: string | null;
  /** UUID de una categoría propia, `none` (= «Sin categoría») o `null` (todas). */
  category: string | null;
  /** Fecha de pago desde (incluida). */
  from: IsoDate | null;
  /** Fecha de pago hasta (incluida). */
  to: IsoDate | null;
  /** Mes de la fecha de pago (1–12). */
  month: number | null;
  /** Año de la fecha de pago. */
  year: number | null;
  sort: PaymentSort;
}

export const DEFAULT_PAYMENT_FILTERS: PaymentFilters = {
  q: "",
  subscription: null,
  category: null,
  from: null,
  to: null,
  month: null,
  year: null,
  sort: DEFAULT_PAYMENT_SORT,
};

type SearchParamValue = string | readonly string[] | null | undefined;

function firstValue(value: SearchParamValue): string {
  return typeof value === "string" ? value : (value?.[0] ?? "");
}

/** Texto de búsqueda de la URL: primer valor, recortado y con 100 caracteres como mucho. */
export function normalizePaymentSearch(value: SearchParamValue): string {
  return Array.from(firstValue(value).trim()).slice(0, PAYMENT_SEARCH_MAX_LENGTH).join("").trim();
}

/** Entero de la URL dentro de un rango (solo cifras), o `null`. */
function parseIntegerParam(value: string, min: number, max: number): number | null {
  if (!/^\d{1,4}$/.test(value)) return null;
  const number = Number(value);
  return number >= min && number <= max ? number : null;
}

export interface PaymentFilterIds {
  /** Ids de las suscripciones del usuario. */
  subscriptionIds: readonly string[];
  /** Ids de las categorías del usuario. */
  categoryIds: readonly string[];
}

/**
 * Filtros a partir de los `searchParams` de la página. Los valores desconocidos o mal
 * formados se ignoran; una suscripción o categoría que no es del usuario (o no existe),
 * también.
 */
export function parsePaymentFilters(
  params: Readonly<Record<string, SearchParamValue>>,
  { subscriptionIds, categoryIds }: PaymentFilterIds,
): PaymentFilters {
  const subscription = firstValue(params[PAYMENT_FILTER_PARAMS.subscription]);
  const category = firstValue(params[PAYMENT_FILTER_PARAMS.category]);
  const from = firstValue(params[PAYMENT_FILTER_PARAMS.from]);
  const to = firstValue(params[PAYMENT_FILTER_PARAMS.to]);
  const sort = firstValue(params[PAYMENT_FILTER_PARAMS.sort]);
  return {
    q: normalizePaymentSearch(params[PAYMENT_FILTER_PARAMS.q]),
    subscription: subscriptionIds.includes(subscription) ? subscription : null,
    category: category === NO_CATEGORY_FILTER || categoryIds.includes(category) ? category : null,
    from: isIsoDate(from) ? from : null,
    to: isIsoDate(to) ? to : null,
    month: parseIntegerParam(firstValue(params[PAYMENT_FILTER_PARAMS.month]), 1, 12),
    year: parseIntegerParam(firstValue(params[PAYMENT_FILTER_PARAMS.year]), 1000, 9999),
    sort: PAYMENT_SORT_OPTIONS.find((option) => option === sort) ?? DEFAULT_PAYMENT_SORT,
  };
}

/** URL del historial con los filtros (sin los parámetros que tienen su valor por defecto). */
export function buildPaymentsHref(filters: PaymentFilters): string {
  const params = new URLSearchParams();
  const q = normalizePaymentSearch(filters.q);
  if (q !== "") params.set(PAYMENT_FILTER_PARAMS.q, q);
  if (filters.subscription) params.set(PAYMENT_FILTER_PARAMS.subscription, filters.subscription);
  if (filters.category) params.set(PAYMENT_FILTER_PARAMS.category, filters.category);
  if (filters.from) params.set(PAYMENT_FILTER_PARAMS.from, filters.from);
  if (filters.to) params.set(PAYMENT_FILTER_PARAMS.to, filters.to);
  if (filters.month !== null) params.set(PAYMENT_FILTER_PARAMS.month, String(filters.month));
  if (filters.year !== null) params.set(PAYMENT_FILTER_PARAMS.year, String(filters.year));
  if (filters.sort !== DEFAULT_PAYMENT_SORT) params.set(PAYMENT_FILTER_PARAMS.sort, filters.sort);
  const query = params.toString();
  return query === "" ? PAYMENTS_PATH : `${PAYMENTS_PATH}?${query}`;
}

/** `true` si hay búsqueda o algún filtro (el orden no cuenta). */
export function hasActivePaymentFilters(filters: PaymentFilters): boolean {
  return (
    normalizePaymentSearch(filters.q) !== "" ||
    Boolean(filters.subscription || filters.category || filters.from || filters.to) ||
    filters.month !== null ||
    filters.year !== null
  );
}

/** Texto comparable sin distinguir mayúsculas ni acentos ("Música" ≡ "musica"). */
export function foldPaymentSearch(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLocaleLowerCase("es");
}

/** Datos mínimos de un pago para filtrar y ordenar. */
export type FilterablePayment = Pick<
  PaymentItem,
  "id" | "amountCents" | "paymentDate" | "notes" | "createdAt" | "subscription"
>;

/** Aplica la búsqueda (nombre de la suscripción y observaciones) y los filtros combinables. */
export function filterPayments<T extends FilterablePayment>(payments: readonly T[], filters: PaymentFilters): T[] {
  const needle = foldPaymentSearch(normalizePaymentSearch(filters.q));
  return payments.filter((payment) => {
    if (
      needle !== "" &&
      !foldPaymentSearch(payment.subscription.name).includes(needle) &&
      !foldPaymentSearch(payment.notes ?? "").includes(needle)
    ) {
      return false;
    }
    if (filters.subscription && payment.subscription.id !== filters.subscription) return false;
    const categoryId = payment.subscription.category?.id ?? null;
    if (filters.category === NO_CATEGORY_FILTER && categoryId !== null) return false;
    if (filters.category && filters.category !== NO_CATEGORY_FILTER && categoryId !== filters.category) return false;
    if (filters.from && compareIsoDates(payment.paymentDate, filters.from) < 0) return false;
    if (filters.to && compareIsoDates(payment.paymentDate, filters.to) > 0) return false;
    // `YYYY-MM-DD`: año y mes por posición (fecha ya validada en la BD).
    if (filters.year !== null && Number(payment.paymentDate.slice(0, 4)) !== filters.year) return false;
    if (filters.month !== null && Number(payment.paymentDate.slice(5, 7)) !== filters.month) return false;
    return true;
  });
}

const collator = new Intl.Collator("es", { sensitivity: "base", numeric: true });

function compareText(a: string, b: string): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

/**
 * Desempate estable: fecha de pago, fecha de registro (`created_at`) e id, en el sentido
 * indicado (`-1`: más recientes primero).
 */
function compareByDate(a: FilterablePayment, b: FilterablePayment, direction: 1 | -1): number {
  return (
    direction * compareIsoDates(a.paymentDate, b.paymentDate) ||
    direction * compareText(a.createdAt, b.createdAt) ||
    direction * compareText(a.id, b.id)
  );
}

/**
 * Ordena el historial. Por defecto, fecha de pago descendente. Importe y nombre de la
 * suscripción desempatan por fecha de pago descendente, `created_at` e id.
 */
export function sortPayments<T extends FilterablePayment>(payments: readonly T[], sort: PaymentSort): T[] {
  const compare = (a: T, b: T): number => {
    switch (sort) {
      case "date-asc":
        return compareByDate(a, b, 1);
      case "amount-desc":
        return b.amountCents - a.amountCents || compareByDate(a, b, -1);
      case "amount-asc":
        return a.amountCents - b.amountCents || compareByDate(a, b, -1);
      case "name-asc":
        return collator.compare(a.subscription.name, b.subscription.name) || compareByDate(a, b, -1);
      case "name-desc":
        return collator.compare(b.subscription.name, a.subscription.name) || compareByDate(a, b, -1);
      default:
        return compareByDate(a, b, -1);
    }
  };
  return [...payments].sort(compare);
}

/** Filtra y ordena según los filtros. */
export function applyPaymentFilters<T extends FilterablePayment>(payments: readonly T[], filters: PaymentFilters): T[] {
  return sortPayments(filterPayments(payments, filters), filters.sort);
}

/** Texto del contador: "3 pagos", "1 pago" o "2 de 10 pagos" al filtrar. */
export function formatPaymentCount(visible: number, total: number): string {
  const noun = total === 1 ? "pago" : "pagos";
  return visible === total ? `${total} ${noun}` : `${visible} de ${total} ${noun}`;
}

/** Años con pagos (descendente), para el filtro por año. */
export function paymentYears(payments: readonly Pick<PaymentItem, "paymentDate">[]): number[] {
  const years = new Set(payments.map((payment) => Number(payment.paymentDate.slice(0, 4))));
  return [...years].sort((a, b) => b - a);
}

/** Ordena opciones por nombre en español (selectores de los filtros). */
export function sortOptionsByName<T extends { name: string }>(items: readonly T[]): T[] {
  return [...items].sort((a, b) => collator.compare(a.name, b.name));
}
