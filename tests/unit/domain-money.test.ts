import { describe, expect, it } from "vitest";

import {
  MAX_AMOUNT_CENTS,
  formatAmountInput,
  formatEUR,
  fromCents,
  parseEuroAmount,
  toCents,
} from "@/lib/domain/money";

/** Intl usa espacios de no separación; se normalizan para comparar. */
function plain(value: string): string {
  return value.replace(/[  ]/g, " ");
}

describe("parseEuroAmount", () => {
  it.each([
    ["12,99", 1299],
    ["12.99", 1299],
    ["12,9", 1290],
    ["12.5", 1250],
    ["7", 700],
    ["  7,50  ", 750],
    ["0,01", 1],
    ["0.10", 10],
    ["99999,99", 9_999_999],
    ["99999", 9_999_900],
    ["00012,30", 1230],
  ])("convierte %j en %i céntimos", (input, cents) => {
    expect(parseEuroAmount(input)).toEqual({ ok: true, cents });
  });

  it.each(["", "   "])("rechaza un importe vacío (%j)", (input) => {
    expect(parseEuroAmount(input)).toEqual({ ok: false, error: "empty" });
  });

  it.each(["0", "0,00", "0.0", "00"])("rechaza el importe cero %j", (input) => {
    expect(parseEuroAmount(input)).toEqual({ ok: false, error: "zero" });
  });

  it.each([
    "-5",
    "1.234,56",
    "1,234.56",
    "1 234",
    "12,999",
    "1e3",
    "NaN",
    "Infinity",
    "abc",
    "12,",
    ",50",
    "100000",
    "12€",
    "+5",
  ])("rechaza el formato %j", (input) => {
    expect(parseEuroAmount(input)).toEqual({ ok: false, error: "format" });
  });

  it("acepta 1,234 y 1.234 como importes con 3 decimales: se rechazan (ambiguos)", () => {
    expect(parseEuroAmount("1,234").ok).toBe(false);
    expect(parseEuroAmount("1.234").ok).toBe(false);
  });

  it("el máximo es 99.999,99 €", () => {
    expect(MAX_AMOUNT_CENTS).toBe(9_999_999);
  });
});

describe("toCents / fromCents", () => {
  it.each([
    [19.99, 1999],
    [0.01, 1],
    [0.1 + 0.2, 30],
    [99999.99, 9_999_999],
    [1.15, 115],
    [10, 1000],
  ])("%d € son %i céntimos", (amount, cents) => {
    expect(toCents(amount)).toBe(cents);
  });

  it("rechaza importes no finitos", () => {
    expect(() => toCents(Number.NaN)).toThrow(RangeError);
    expect(() => toCents(Number.POSITIVE_INFINITY)).toThrow(RangeError);
  });

  it("vuelve a euros con 2 decimales exactos para la BD", () => {
    expect(fromCents(1999)).toBe(19.99);
    expect(String(fromCents(9_999_999))).toBe("99999.99");
    expect(fromCents(1)).toBe(0.01);
  });

  it("solo acepta céntimos enteros", () => {
    expect(() => fromCents(1.5)).toThrow(RangeError);
  });

  it("ida y vuelta sin pérdidas para todos los céntimos de 0 a 100 €", () => {
    for (let cents = 1; cents <= 10_000; cents += 1) {
      expect(toCents(fromCents(cents))).toBe(cents);
    }
  });
});

describe("formatEUR (es-ES)", () => {
  it.each([
    [1299, "12,99 €"],
    [0, "0,00 €"],
    [5, "0,05 €"],
    [100, "1,00 €"],
    // es-ES no agrupa los miles en cantidades de 4 cifras (regla de CLDR).
    [123_456, "1234,56 €"],
    [1_234_567, "12.345,67 €"],
    [9_999_999, "99.999,99 €"],
  ])("%i céntimos → %s", (cents, expected) => {
    expect(plain(formatEUR(cents))).toBe(expected);
  });
});

describe("formatAmountInput", () => {
  it.each([
    [1299, "12,99"],
    [1250, "12,50"],
    [5, "0,05"],
    [9_999_999, "99999,99"],
  ])("%i céntimos → %j", (cents, expected) => {
    expect(formatAmountInput(cents)).toBe(expected);
  });

  it("el texto editable vuelve a los mismos céntimos", () => {
    expect(parseEuroAmount(formatAmountInput(1999))).toEqual({ ok: true, cents: 1999 });
  });
});
