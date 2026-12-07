import { describe, expect, it } from "vitest";

import {
  BILLING_CYCLES,
  annualCostCents,
  getAnchorDay,
  getRenewalDate,
  getRenewalIndicator,
  isOnBillingCalendar,
  isRenewalOverdue,
  monthlyFromAnnualCents,
  nearestBillingDate,
  nextRenewalOnOrAfter,
  proposeNextBillingDate,
  summarizeSpending,
  summarizeSubscriptions,
  type BillableSubscription,
} from "@/lib/domain/billing";
import { formatEUR } from "@/lib/domain/money";

function plain(value: string): string {
  return value.replace(/[  ]/g, " ");
}

describe("coste anual y equivalente mensual (RN-01, RN-04)", () => {
  it("mensual 10 € → 120 € al año", () => {
    expect(annualCostCents(1000, "monthly")).toBe(12_000);
    expect(monthlyFromAnnualCents(12_000)).toBe(1000);
  });

  it("trimestral 30 € → 10,00 €/mes", () => {
    expect(annualCostCents(3000, "quarterly")).toBe(12_000);
    expect(monthlyFromAnnualCents(annualCostCents(3000, "quarterly"))).toBe(1000);
  });

  it("semestral 60 € → 10,00 €/mes", () => {
    expect(monthlyFromAnnualCents(annualCostCents(6000, "semiannual"))).toBe(1000);
  });

  it("anual 120 € → 10,00 €/mes", () => {
    expect(annualCostCents(12_000, "yearly")).toBe(12_000);
    expect(monthlyFromAnnualCents(annualCostCents(12_000, "yearly"))).toBe(1000);
  });

  it("10 € trimestral → 4.000 céntimos/año y 3,33 €/mes", () => {
    expect(annualCostCents(1000, "quarterly")).toBe(4000);
    expect(monthlyFromAnnualCents(4000)).toBe(333);
    expect(plain(formatEUR(monthlyFromAnnualCents(4000)))).toBe("3,33 €");
  });

  it("10 € semestral → 2.000 céntimos/año y 1,67 €/mes (half-up)", () => {
    expect(annualCostCents(1000, "semiannual")).toBe(2000);
    expect(monthlyFromAnnualCents(2000)).toBe(167);
  });

  it("importes con decimales: 12,99 € mensual → 155,88 €/año", () => {
    expect(annualCostCents(1299, "monthly")).toBe(15_588);
    expect(monthlyFromAnnualCents(15_588)).toBe(1299);
  });

  it("redondea half-up exactamente en el medio céntimo", () => {
    expect(monthlyFromAnnualCents(6)).toBe(1); // 0,5 → 1
    expect(monthlyFromAnnualCents(5)).toBe(0); // 0,41… → 0
    expect(monthlyFromAnnualCents(18)).toBe(2); // 1,5 → 2
    expect(monthlyFromAnnualCents(0)).toBe(0);
  });

  it.each(BILLING_CYCLES)("el coste anual de %s es un entero", (cycle) => {
    expect(Number.isInteger(annualCostCents(999, cycle))).toBe(true);
  });
});

describe("totales (RN-02, RN-03, RN-04)", () => {
  const quarterly10 = (status: BillableSubscription["status"] = "active"): BillableSubscription => ({
    amountCents: 1000,
    billingCycle: "quarterly",
    status,
  });

  it("tres de 10 € trimestral suman 120 €/año y 10,00 €/mes (sin redondeo prematuro)", () => {
    const summary = summarizeSpending([quarterly10(), quarterly10(), quarterly10()]);
    expect(summary).toEqual({ annualCents: 12_000, monthlyCents: 1000 });
    // Sumar mensuales redondeados daría 9,99 €.
    expect(3 * monthlyFromAnnualCents(4000)).toBe(999);
  });

  it("excluye las pausadas y las canceladas", () => {
    const summary = summarizeSpending([
      quarterly10(),
      quarterly10("paused"),
      quarterly10("cancelled"),
      { amountCents: 500, billingCycle: "monthly", status: "active" },
    ]);
    expect(summary.annualCents).toBe(4000 + 6000);
    expect(summary.monthlyCents).toBe(833);
  });

  it("una lista vacía suma 0", () => {
    expect(summarizeSpending([])).toEqual({ annualCents: 0, monthlyCents: 0 });
    expect(summarizeSubscriptions([])).toEqual({
      total: 0,
      active: 0,
      paused: 0,
      cancelled: 0,
      annualCents: 0,
      monthlyCents: 0,
    });
  });

  it("cuenta las suscripciones por estado", () => {
    const summary = summarizeSubscriptions([
      quarterly10(),
      quarterly10(),
      quarterly10("paused"),
      quarterly10("cancelled"),
    ]);
    expect(summary).toMatchObject({ total: 4, active: 2, paused: 1, cancelled: 1, annualCents: 8000 });
  });
});

