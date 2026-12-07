/**
 * Tests de Testing (etapa 5, iteración 1): comprobaciones exhaustivas del dominio de
 * suscripciones contra implementaciones de referencia ingenuas (fuerza bruta), para
 * detectar errores de fin de mes, bisiestos, redondeo y formatos de importe que los
 * ejemplos sueltos no cubren.
 */
import { describe, expect, it } from "vitest";

import { subscriptionAmountSchema } from "@/features/subscriptions/schemas";
import {
  BILLING_CYCLES,
  CYCLE_MONTHS,
  annualCostCents,
  getRenewalDate,
  isOnBillingCalendar,
  monthlyFromAnnualCents,
  nearestBillingDate,
  nextRenewalOnOrAfter,
  proposeNextBillingDate,
  type BillingCycle,
} from "@/lib/domain/billing";
import { addDays, compareIsoDates, daysBetween, daysInMonth, todayInMadrid } from "@/lib/domain/dates";
import { MAX_AMOUNT_CENTS, formatEUR, fromCents, parseEuroAmount, toCents } from "@/lib/domain/money";

/** Calendario de referencia: renovaciones n = 1..count calculadas mes a mes, sin atajos. */
function referenceRenewals(start: string, cycle: BillingCycle, count: number): string[] {
  const [year, month, day] = start.split("-").map(Number);
  const result: string[] = [];
  for (let n = 1; n <= count; n += 1) {
    const total = month - 1 + n * CYCLE_MONTHS[cycle];
    const y = year + Math.floor(total / 12);
    const m = (total % 12) + 1;
    const d = Math.min(day, daysInMonth(y, m));
    result.push(`${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`);
  }
  return result;
}

/** Inicios de prueba: todos los días de 2027 y 2028 (incluye 29/02 y todos los fines de mes). */
function sampleStarts(): string[] {
  const starts: string[] = [];
  for (let date = "2027-01-01"; compareIsoDates(date, "2028-12-31") <= 0; date = addDays(date, 1)) starts.push(date);
  return starts;
}

const STARTS = sampleStarts();
/** Fines de mes (los casos delicados) y uno de cada 10 días. */
const SAMPLE_STARTS = STARTS.filter((start, index) => index % 10 === 0 || Number(start.slice(8)) >= 28);

describe("Testing etapa 5: calendario de renovaciones frente a una referencia de fuerza bruta", () => {
  it.each(BILLING_CYCLES)(
    "getRenewalDate coincide con la referencia para todos los inicios de 2027-2028 (%s)",
    (cycle) => {
      const mismatches: string[] = [];
      for (const start of STARTS) {
        referenceRenewals(start, cycle, 30).forEach((expected, index) => {
          const actual = getRenewalDate(start, cycle, index + 1);
          if (actual !== expected) mismatches.push(`${start} n=${index + 1}: ${actual} ≠ ${expected}`);
        });
      }
      expect(mismatches).toEqual([]);
    },
  );

  it.each(BILLING_CYCLES)(
    "nextRenewalOnOrAfter devuelve la primera renovación (n ≥ 1) ≥ la fecha mínima (%s)",
    (cycle) => {
      const mismatches: string[] = [];
      for (const start of SAMPLE_STARTS) {
        const calendar = referenceRenewals(start, cycle, 60);
        for (let offset = -40; offset <= 900; offset += 13) {
          const minDate = addDays(start, offset);
          const expected = calendar.find((date) => compareIsoDates(date, minDate) >= 0);
          const actual = nextRenewalOnOrAfter(start, cycle, minDate);
          if (actual !== expected) mismatches.push(`${start} ≥ ${minDate}: ${actual} ≠ ${expected}`);
        }
      }
      expect(mismatches).toEqual([]);
    },
  );

  it.each(BILLING_CYCLES)("isOnBillingCalendar acepta solo fechas del calendario con n ≥ 1 (%s)", (cycle) => {
    const mismatches: string[] = [];
    for (const start of SAMPLE_STARTS) {
      const calendar = new Set(referenceRenewals(start, cycle, 40));
      for (let offset = -3; offset <= 400; offset += 1) {
        const date = addDays(start, offset);
        if (isOnBillingCalendar(start, cycle, date) !== calendar.has(date)) mismatches.push(`${start} ${date}`);
      }
    }
    expect(mismatches).toEqual([]);
  });

  it.each(BILLING_CYCLES)("la propuesta es siempre > inicio, ≥ hoy y está en el calendario (%s)", (cycle) => {
    const mismatches: string[] = [];
    for (const start of SAMPLE_STARTS) {
      for (const offset of [-400, -31, -1, 0, 1, 27, 28, 29, 30, 31, 365, 366, 800]) {
        const today = addDays(start, offset);
        const proposed = proposeNextBillingDate(start, cycle, today);
        const ok =
          compareIsoDates(proposed, start) > 0 &&
          compareIsoDates(proposed, today) >= 0 &&
          isOnBillingCalendar(start, cycle, proposed);
        if (!ok) mismatches.push(`${start} hoy=${today}: ${proposed}`);
      }
    }
    expect(mismatches).toEqual([]);
  });

  it.each(BILLING_CYCLES)("la fecha válida más cercana está en el calendario y no hay otra más cerca (%s)", (cycle) => {
    const mismatches: string[] = [];
    for (const start of SAMPLE_STARTS) {
      const calendar = referenceRenewals(start, cycle, 40);
      for (let offset = -20; offset <= 700; offset += 17) {
        const date = addDays(start, offset);
        const nearest = nearestBillingDate(start, cycle, date);
        const best = Math.min(...calendar.map((candidate) => Math.abs(daysBetween(candidate, date))));
        if (!calendar.includes(nearest) || Math.abs(daysBetween(nearest, date)) !== best) {
          mismatches.push(`${start} ${date}: ${nearest}`);
        }
      }
    }
    expect(mismatches).toEqual([]);
  });
});

