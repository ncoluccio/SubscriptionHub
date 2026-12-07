import { describe, expect, it } from "vitest";

import {
  CATEGORY_COLORS,
  DEFAULT_CATEGORY_COLOR,
  UNCATEGORIZED_COLOR,
  getColorLabel,
  isPaletteColor,
  normalizeHexColor,
} from "@/features/categories/colors";

describe("paleta de colores (RF-02.6)", () => {
  it("tiene los 9 colores con nombre en español", () => {
    expect(CATEGORY_COLORS.map((color) => color.name)).toEqual([
      "Rojo",
      "Naranja",
      "Amarillo",
      "Verde",
      "Turquesa",
      "Azul",
      "Violeta",
      "Rosa",
      "Gris",
    ]);
  });

  it("usa hex de 6 dígitos en minúsculas, sin repetir", () => {
    const values = CATEGORY_COLORS.map((color) => color.value);
    for (const value of values) expect(value).toMatch(/^#[0-9a-f]{6}$/);
    expect(new Set(values).size).toBe(values.length);
  });

  it("el gris de la paleta es distinto del gris reservado de «Sin categoría»", () => {
    expect(isPaletteColor(UNCATEGORIZED_COLOR)).toBe(false);
    expect(CATEGORY_COLORS.find((color) => color.name === "Gris")?.value).toBe("#64748b");
  });

  it("el color por defecto pertenece a la paleta", () => {
    expect(isPaletteColor(DEFAULT_CATEGORY_COLOR)).toBe(true);
  });
});

describe("normalizeHexColor", () => {
  it.each([
    ["#ef4444", "#ef4444"],
    ["#EF4444", "#ef4444"],
    ["ef4444", "#ef4444"],
    [" #Ef4444 ", "#ef4444"],
  ])("normaliza %j a %s", (input, expected) => {
    expect(normalizeHexColor(input)).toBe(expected);
  });

  it.each(["", "#", "#fff", "#ef444", "#ef44444", "#gggggg", "red", "##ef4444"])("devuelve null para %j", (input) => {
    expect(normalizeHexColor(input)).toBeNull();
  });
});

describe("getColorLabel", () => {
  it("devuelve el nombre del color de la paleta", () => {
    expect(getColorLabel("#3b82f6")).toBe("Azul");
  });

  it("identifica un color personalizado con su código", () => {
    expect(getColorLabel("#123456")).toBe("Personalizado (#123456)");
  });
});
