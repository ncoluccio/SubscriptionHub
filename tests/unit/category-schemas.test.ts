import { describe, expect, it } from "vitest";

import {
  CATEGORY_FORM_FIELDS,
  CATEGORY_MESSAGES,
  CATEGORY_NAME_MAX_LENGTH,
  DELETE_CATEGORY_FIELDS,
  UPDATE_CATEGORY_FIELDS,
  categoryColorSchema,
  categoryIdSchema,
  categoryNameSchema,
  characterLength,
  createCategorySchema,
  deleteCategorySchema,
  normalizeCategoryName,
  updateCategorySchema,
} from "@/features/categories/schemas";
import { validateInput } from "@/lib/validation";

const VALID_ID = "3f2b8c1e-6d4a-4b7e-9c2f-1a2b3c4d5e6f";

describe("categoryNameSchema", () => {
  it("acepta un nombre válido", () => {
    expect(categoryNameSchema.parse("Streaming")).toBe("Streaming");
  });

  it("recorta los espacios de los extremos y conserva los interiores", () => {
    expect(categoryNameSchema.parse("  Salud y   bienestar  ")).toBe("Salud y   bienestar");
  });

  it("normaliza a NFC (dos escrituras de «Música» son el mismo nombre)", () => {
    const decomposed = "Música";
    expect(categoryNameSchema.parse(decomposed)).toBe("Música");
    expect(normalizeCategoryName(decomposed)).toBe("Música");
  });

  it.each([
    ["vacío", ""],
    ["solo espacios", "     "],
    ["solo tabuladores y saltos de línea", "\t\n "],
    ["ausente", undefined],
    ["no textual", 42],
  ])("rechaza un nombre %s con el mensaje de obligatorio", (_label, value) => {
    const result = categoryNameSchema.safeParse(value);
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe(CATEGORY_MESSAGES.nameRequired);
  });

  it("acepta exactamente 50 caracteres", () => {
    expect(categoryNameSchema.safeParse("x".repeat(CATEGORY_NAME_MAX_LENGTH)).success).toBe(true);
  });

  it("rechaza 51 caracteres con un mensaje en español", () => {
    const result = categoryNameSchema.safeParse("x".repeat(CATEGORY_NAME_MAX_LENGTH + 1));
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe("El nombre no puede superar los 50 caracteres.");
  });

  it("no cuenta los espacios de los extremos en el límite (como la check de la BD)", () => {
    expect(categoryNameSchema.safeParse(`   ${"x".repeat(50)}   `).success).toBe(true);
  });

  it("cuenta caracteres (puntos de código) como char_length de PostgreSQL", () => {
    const emoji = "🎮";
    expect(emoji.length).toBe(2);
    expect(characterLength(emoji)).toBe(1);
    expect(categoryNameSchema.safeParse(emoji.repeat(50)).success).toBe(true);
    expect(categoryNameSchema.safeParse(emoji.repeat(51)).success).toBe(false);
  });
});

describe("categoryColorSchema", () => {
  it.each(["#ef4444", "#64748b", "#3b82f6"])("acepta el color de la paleta %s", (color) => {
    expect(categoryColorSchema.parse(color)).toBe(color);
  });

  it.each([
    ["#000000", "#000000"],
    ["#A1B2C3", "#a1b2c3"],
    ["a1b2c3", "#a1b2c3"],
    ["  #FFFFFF  ", "#ffffff"],
  ])("acepta el hex personalizado %j y lo normaliza a %s", (input, expected) => {
    expect(categoryColorSchema.parse(input)).toBe(expected);
  });

  it.each(["", "   ", undefined, null, 7])("rechaza un color ausente (%j) como obligatorio", (value) => {
    const result = categoryColorSchema.safeParse(value);
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe(CATEGORY_MESSAGES.colorRequired);
  });

  it.each(["#ef444", "#ef44444", "#gggggg", "red", "#abc", "rgb(1,2,3)", "##ef4444", "#ef 444"])(
    "rechaza el color inválido %j",
    (value) => {
      const result = categoryColorSchema.safeParse(value);
      expect(result.success).toBe(false);
      expect(result.error?.issues[0]?.message).toBe(CATEGORY_MESSAGES.colorInvalid);
    },
  );

  it.each(["#94a3b8", "#94A3B8", "94a3b8"])("rechaza el gris reservado de «Sin categoría» (%s)", (value) => {
    const result = categoryColorSchema.safeParse(value);
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe(CATEGORY_MESSAGES.colorReserved);
  });
});