describe("Testing etapa 5: dinero sin coma flotante", () => {
  it("ida y vuelta céntimos → euros (BD) → céntimos sin pérdida para todos los importes válidos", () => {
    const mismatches: number[] = [];
    for (let cents = 1; cents <= MAX_AMOUNT_CENTS; cents += 1) {
      if (toCents(fromCents(cents)) !== cents) mismatches.push(cents);
    }
    expect(mismatches).toEqual([]);
  });

  it("parseEuroAmount convierte exactamente todos los importes de 0,01 a 99,99 € y los extremos", () => {
    const mismatches: string[] = [];
    const check = (cents: number) => {
      const euros = Math.trunc(cents / 100);
      const rest = String(cents % 100).padStart(2, "0");
      for (const input of [`${euros},${rest}`, `${euros}.${rest}`]) {
        const parsed = parseEuroAmount(input);
        if (!parsed.ok || parsed.cents !== cents) mismatches.push(input);
      }
    };
    for (let cents = 1; cents <= 9999; cents += 1) check(cents);
    for (const cents of [MAX_AMOUNT_CENTS, MAX_AMOUNT_CENTS - 1, 1_000_000, 1_234_567]) check(cents);
    expect(mismatches).toEqual([]);
  });

  it.each([
    "1.234,56",
    "1,234.56",
    "1.234",
    "1,234",
    "12,",
    ",5",
    ".5",
    "+5",
    "-5",
    "5-",
    "1e3",
    "0x10",
    "1_000",
    "Infinity",
    "NaN",
    "١٢",
    "１２",
    "12 ,5",
    "12,5 0",
    "100000",
    "0,001",
    "12,999",
  ])("rechaza el formato ambiguo o no válido %j", (input) => {
    expect(parseEuroAmount(input).ok).toBe(false);
    expect(subscriptionAmountSchema.safeParse(input).success).toBe(false);
  });

  it.each(["0", "0,0", "0.00", "00000,00"])("rechaza el cero %j", (input) => {
    expect(parseEuroAmount(input)).toEqual({ ok: false, error: "zero" });
  });

  it("el equivalente mensual es el entero half-up exacto de anual / 12 (0 a 1.200.000 céntimos)", () => {
    const mismatches: number[] = [];
    for (let annual = 0; annual <= 1_200_000; annual += 1) {
      // Referencia en aritmética entera: cociente y resto.
      const quotient = Math.floor(annual / 12);
      const expected = annual % 12 >= 6 ? quotient + 1 : quotient;
      if (monthlyFromAnnualCents(annual) !== expected) mismatches.push(annual);
    }
    expect(mismatches).toEqual([]);
  });

  it("el gasto anual máximo de una suscripción (99.999,99 € mensual) es un entero seguro y se formatea bien", () => {
    const annual = annualCostCents(MAX_AMOUNT_CENTS, "monthly");
    expect(Number.isSafeInteger(annual)).toBe(true);
    expect(formatEUR(annual).replace(/\s/g, " ")).toBe("1.199.999,88 €");
  });
});

describe("Testing etapa 5: «hoy» en Madrid alrededor de los cambios de hora", () => {
  it.each([
    // Cambio a horario de verano (29/03/2026 02:00 → 03:00 en Madrid).
    ["2026-03-28T22:59:59Z", "2026-03-28"],
    ["2026-03-28T23:00:00Z", "2026-03-29"],
    // Cambio a horario de invierno (25/10/2026 03:00 → 02:00 en Madrid).
    ["2026-10-24T21:59:59Z", "2026-10-24"],
    ["2026-10-24T22:00:00Z", "2026-10-25"],
    ["2026-10-25T22:59:59Z", "2026-10-25"],
    ["2026-10-25T23:00:00Z", "2026-10-26"],
    // Fin de año.
    ["2026-12-31T22:59:59Z", "2026-12-31"],
    ["2026-12-31T23:00:00Z", "2027-01-01"],
  ])("%s → %s", (instant, expected) => {
    expect(todayInMadrid(new Date(instant))).toBe(expected);
  });
});
