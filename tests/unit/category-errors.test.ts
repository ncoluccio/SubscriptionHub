import { describe, expect, it } from "vitest";

import { CATEGORY_ERROR_MESSAGES, getCategoryErrorMessage } from "@/features/categories/errors";

describe("getCategoryErrorMessage", () => {
  it.each(["create", "update"] as const)("traduce 23505 al %s como nombre duplicado del campo name", (operation) => {
    expect(getCategoryErrorMessage({ code: "23505" }, operation)).toEqual({
      message: CATEGORY_ERROR_MESSAGES.duplicate,
      field: "name",
    });
  });

  it("traduce 23503 al eliminar como categoría en uso", () => {
    expect(getCategoryErrorMessage({ code: "23503" }, "delete")).toEqual({ message: CATEGORY_ERROR_MESSAGES.inUse });
    expect(CATEGORY_ERROR_MESSAGES.inUse).toContain("suscripciones vinculadas");
    expect(CATEGORY_ERROR_MESSAGES.inUse).toContain("Sin categoría");
  });

  it.each(["23514", "23502", "22001", "22P02"])("traduce %s como datos no válidos", (code) => {
    expect(getCategoryErrorMessage({ code }, "create")).toEqual({ message: CATEGORY_ERROR_MESSAGES.invalidData });
    expect(getCategoryErrorMessage({ code }, "update")).toEqual({ message: CATEGORY_ERROR_MESSAGES.invalidData });
  });

  it("traduce 42501 (RLS o privilegios) como falta de permiso", () => {
    expect(getCategoryErrorMessage({ code: "42501" }, "update")).toEqual({
      message: CATEGORY_ERROR_MESSAGES.forbidden,
    });
  });

  it.each(["PGRST301", "PGRST302", "PGRST303"])("traduce el error de JWT %s como sesión caducada", (code) => {
    expect(getCategoryErrorMessage({ code }, "list")).toEqual({ message: CATEGORY_ERROR_MESSAGES.sessionExpired });
  });

  it.each([
    ["list", CATEGORY_ERROR_MESSAGES.loadFailed],
    ["create", CATEGORY_ERROR_MESSAGES.createFailed],
    ["update", CATEGORY_ERROR_MESSAGES.updateFailed],
    ["delete", CATEGORY_ERROR_MESSAGES.deleteFailed],
  ] as const)("usa un mensaje genérico para errores desconocidos al %s", (operation, expected) => {
    expect(getCategoryErrorMessage({ code: "XX000" }, operation)).toEqual({ message: expected });
    expect(getCategoryErrorMessage(null, operation)).toEqual({ message: expected });
    expect(getCategoryErrorMessage({ code: null }, operation)).toEqual({ message: expected });
  });

  it("no trata 23505 al eliminar ni 23503 al crear como sus casos específicos", () => {
    expect(getCategoryErrorMessage({ code: "23505" }, "delete")).toEqual({
      message: CATEGORY_ERROR_MESSAGES.deleteFailed,
    });
    expect(getCategoryErrorMessage({ code: "23503" }, "create")).toEqual({
      message: CATEGORY_ERROR_MESSAGES.createFailed,
    });
  });

  it("no considera datos no válidos los errores de lectura", () => {
    expect(getCategoryErrorMessage({ code: "22P02" }, "list")).toEqual({ message: CATEGORY_ERROR_MESSAGES.loadFailed });
  });

  it("nunca devuelve el texto interno del error", () => {
    const internal = {
      code: "23505",
      message: 'duplicate key value violates unique constraint "categories_user_id_lower_name_key"',
      details: "Key (user_id, lower(name))=(…) already exists.",
    };
    const { message } = getCategoryErrorMessage(internal, "create");
    expect(message).not.toContain("duplicate");
    expect(message).not.toContain("categories_user_id_lower_name_key");
    for (const text of Object.values(CATEGORY_ERROR_MESSAGES)) {
      expect(text).not.toMatch(/constraint|violates|PGRST|\d{5}/);
    }
  });
});
