import { describe, expect, it } from "vitest";
import { z } from "zod";

import { isRecord, validateInput } from "@/lib/validation";

const schema = z.object({ a: z.string().min(1, "A obligatorio"), b: z.string().min(1, "B obligatorio") });
const FIELDS = ["a", "b"] as const;

describe("validateInput", () => {
  it("devuelve los datos válidos y solo los campos indicados", () => {
    expect(validateInput(schema, FIELDS, { a: "1", b: "2", c: "3" })).toEqual({
      success: true,
      data: { a: "1", b: "2" },
    });
  });

  it("devuelve el primer error de cada campo", () => {
    expect(validateInput(schema, FIELDS, { a: "" })).toEqual({
      success: false,
      fieldErrors: { a: "A obligatorio", b: "Invalid input: expected string, received undefined" },
    });
  });

  it.each([null, undefined, "texto", 42, ["a", "b"]])("trata la entrada %j como un objeto vacío", (input) => {
    const result = validateInput(schema, FIELDS, input);
    expect(result.success).toBe(false);
  });

  it("ignora los errores de rutas que no son campos del formulario", () => {
    const refined = z.object({ a: z.string() }).superRefine((_value, ctx) => {
      ctx.addIssue({ code: "custom", path: ["otro"], message: "x" });
    });
    expect(validateInput(refined, ["a"] as const, { a: "1" })).toEqual({ success: false, fieldErrors: {} });
  });
});

describe("isRecord", () => {
  it.each([
    [{}, true],
    [{ a: 1 }, true],
    [null, false],
    [[], false],
    ["x", false],
  ])("isRecord(%j) = %s", (value, expected) => {
    expect(isRecord(value)).toBe(expected);
  });
});