describe("calendario de renovaciones (RN-05, RN-06, D5)", () => {
  it("el ancla es el día de la fecha de inicio", () => {
    expect(getAnchorDay("2026-01-31")).toBe(31);
    expect(() => getAnchorDay("2026-02-31")).toThrow(RangeError);
  });

  it.each([
    ["31/01/2026 mensual → 28/02/2026", "2026-01-31", "monthly", 1, "2026-02-28"],
    ["28/02/2026 con ancla 31 → 31/03/2026", "2026-01-31", "monthly", 2, "2026-03-31"],
    ["31/01/2028 → 29/02/2028 (bisiesto)", "2028-01-31", "monthly", 1, "2028-02-29"],
    ["31/08/2026 → 30/09/2026", "2026-08-31", "monthly", 1, "2026-09-30"],
    ["31/10/2026 trimestral → 31/01/2027", "2026-10-31", "quarterly", 1, "2027-01-31"],
    ["29/02/2028 anual → 28/02/2029", "2028-02-29", "yearly", 1, "2029-02-28"],
    ["mensual estándar", "2026-03-15", "monthly", 1, "2026-04-15"],
    ["trimestral", "2026-03-15", "quarterly", 1, "2026-06-15"],
    ["semestral", "2026-03-15", "semiannual", 1, "2026-09-15"],
    ["anual", "2026-03-15", "yearly", 1, "2027-03-15"],
    ["cambio de año", "2026-12-15", "monthly", 1, "2027-01-15"],
    ["semestral desde 31/08 → 28/02", "2026-08-31", "semiannual", 1, "2027-02-28"],
  ] as const)("%s", (_label, start, cycle, n, expected) => {
    expect(getRenewalDate(start, cycle, n)).toBe(expected);
  });

  it("conserva el ancla en varias iteraciones (31/01/2028 → 29/02 → 31/03 → 30/04)", () => {
    const dates = [1, 2, 3, 4, 12].map((n) => getRenewalDate("2028-01-31", "monthly", n));
    expect(dates).toEqual(["2028-02-29", "2028-03-31", "2028-04-30", "2028-05-31", "2029-01-31"]);
  });

  it("rechaza un número de renovación menor que 1 o no entero", () => {
    expect(() => getRenewalDate("2026-01-31", "monthly", 0)).toThrow(RangeError);
    expect(() => getRenewalDate("2026-01-31", "monthly", 1.5)).toThrow(RangeError);
  });

  describe("isOnBillingCalendar", () => {
    it.each([
      ["2026-01-31", "monthly", "2026-02-28", true],
      ["2026-01-31", "monthly", "2026-03-31", true],
      ["2026-01-31", "monthly", "2026-01-31", false], // n = 0: no es posterior al inicio
      ["2026-01-31", "monthly", "2026-02-27", false],
      ["2026-01-31", "monthly", "2026-03-30", false],
      ["2026-01-31", "quarterly", "2026-02-28", false],
      ["2026-01-31", "quarterly", "2026-04-30", true],
      ["2026-01-31", "monthly", "2025-12-31", false],
      ["2028-02-29", "yearly", "2029-02-28", true],
      ["2028-02-29", "yearly", "2032-02-29", true],
      ["2028-02-29", "yearly", "2032-02-28", false],
      ["2026-01-31", "monthly", "no-es-fecha", false],
      ["2026-02-31", "monthly", "2026-03-31", false],
    ] as const)("%s %s → %s: %s", (start, cycle, date, expected) => {
      expect(isOnBillingCalendar(start, cycle, date)).toBe(expected);
    });
  });

  describe("próxima renovación propuesta (primera ≥ hoy, n ≥ 1)", () => {
    it("una suscripción que empieza hoy: inicio + 1 periodo", () => {
      expect(proposeNextBillingDate("2026-12-03", "monthly", "2026-12-03")).toBe("2027-01-03");
      expect(proposeNextBillingDate("2026-12-03", "yearly", "2026-12-03")).toBe("2027-12-03");
    });

    it("una suscripción con inicio futuro: inicio + 1 periodo", () => {
      expect(proposeNextBillingDate("2027-03-10", "quarterly", "2026-12-03")).toBe("2027-06-10");
    });

    it("una suscripción preexistente: la primera renovación ≥ hoy", () => {
      expect(proposeNextBillingDate("2025-01-31", "monthly", "2026-12-03")).toBe("2026-12-31");
      expect(proposeNextBillingDate("2025-11-30", "quarterly", "2026-12-03")).toBe("2027-02-28");
      expect(proposeNextBillingDate("2024-02-29", "yearly", "2026-12-03")).toBe("2027-02-28");
    });

    it("si una renovación cae hoy, es la propuesta", () => {
      expect(nextRenewalOnOrAfter("2026-01-15", "monthly", "2026-12-15")).toBe("2026-12-15");
    });

    it("una renovación de ayer no vale: pasa a la siguiente", () => {
      expect(nextRenewalOnOrAfter("2026-01-15", "monthly", "2026-12-16")).toBe("2027-01-15");
    });

    it("el resultado siempre está en el calendario", () => {
      for (const cycle of BILLING_CYCLES) {
        const proposed = proposeNextBillingDate("2024-01-31", cycle, "2026-12-03");
        expect(isOnBillingCalendar("2024-01-31", cycle, proposed)).toBe(true);
      }
    });
  });

  describe("nearestBillingDate (sugerencia ante una fecha fuera de calendario)", () => {
    it("elige la renovación más cercana", () => {
      expect(nearestBillingDate("2026-01-31", "monthly", "2026-03-15")).toBe("2026-02-28");
      expect(nearestBillingDate("2026-01-01", "monthly", "2026-02-16")).toBe("2026-03-01");
    });

    it("a igual distancia, la anterior", () => {
      expect(nearestBillingDate("2026-01-01", "monthly", "2026-04-16")).toBe("2026-04-01");
    });

    it("nunca sugiere el inicio (n ≥ 1)", () => {
      expect(nearestBillingDate("2026-01-31", "monthly", "2026-02-01")).toBe("2026-02-28");
      expect(nearestBillingDate("2026-01-31", "quarterly", "2025-06-01")).toBe("2026-04-30");
    });
  });
});

