import { describe, expect, it } from "vitest";

import {
  CATEGORIES_PATH,
  SEARCH_MAX_LENGTH,
  buildCategoriesHref,
  categoryNameKey,
  filterCategoriesByName,
  foldForSearch,
  formatCategoryCount,
  formatLinkedSubscriptions,
  formatSubscriptionCount,
  isCategoryNameTaken,
  normalizeSearchQuery,
  sortCategoriesByName,
} from "@/features/categories/filters";

const categories = [
  { id: "1", name: "Software" },
  { id: "2", name: "música" },
  { id: "3", name: "Educación" },
  { id: "4", name: "Almacenamiento" },
  { id: "5", name: "Ñu" },
  { id: "6", name: "Nube" },
  { id: "7", name: "entretenimiento" },
];

describe("sortCategoriesByName", () => {
  it("ordena alfabéticamente en español sin distinguir mayúsculas ni acentos", () => {
    expect(sortCategoriesByName(categories).map((category) => category.name)).toEqual([
      "Almacenamiento",
      "Educación",
      "entretenimiento",
      "música",
      "Nube",
      "Ñu",
      "Software",
    ]);
  });

  it("no modifica el array original", () => {
    const copy = [...categories];
    sortCategoriesByName(categories);
    expect(categories).toEqual(copy);
  });

  it("ordena los números de forma natural", () => {
    const names = sortCategoriesByName([{ name: "Plan 10" }, { name: "Plan 2" }]).map((category) => category.name);
    expect(names).toEqual(["Plan 2", "Plan 10"]);
  });
});

describe("filterCategoriesByName", () => {
  it("devuelve todas con una búsqueda vacía o de espacios", () => {
    expect(filterCategoriesByName(categories, "")).toHaveLength(categories.length);
    expect(filterCategoriesByName(categories, "   ")).toHaveLength(categories.length);
  });

  it("busca por contenido sin distinguir mayúsculas ni acentos", () => {
    expect(filterCategoriesByName(categories, "MUSICA").map((category) => category.id)).toEqual(["2"]);
    expect(filterCategoriesByName(categories, "educacion").map((category) => category.id)).toEqual(["3"]);
    expect(filterCategoriesByName(categories, "ware").map((category) => category.id)).toEqual(["1"]);
  });

  it("no encuentra coincidencias para un texto ausente", () => {
    expect(filterCategoriesByName(categories, "zzz")).toEqual([]);
  });

  it("pliega los acentos para comparar", () => {
    expect(foldForSearch("ÁÉÍÓÚ Ü")).toBe("aeiou u");
  });
});

describe("normalizeSearchQuery", () => {
  it.each([
    [undefined, ""],
    [null, ""],
    ["  netflix  ", "netflix"],
    [["primero", "segundo"], "primero"],
    [[], ""],
  ])("normaliza %j a %j", (input, expected) => {
    expect(normalizeSearchQuery(input)).toBe(expected);
  });

  it(`recorta a ${SEARCH_MAX_LENGTH} caracteres`, () => {
    expect(normalizeSearchQuery("x".repeat(500))).toHaveLength(SEARCH_MAX_LENGTH);
  });
});

describe("buildCategoriesHref", () => {
  it("sin búsqueda devuelve la ruta sin parámetros", () => {
    expect(buildCategoriesHref("  ")).toBe(CATEGORIES_PATH);
  });

  it("codifica la búsqueda en ?q=", () => {
    expect(buildCategoriesHref("salud & bienestar")).toBe("/categories?q=salud+%26+bienestar");
  });
});

describe("isCategoryNameTaken", () => {
  it("detecta un nombre de otra categoría sin distinguir mayúsculas", () => {
    expect(isCategoryNameTaken(categories, "SOFTWARE")).toBe(true);
    expect(isCategoryNameTaken(categories, "  Música  ")).toBe(true);
  });

  it("permite conservar el nombre propio o cambiar solo sus mayúsculas al editar", () => {
    expect(isCategoryNameTaken(categories, "Software", "1")).toBe(false);
    expect(isCategoryNameTaken(categories, "SOFTWARE", "1")).toBe(false);
  });

  it("rechaza al editar el nombre de otra categoría", () => {
    expect(isCategoryNameTaken(categories, "educación", "1")).toBe(true);
  });

  it("no marca nombres nuevos ni vacíos", () => {
    expect(isCategoryNameTaken(categories, "Viajes")).toBe(false);
    expect(isCategoryNameTaken(categories, "   ")).toBe(false);
  });

  it("la clave equivale a lower(trim(name)) en NFC", () => {
    expect(categoryNameKey("  MúSICA ")).toBe("música");
  });
});

describe("textos de contadores", () => {
  it.each([
    [0, 0, "0 categorías"],
    [1, 1, "1 categoría"],
    [10, 10, "10 categorías"],
    [2, 10, "2 de 10 categorías"],
    [0, 1, "0 de 1 categoría"],
  ])("formatCategoryCount(%i, %i) = %s", (visible, total, expected) => {
    expect(formatCategoryCount(visible, total)).toBe(expected);
  });

  it.each([
    [0, "Sin suscripciones"],
    [1, "1 suscripción"],
    [3, "3 suscripciones"],
  ])("formatSubscriptionCount(%i) = %s", (count, expected) => {
    expect(formatSubscriptionCount(count)).toBe(expected);
  });

  it.each([
    [1, "1 suscripción vinculada"],
    [2, "2 suscripciones vinculadas"],
  ])("formatLinkedSubscriptions(%i) = %s", (count, expected) => {
    expect(formatLinkedSubscriptions(count)).toBe(expected);
  });
});
