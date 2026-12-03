/**
 * Categorías predeterminadas que recibe cada cuenta nueva (D16, ARCHITECTURE §9.6).
 *
 * Las crea en la base de datos el trigger `on_auth_user_created_default_categories`
 * (migración `supabase/migrations/20261202120000_default_categories.sql`) al insertar
 * la cuenta en `auth.users`; esta constante es la referencia legible y tipada de esa
 * lista. `tests/unit/category-defaults.test.ts` comprueba que ambas coinciden y que
 * cada entrada cumple el esquema de categorías. Módulo puro.
 */
import type { CategoryColorOption } from "./colors";

export interface DefaultCategory {
  name: string;
  color: CategoryColorOption["value"];
}

export const DEFAULT_CATEGORIES = [
  { name: "Entretenimiento", color: "#ef4444" },
  { name: "Música", color: "#ec4899" },
  { name: "Inteligencia artificial", color: "#8b5cf6" },
  { name: "Productividad", color: "#3b82f6" },
  { name: "Software", color: "#14b8a6" },
  { name: "Educación", color: "#eab308" },
  { name: "Almacenamiento", color: "#64748b" },
  { name: "Gaming", color: "#f97316" },
  { name: "Salud y bienestar", color: "#22c55e" },
  { name: "Otros", color: "#64748b" },
] as const satisfies readonly DefaultCategory[];
