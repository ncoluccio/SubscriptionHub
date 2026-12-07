import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { CATEGORY_COLORS, isPaletteColor } from "@/features/categories/colors";
import { DEFAULT_CATEGORIES } from "@/features/categories/defaults";
import { categoryNameKey } from "@/features/categories/filters";
import { CATEGORY_FORM_FIELDS, createCategorySchema } from "@/features/categories/schemas";
import { validateInput } from "@/lib/validation";

const MIGRATIONS_DIR = path.resolve(__dirname, "../../supabase/migrations");
const MIGRATION = readdirSync(MIGRATIONS_DIR).find((file) => file.endsWith("_default_categories.sql"));

/** Pares (nombre, color) del VALUES de la función que usa el trigger. */
function readMigrationDefaults(): { name: string; color: string }[] {
  if (!MIGRATION) throw new Error("No existe la migración de categorías predeterminadas");
  const sql = readFileSync(path.join(MIGRATIONS_DIR, MIGRATION), "utf8");
  const body = sql.slice(sql.indexOf("create function private.create_default_categories"));
  const values = body.slice(body.indexOf("values"), body.indexOf(") as d (name, color)"));
  return [...values.matchAll(/\('([^']+)', '(#[0-9a-f]{6})'\)/g)].map(([, name, color]) => ({
    name: name ?? "",
    color: color ?? "",
  }));
}

describe("categorías predeterminadas (D16)", () => {
  it("son las 10 pedidas, en este orden", () => {
    expect(DEFAULT_CATEGORIES.map((category) => category.name)).toEqual([
      "Entretenimiento",
      "Música",
      "Inteligencia artificial",
      "Productividad",
      "Software",
      "Educación",
      "Almacenamiento",
      "Gaming",
      "Salud y bienestar",
      "Otros",
    ]);
  });

  it("no repiten nombre sin distinguir mayúsculas (índice único de la BD)", () => {
    const keys = DEFAULT_CATEGORIES.map((category) => categoryNameKey(category.name));
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("usan colores de la paleta", () => {
    for (const category of DEFAULT_CATEGORIES) expect(isPaletteColor(category.color)).toBe(true);
    expect(CATEGORY_COLORS.length).toBe(9);
  });

  it("cumplen el esquema de categorías (nombre y color válidos)", () => {
    for (const category of DEFAULT_CATEGORIES) {
      const result = validateInput(createCategorySchema, CATEGORY_FORM_FIELDS, category);
      expect(result).toEqual({ success: true, data: category });
    }
  });

  it("coinciden con las que inserta la migración del trigger", () => {
    expect(readMigrationDefaults()).toEqual(DEFAULT_CATEGORIES.map(({ name, color }) => ({ name, color })));
  });
});
