/**
 * Búsqueda, orden, contadores y comprobación de nombres del listado de categorías.
 * Módulo puro: sin React, Next ni Supabase.
 */

/** Ruta del listado de categorías. */
export const CATEGORIES_PATH = "/categories";
/** Parámetro de la URL con el texto de búsqueda (compartible y recargable, como RF-06.4). */
export const SEARCH_PARAM = "q";
/** Longitud máxima del texto de búsqueda que se conserva. */
export const SEARCH_MAX_LENGTH = 100;

const collator = new Intl.Collator("es", { sensitivity: "base", numeric: true });

/**
 * Normaliza el texto de búsqueda que llega de la URL (texto, varios valores o
 * ausente): primer valor, sin espacios en los extremos y como mucho 100 caracteres.
 */
export function normalizeSearchQuery(value: string | readonly string[] | null | undefined): string {
  const raw = typeof value === "string" ? value : (value?.[0] ?? "");
  return Array.from(raw.trim()).slice(0, SEARCH_MAX_LENGTH).join("").trim();
}

/** Texto comparable sin distinguir mayúsculas ni acentos ("Música" ≡ "musica"). */
export function foldForSearch(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLocaleLowerCase("es");
}

/** Ordena por nombre alfabéticamente en español (sin distinguir mayúsculas ni acentos). */
export function sortCategoriesByName<T extends { name: string }>(categories: readonly T[]): T[] {
  return [...categories].sort((a, b) => collator.compare(a.name, b.name));
}

/** Filtra por nombre (contiene el texto, sin distinguir mayúsculas ni acentos). */
export function filterCategoriesByName<T extends { name: string }>(categories: readonly T[], query: string): T[] {
  const needle = foldForSearch(query.trim());
  if (needle === "") return [...categories];
  return categories.filter((category) => foldForSearch(category.name).includes(needle));
}

/** URL del listado con la búsqueda (sin parámetro si está vacía). */
export function buildCategoriesHref(query: string): string {
  const normalized = normalizeSearchQuery(query);
  if (normalized === "") return CATEGORIES_PATH;
  return `${CATEGORIES_PATH}?${new URLSearchParams({ [SEARCH_PARAM]: normalized }).toString()}`;
}

/** Clave de unicidad de un nombre, como el índice `(user_id, lower(name))` de la BD. */
export function categoryNameKey(name: string): string {
  return name.normalize("NFC").trim().toLowerCase();
}

/**
 * `true` si otra categoría del usuario ya usa ese nombre sin distinguir mayúsculas.
 * `excludeId` es la categoría que se edita (puede conservar su nombre o cambiar solo
 * mayúsculas/minúsculas). Es una ayuda de la interfaz: la BD es la última barrera.
 */
export function isCategoryNameTaken(
  categories: readonly { id: string; name: string }[],
  name: string,
  excludeId?: string,
): boolean {
  const key = categoryNameKey(name);
  if (key === "") return false;
  return categories.some((category) => category.id !== excludeId && categoryNameKey(category.name) === key);
}

/** Texto del contador: "3 categorías", "1 categoría" o "2 de 10 categorías" al filtrar. */
export function formatCategoryCount(visible: number, total: number): string {
  const noun = total === 1 ? "categoría" : "categorías";
  return visible === total ? `${total} ${noun}` : `${visible} de ${total} ${noun}`;
}

/** Texto del número de suscripciones vinculadas. */
export function formatSubscriptionCount(count: number): string {
  if (count === 0) return "Sin suscripciones";
  return count === 1 ? "1 suscripción" : `${count} suscripciones`;
}

/** "1 suscripción vinculada" o "N suscripciones vinculadas" (mensaje de categoría en uso). */
export function formatLinkedSubscriptions(count: number): string {
  return count === 1 ? "1 suscripción vinculada" : `${count} suscripciones vinculadas`;
}
