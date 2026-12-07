/** Tipos de categorías compartidos por la capa de datos, las acciones y la interfaz. */

/** Categoría del listado con el número de suscripciones vinculadas. */
export interface CategoryListItem {
  id: string;
  name: string;
  color: string;
  subscriptionCount: number;
}

/** Datos de una categoría devueltos por las mutaciones. */
export interface CategorySummary {
  id: string;
  name: string;
  color: string;
}
