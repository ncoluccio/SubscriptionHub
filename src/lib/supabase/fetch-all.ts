/**
 * Lectura completa de una consulta de listado (H1 etapa 6; issue #24).
 *
 * PostgREST corta cada respuesta en `max_rows` (1000 en `supabase/config.jsonc` y en
 * Supabase alojado) sin avisar. Para los listados que deben cubrir TODAS las filas del
 * usuario (historial y totales) se leen páginas consecutivas hasta reunirlas todas.
 *
 * Paginación por clave (keyset), no por desplazamiento: cada página es una petición
 * independiente (sin instantánea común), así que con `.range()` una fila insertada entre dos
 * páginas desplazaba las siguientes (fila duplicada y contada dos veces en los totales) y
 * una borrada hacía saltar otra (issue #24). Ahora cada página continúa **desde la última
 * fila leída** según el orden total de la consulta (`keysetFilter`), y pide el recuento
 * exacto de las filas que quedan desde ahí (`count: "exact"` con el mismo filtro): la lectura
 * termina cuando una página trae todas las que quedaban. Así:
 * - una fila insertada o borrada entre páginas no desplaza las demás: ninguna fila que
 *   exista durante toda la lectura se repite ni se salta (una insertada «por delante» de la
 *   última leída no se ve; una «por detrás», sí, una vez);
 * - no depende de `max_rows`: si el servidor devuelve menos filas de las pedidas, la
 *   siguiente página sigue desde la última recibida;
 * - con hasta `PAGE_SIZE` filas sigue siendo una sola petición.
 * Además, como defensa, se descartan las filas con un `id` ya leído.
 */
import type { PostgrestError } from "@supabase/supabase-js";

/** Filas pedidas por página (como mucho, `max_rows` del servidor). */
export const PAGE_SIZE = 1000;

export interface PageResponse<TRow> {
  data: TRow[] | null;
  error: PostgrestError | null;
  /** Filas que cumplen la consulta de ESTA página (desde la última leída), `count: "exact"`. */
  count: number | null;
}

export type FetchAllResult<TRow> = { data: TRow[]; error: null } | { data: null; error: PostgrestError };

/**
 * Pide una página: la consulta con orden total, `count: "exact"`, `.limit(pageSize)` y, si
 * `after` no es `null`, el filtro de `keysetFilter` para continuar tras esa fila.
 */
export type FetchPage<TRow> = (after: TRow | null, pageSize: number) => PromiseLike<PageResponse<TRow>>;

/**
 * Ejecuta `fetchPage` (primera página con `after = null`; las siguientes con la última fila
 * leída) hasta reunir todas las filas. Devuelve el primer error que encuentre.
 */
export async function fetchAllRows<TRow extends { id: string }>(
  fetchPage: FetchPage<TRow>,
  pageSize: number = PAGE_SIZE,
): Promise<FetchAllResult<TRow>> {
  const rows: TRow[] = [];
  const seen = new Set<string>();
  let after: TRow | null = null;
  for (;;) {
    const { data, error, count } = await fetchPage(after, pageSize);
    if (error) return { data: null, error };
    const page = data ?? [];
    let added = 0;
    for (const row of page) {
      if (seen.has(row.id)) continue;
      seen.add(row.id);
      rows.push(row);
      added += 1;
    }
    // Con recuento: la página trae todas las que quedaban. Sin él (no debería ocurrir con
    // `count: "exact"`): se para en la primera página incompleta. Una página vacía o sin
    // filas nuevas (filtro de continuación incorrecto) también termina, para no iterar sin fin.
    const done = count === null ? page.length < pageSize : page.length >= count;
    if (done || added === 0) return { data: rows, error: null };
    after = page[page.length - 1] ?? null;
  }
}

/** Columna del orden total de una consulta y valor de la última fila leída. */
export interface KeysetColumn {
  column: string;
  ascending: boolean;
  /** Valor de la fila (fecha, marca de tiempo, uuid…); no puede ser `null`. */
  value: string;
}

/** Valor entre comillas dobles para un filtro lógico de PostgREST (escapa `\` y `"`). */
function quoteFilterValue(value: string): string {
  return `"${value.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
}

/**
 * Filtro `or(...)` de PostgREST para las filas POSTERIORES a la última leída en el orden
 * `columns` (comparación de tuplas, que PostgREST no tiene, desarrollada término a término):
 * `(c1, c2, c3) > (v1, v2, v3)` ⇔ `c1 > v1 ∨ (c1 = v1 ∧ c2 > v2) ∨ (c1 = v1 ∧ c2 = v2 ∧ c3 > v3)`,
 * con `<` en las columnas descendentes. Así los empates en las primeras columnas (misma fecha
 * de pago, mismo `created_at`) se resuelven con las siguientes. La última columna debe ser
 * única (`id`) para que el orden sea total. Las columnas no pueden ser nulas. Se usa con
 * `.or(keysetFilter(...))`.
 */
export function keysetFilter(columns: readonly KeysetColumn[]): string {
  if (columns.length === 0) throw new Error("keysetFilter necesita al menos una columna");
  const terms = columns.map((current, index) => {
    const equalities = columns.slice(0, index).map(({ column, value }) => `${column}.eq.${quoteFilterValue(value)}`);
    const strict = `${current.column}.${current.ascending ? "gt" : "lt"}.${quoteFilterValue(current.value)}`;
    return equalities.length === 0 ? strict : `and(${[...equalities, strict].join(",")})`;
  });
  return terms.join(",");
}