describe("indicador de renovación (solo activas, hoy en Madrid)", () => {
  const today = "2026-12-03";

  it.each([
    ["2026-12-02", "overdue"],
    ["2025-01-01", "overdue"],
    ["2026-12-03", "today"],
    ["2026-12-04", "soon"],
    ["2026-12-10", "soon"], // hoy + 7: incluido
    ["2026-12-11", "upcoming"], // hoy + 8
    ["2027-06-01", "upcoming"],
  ] as const)("%s → %s", (date, expected) => {
    expect(getRenewalIndicator(date, "active", today)).toBe(expected);
  });

  it("límite de 7 días cruzando de año", () => {
    expect(getRenewalIndicator("2027-01-04", "active", "2026-12-28")).toBe("soon");
    expect(getRenewalIndicator("2027-01-05", "active", "2026-12-28")).toBe("upcoming");
  });

  it.each(["paused", "cancelled"] as const)("una suscripción %s no tiene indicador (RN-07)", (status) => {
    expect(getRenewalIndicator("2026-12-02", status, today)).toBeNull();
    expect(getRenewalIndicator("2026-12-03", status, today)).toBeNull();
  });

  it("isRenewalOverdue solo si es anterior a hoy", () => {
    expect(isRenewalOverdue("2026-12-02", today)).toBe(true);
    expect(isRenewalOverdue("2026-12-03", today)).toBe(false);
  });
});
