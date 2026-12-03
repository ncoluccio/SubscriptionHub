/**
 * Búsqueda, filtros, orden y parámetros de la URL del listado de suscripciones (RF-06).
 * Módulo puro: sin React, Next ni Supabase. El listado se filtra y ordena en memoria tras
 * una sola consulta (volumen personal pequeño); los filtros viven en la URL (RF-06.4) y un
 * parámetro inválido se ignora (valor por defecto), nunca es un error.
 */
import {
  BILLING_CYCLES,
  SUBSCRIPTION_STATUSES,
  annualCostCents,
  type BillingCycle,
  type SubscriptionStatus,
} from "@/lib/domain/billing";
import { compareIsoDates } from "@/lib/domain/dates";

import { NO_CATEGORY_VALUE } from "./schemas";

/** Ruta del listado de suscripciones. */
export const SUBSCRIPTIONS_PATH = "/subscriptions";
/** Ruta del detalle de una suscripción. */
export function subscriptionPath(id: string): string {
  return `${SUBSCRIPTIONS_PATH}/${id}`;
}

/** Longitud máxima del texto de búsqueda que se conserva. */
export const SEARCH_MAX_LENGTH = 100;

export const SORT_OPTIONS = [
  "renewal-asc",
  "renewal-desc",
  "name-asc",
  "name-desc",
  "amount-asc",
  "amount-desc",
  "monthly-asc",
  "monthly-desc",
] as const;
export type SubscriptionSort = (typeof SORT_OPTIONS)[number];
export const DEFAULT_SORT: SubscriptionSort = "renewal-asc";

export const SORT_LABELS: Readonly<Record<SubscriptionSort, string>> = {
  "renewal-asc": "Próxima renovación (más cercana)",
  "renewal-desc": "Próxima renovación (más lejana)",
  "name-asc": "Nombre (A-Z)",
  "name-desc": "Nombre (Z-A)",
  "amount-asc": "Importe (menor a mayor)",
  "amount-desc": "Importe (mayor a menor)",
  "monthly-asc": "Coste mensual (menor a mayor)",
  "monthly-desc": "Coste mensual (mayor a menor)",
};

/** Parámetros de la URL. */
export const FILTER_PARAMS = {
  q: "q",
  category: "category",
  status: "status",
  cycle: "cycle",
  sort: "sort",
} as const;

export interface SubscriptionFilters {
  /** Texto de búsqueda por nombre. */
  q: string;
  /** UUID de una categoría propia, `none` (= «Sin categoría») o `null` (todas). */
  category: string | null;
  status: SubscriptionStatus | null;
  cycle: BillingCycle | null;
  sort: SubscriptionSort;
}

export const DEFAULT_FILTERS: SubscriptionFilters = {
  q: "",
  category: null,
  status: null,
  cycle: null,
  sort: DEFAULT_SORT,
};

type SearchParamValue = string | readonly string[] | null | undefined;

function firstValue(value: SearchParamValue): string {
  return typeof value === "string" ? value : (value?.[0] ?? "");
}

function oneOf<T extends string>(options: readonly T[], value: string): T | null {
  return options.find((option) => option === value) ?? null;
}

/** Texto de búsqueda de la URL: primer valor, recortado y con 100 caracteres como mucho. */
export function normalizeSearchQuery(value: SearchParamValue): string {
  return Array.from(firstValue(value).trim()).slice(0, SEARCH_MAX_LENGTH).join("").trim();
}

/**
 * Filtros a partir de los `searchParams` de la página. Los valores desconocidos se
 * ignoran. `categoryIds` son las categorías del usuario: una categoría que no es suya (o
 * no existe) también se ignora.
 */
export function parseSubscriptionFilters(
  params: Readonly<Record<string, SearchParamValue>>,
  categoryIds: readonly string[],
): SubscriptionFilters {
  const category = firstValue(params[FILTER_PARAMS.category]);
  return {
    q: normalizeSearchQuery(params[FILTER_PARAMS.q]),
    category: category === NO_CATEGORY_VALUE || categoryIds.includes(category) ? category : null,
    status: oneOf(SUBSCRIPTION_STATUSES, firstValue(params[FILTER_PARAMS.status])),
    cycle: oneOf(BILLING_CYCLES, firstValue(params[FILTER_PARAMS.cycle])),
    sort: oneOf(SORT_OPTIONS, firstValue(params[FILTER_PARAMS.sort])) ?? DEFAULT_SORT,
  };
}

