/**
 * Colores de las categorías (RF-02.6). Módulo puro: sin React, Next ni Supabase.
 *
 * - Paleta predefinida de 9 colores, cada uno con un nombre en español (el color nunca
 *   es el único identificador: la interfaz muestra siempre el nombre de la categoría y
 *   cada opción del selector tiene nombre accesible).
 * - Color personalizado: cualquier hex de 6 dígitos (la BD exige `^#[0-9a-f]{6}$`); se
 *   acepta con o sin `#` y en mayúsculas, y se guarda normalizado en minúsculas.
 * - El gris de "Sin categoría" (`#94a3b8`) está reservado y no se puede elegir.
 */

export interface CategoryColorOption {
  /** Hex normalizado (`#rrggbb`, minúsculas). */
  value: string;
  /** Nombre en español (nombre accesible de la opción). */
  name: string;
}

export const CATEGORY_COLORS = [
  { value: "#ef4444", name: "Rojo" },
  { value: "#f97316", name: "Naranja" },
  { value: "#eab308", name: "Amarillo" },
  { value: "#22c55e", name: "Verde" },
  { value: "#14b8a6", name: "Turquesa" },
  { value: "#3b82f6", name: "Azul" },
  { value: "#8b5cf6", name: "Violeta" },
  { value: "#ec4899", name: "Rosa" },
  { value: "#64748b", name: "Gris" },
] as const satisfies readonly CategoryColorOption[];

/** Gris reservado para "Sin categoría" (`category_id = null`); no seleccionable. */
export const UNCATEGORIZED_COLOR = "#94a3b8";

/** Color preseleccionado al crear una categoría. */
export const DEFAULT_CATEGORY_COLOR = "#3b82f6";

const HEX_COLOR = /^#[0-9a-f]{6}$/;

/**
 * Normaliza un color hexadecimal escrito por el usuario: recorta espacios, añade `#`
 * si falta y lo pasa a minúsculas. Devuelve `null` si no es un hex de 6 dígitos.
 */
export function normalizeHexColor(value: string): string | null {
  const trimmed = value.trim().toLowerCase();
  const withHash = trimmed.startsWith("#") ? trimmed : `#${trimmed}`;
  return HEX_COLOR.test(withHash) ? withHash : null;
}

/** `true` si el color (ya normalizado) es uno de la paleta predefinida. */
export function isPaletteColor(color: string): boolean {
  return CATEGORY_COLORS.some((option) => option.value === color);
}

/** Nombre en español de un color: el de la paleta o "Personalizado (#rrggbb)". */
export function getColorLabel(color: string): string {
  const option = CATEGORY_COLORS.find((candidate) => candidate.value === color);
  return option ? option.name : `Personalizado (${color})`;
}
