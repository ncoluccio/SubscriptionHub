/**
 * Lecturas de categorías (capa de acceso a datos, solo servidor: Server Components).
 *
 * Usa el cliente de servidor con la sesión del usuario (clave publicable): RLS limita
 * las filas a las del usuario y, además, se filtra por su `user_id` verificado en el
 * servidor (defensa en profundidad y uso del índice). El número de suscripciones de
 * cada categoría se obtiene en la MISMA consulta con la relación embebida
 * `subscriptions(count)` de PostgREST (agregado por categoría en una sola petición,
 * sin N+1), que también pasa por RLS.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

import { fetchAllRows, keysetFilter, type FetchPage } from "@/lib/supabase/fetch-all";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database";

import { getCategoryErrorMessage } from "./errors";
import { sortCategoriesByName } from "./filters";
import type { CategoryListItem } from "./types";

export type QueryResult<TData> = { ok: true; data: TData } | { ok: false; error: string };

type CategoryRow = { id: string; name: string; color: string; subscriptions: { count: number }[] };

/**
 * Página del listado de categorías para `fetchAllRows`: orden total `name, id` y, tras la
 * primera página, solo las categorías POSTERIORES a la última leída en ese orden (keyset,
 * issue #24). El nombre va entre comillas en el filtro (`keysetFilter`), así que admite
 * comas, paréntesis, puntos o comillas. Exportada para los tests de integración.
 */
export function categoriesPage(supabase: SupabaseClient<Database>, userId: string): FetchPage<CategoryRow> {
  return (after, pageSize) => {
    const query = supabase
      .from("categories")
      .select("id, name, color, subscriptions(count)", { count: "exact" })
      .eq("user_id", userId);
    const filtered = after
      ? query.or(
          keysetFilter([
            { column: "name", ascending: true, value: after.name },
            { column: "id", ascending: true, value: after.id },
          ]),
        )
      : query;
    return filtered.order("name", { ascending: true }).order("id", { ascending: true }).limit(pageSize);
  };
}

/** Categorías del usuario, ordenadas alfabéticamente, con su número de suscripciones. */
export async function listCategories(userId: string): Promise<QueryResult<CategoryListItem[]>> {
  const supabase = await createClient();
  // Listado completo (H1 etapa 6): paginado por encima de `max_rows` por clave (issue #24).
  const { data, error } = await fetchAllRows(categoriesPage(supabase, userId));

  if (error) return { ok: false, error: getCategoryErrorMessage(error, "list").message };

  const categories = data.map((row) => ({
    id: row.id,
    name: row.name,
    color: row.color,
    subscriptionCount: row.subscriptions[0]?.count ?? 0,
  }));
  // Orden alfabético en español (sin distinguir mayúsculas ni acentos), igual en
  // servidor y cliente; el `order` de la consulta depende de la collation de la BD.
  return { ok: true, data: sortCategoriesByName(categories) };
}