/** URL del listado con los filtros (sin los parámetros que tienen su valor por defecto). */
export function buildSubscriptionsHref(filters: SubscriptionFilters): string {
  const params = new URLSearchParams();
  const q = normalizeSearchQuery(filters.q);
  if (q !== "") params.set(FILTER_PARAMS.q, q);
  if (filters.category) params.set(FILTER_PARAMS.category, filters.category);
  if (filters.status) params.set(FILTER_PARAMS.status, filters.status);
  if (filters.cycle) params.set(FILTER_PARAMS.cycle, filters.cycle);
  if (filters.sort !== DEFAULT_SORT) params.set(FILTER_PARAMS.sort, filters.sort);
  const query = params.toString();
  return query === "" ? SUBSCRIPTIONS_PATH : `${SUBSCRIPTIONS_PATH}?${query}`;
}

/** `true` si hay búsqueda o algún filtro (el orden no cuenta). */
export function hasActiveFilters(filters: SubscriptionFilters): boolean {
  return normalizeSearchQuery(filters.q) !== "" || Boolean(filters.category || filters.status || filters.cycle);
}

/** Texto comparable sin distinguir mayúsculas ni acentos ("Música" ≡ "musica"). */
export function foldForSearch(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLocaleLowerCase("es");
}

/** Datos mínimos de una suscripción para filtrar y ordenar. */
export interface FilterableSubscription {
  id: string;
  name: string;
  amountCents: number;
  billingCycle: BillingCycle;
  status: SubscriptionStatus;
  nextBillingDate: string;
  category: { id: string } | null;
}

/** Aplica búsqueda (contiene, sin mayúsculas ni acentos) y filtros combinables (RF-06.1/2). */
export function filterSubscriptions<T extends FilterableSubscription>(
  subscriptions: readonly T[],
  filters: SubscriptionFilters,
): T[] {
  const needle = foldForSearch(normalizeSearchQuery(filters.q));
  return subscriptions.filter((subscription) => {
    if (needle !== "" && !foldForSearch(subscription.name).includes(needle)) return false;
    if (filters.category === NO_CATEGORY_VALUE && subscription.category !== null) return false;
    if (filters.category && filters.category !== NO_CATEGORY_VALUE && subscription.category?.id !== filters.category)
      return false;
    if (filters.status && subscription.status !== filters.status) return false;
    if (filters.cycle && subscription.billingCycle !== filters.cycle) return false;
    return true;
  });
}

const collator = new Intl.Collator("es", { sensitivity: "base", numeric: true });

/** Desempate estable: nombre en español (sin mayúsculas ni acentos) y después id. */
function compareByName(a: FilterableSubscription, b: FilterableSubscription): number {
  return collator.compare(a.name, b.name) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

/**
 * Ordena (RF-06.3). Por próxima renovación, las pausadas y canceladas (sin renovación,
 * RN-07) van siempre al final, en ambos sentidos. El coste mensual se compara por el
 * coste anual en céntimos (exacto, sin redondeos). Desempate por nombre y después id.
 */
export function sortSubscriptions<T extends FilterableSubscription>(
  subscriptions: readonly T[],
  sort: SubscriptionSort,
): T[] {
  const direction = sort.endsWith("-desc") ? -1 : 1;
  const compare = (a: T, b: T): number => {
    if (sort === "name-asc" || sort === "name-desc") return direction * compareByName(a, b);
    let primary = 0;
    if (sort === "amount-asc" || sort === "amount-desc") {
      primary = direction * (a.amountCents - b.amountCents);
    } else if (sort === "monthly-asc" || sort === "monthly-desc") {
      primary =
        direction * (annualCostCents(a.amountCents, a.billingCycle) - annualCostCents(b.amountCents, b.billingCycle));
    } else {
      const aActive = a.status === "active";
      const bActive = b.status === "active";
      if (aActive !== bActive) return aActive ? -1 : 1;
      if (aActive) primary = direction * compareIsoDates(a.nextBillingDate, b.nextBillingDate);
    }
    return primary || compareByName(a, b);
  };
  return [...subscriptions].sort(compare);
}

/** Filtra y ordena según los filtros. */
export function applySubscriptionFilters<T extends FilterableSubscription>(
  subscriptions: readonly T[],
  filters: SubscriptionFilters,
): T[] {
  return sortSubscriptions(filterSubscriptions(subscriptions, filters), filters.sort);
}

/** Texto del contador: "3 suscripciones", "1 suscripción" o "2 de 10 suscripciones" al filtrar. */
export function formatSubscriptionCount(visible: number, total: number): string {
  const noun = total === 1 ? "suscripción" : "suscripciones";
  return visible === total ? `${total} ${noun}` : `${visible} de ${total} ${noun}`;
}

/** Ordena categorías alfabéticamente en español (selector y filtro). */
export function sortByName<T extends { name: string }>(items: readonly T[]): T[] {
  return [...items].sort((a, b) => collator.compare(a.name, b.name));
}