describe("categoryIdSchema", () => {
  it("acepta un UUID", () => {
    expect(categoryIdSchema.parse(VALID_ID)).toBe(VALID_ID);
  });

  it.each(["", "abc", "123", `${VALID_ID}x`, "3f2b8c1e6d4a4b7e9c2f1a2b3c4d5e6f", "' or 1=1 --", undefined, 5])(
    "rechaza el id no válido %j",
    (value) => {
      const result = categoryIdSchema.safeParse(value);
      expect(result.success).toBe(false);
      expect(result.error?.issues[0]?.message).toBe(CATEGORY_MESSAGES.idInvalid);
    },
  );
});

describe("esquema de creación", () => {
  it("devuelve nombre y color normalizados", () => {
    const result = validateInput(createCategorySchema, CATEGORY_FORM_FIELDS, { name: "  Viajes ", color: "#F97316" });
    expect(result).toEqual({ success: true, data: { name: "Viajes", color: "#f97316" } });
  });

  it("exige nombre y color", () => {
    const result = validateInput(createCategorySchema, CATEGORY_FORM_FIELDS, {});
    expect(result).toEqual({
      success: false,
      fieldErrors: { name: CATEGORY_MESSAGES.nameRequired, color: CATEGORY_MESSAGES.colorRequired },
    });
  });

  it("ignora user_id, id, created_at y updated_at enviados por el cliente", () => {
    const result = validateInput(createCategorySchema, CATEGORY_FORM_FIELDS, {
      name: "Viajes",
      color: "#f97316",
      user_id: VALID_ID,
      id: VALID_ID,
      created_at: "2000-01-01",
      updated_at: "2000-01-01",
    });
    expect(result).toEqual({ success: true, data: { name: "Viajes", color: "#f97316" } });
  });

  it("trata una entrada que no es un objeto como vacía", () => {
    const result = validateInput(createCategorySchema, CATEGORY_FORM_FIELDS, "name=Viajes");
    expect(result.success).toBe(false);
  });
});

describe("esquema de edición", () => {
  it("devuelve id, nombre y color normalizados", () => {
    const result = validateInput(updateCategorySchema, UPDATE_CATEGORY_FIELDS, {
      id: VALID_ID,
      name: " Música ",
      color: "#EC4899",
    });
    expect(result).toEqual({ success: true, data: { id: VALID_ID, name: "Música", color: "#ec4899" } });
  });

  it("exige un id válido además de nombre y color", () => {
    const result = validateInput(updateCategorySchema, UPDATE_CATEGORY_FIELDS, {
      id: "no-es-un-uuid",
      name: "",
      color: "azul",
    });
    expect(result).toEqual({
      success: false,
      fieldErrors: {
        id: CATEGORY_MESSAGES.idInvalid,
        name: CATEGORY_MESSAGES.nameRequired,
        color: CATEGORY_MESSAGES.colorInvalid,
      },
    });
  });

  it("no acepta cambiar user_id ni created_at (campos ignorados)", () => {
    const result = validateInput(updateCategorySchema, UPDATE_CATEGORY_FIELDS, {
      id: VALID_ID,
      name: "Música",
      color: "#ec4899",
      user_id: "00000000-0000-4000-8000-000000000000",
      created_at: "2000-01-01",
    });
    expect(result.success && Object.keys(result.data)).toEqual(["id", "name", "color"]);
  });
});

describe("esquema de eliminación", () => {
  it("acepta un UUID", () => {
    expect(validateInput(deleteCategorySchema, DELETE_CATEGORY_FIELDS, { id: VALID_ID })).toEqual({
      success: true,
      data: { id: VALID_ID },
    });
  });

  it("rechaza un id no válido", () => {
    expect(validateInput(deleteCategorySchema, DELETE_CATEGORY_FIELDS, { id: "1" })).toEqual({
      success: false,
      fieldErrors: { id: CATEGORY_MESSAGES.idInvalid },
    });
  });
});

describe("mensajes", () => {
  it("están en español", () => {
    for (const message of Object.values(CATEGORY_MESSAGES)) {
      expect(message).toMatch(/[a-záéíóúñ]/i);
      expect(message).not.toMatch(/\b(the|must|invalid|required|string)\b/i);
    }
  });
});
