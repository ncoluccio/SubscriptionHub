/**
 * Lectura completa de una consulta de listado (H1 etapa 6).
 *
 * PostgREST corta cada respuesta en `max_rows` (1000 en `supabase/config.jsonc` y en
 * Supabase alojado) sin avisar. Para los listados que deben cubrir TODAS las filas del
 * usuario (historial y totales), se pide el número exacto de filas en la primera página
 * (`count: "exact"`) y se leen páginas consecutivas con `.range()` hasta reunirlas todas.
 * No depende del valor de `max_rows`: si el servidor devuelve menos filas de las pedidas,
 * la siguiente página empieza donde terminó la anterior.
 *
 * La consulta debe tener un orden total y determinista (p. ej. terminar en `id`) para que
 * las páginas no se solapen ni dejen huecos.
 */
import type { PostgrestError } from "@supabase/supabase-js";

/** Filas pedidas por página (como mucho, `max_rows` del servidor). */
export const PAGE_SIZE = 1000;

export interface PageResponse<TRow> {
  data: TRow[] | null;
  error: PostgrestError | null;
  count: number | null;
}

export type FetchAllResult<TRow> = { data: TRow[]; error: null } | { data: null; error: PostgrestError };

/**
 * Ejecuta `fetchPage(from, to)` (consulta con `count: "exact"`, orden total y `.range(from, to)`)
 * hasta reunir todas las filas. Devuelve el primer error que encuentre.
 */
export async function fetchAllRows<TRow>(
  fetchPage: (from: number, to: number) => PromiseLike<PageResponse<TRow>>,
  pageSize: number = PAGE_SIZE,
): Promise<FetchAllResult<TRow>> {
  const rows: TRow[] = [];
  let total: number | null = null;
  for (;;) {
    const from = rows.length;
    const { data, error, count } = await fetchPage(from, from + pageSize - 1);
    if (error) return { data: null, error };
    total ??= count;
    const page = data ?? [];
    rows.push(...page);
    // Sin recuento (no debería ocurrir con `count: "exact"`): se para en la primera página corta.
    const done = total === null ? page.length < pageSize : rows.length >= total;
    if (done || page.length === 0) return { data: rows, error: null };
  }
}
