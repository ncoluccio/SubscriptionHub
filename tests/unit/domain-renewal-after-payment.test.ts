/**
 * Avance de la renovación tras un pago (etapa 6): `nextBillingDateAfter` calcula la
 * renovación siguiente desde el PERIODO abonado (no desde la fecha de pago), con el ancla.
 * Los casos vienen del fixture compartido con el test de paridad TS/SQL
 * (tests/fixtures/renewal-parity.ts).
 */
import { describe, expect, it } from "vitest";

import { BILLING_CYCLES, getAnchorDay, getRenewalDate, nextBillingDateAfter } from "@/lib/domain/billing";

import {
  RENEWAL_PARITY_EXPECTED,
  RENEWAL_PARITY_ITERATIONS,
  RENEWAL_PARITY_START_DATES,
  buildSqlRenewalParityQuery,
  buildTsRenewalChains,
  chainKey,
} from "../fixtures/renewal-parity";

describe("nextBillingDateAfter: casos explícitos del fixture de paridad", () => {
  it.each(RENEWAL_PARITY_EXPECTED.map((item) => [item.period, item.cycle, item.anchorDay, item.expected] as const))(
    "%s (%s, ancla %i) → %s",
    (period, cycle, anchorDay, expected) => {
      expect(nextBillingDateAfter(period, cycle, anchorDay)).toBe(expected);
    },
  );
});

describe("nextBillingDateAfter: reglas de la renovación", () => {
  it("avanza 1, 3, 6 y 12 meses según la periodicidad", () => {
    expect(nextBillingDateAfter("2026-03-15", "monthly", 15)).toBe("2026-04-15");
    expect(nextBillingDateAfter("2026-03-15", "quarterly", 15)).toBe("2026-06-15");
    expect(nextBillingDateAfter("2026-03-15", "semiannual", 15)).toBe("2026-09-15");
    expect(nextBillingDateAfter("2026-03-15", "yearly", 15)).toBe("2027-03-15");
  });

  it("recupera el día ancla tras un mes corto (31 → 28/02 → 31/03)", () => {
    const february = nextBillingDateAfter("2026-01-31", "monthly", 31);
    expect(february).toBe("2026-02-28");
    expect(nextBillingDateAfter(february, "monthly", 31)).toBe("2026-03-31");
  });

  it("una renovación atrasada avanza exactamente un periodo (pendiente 10/09, pagada en diciembre → 10/10)", () => {
    // La fecha de pago (20/12) no interviene: solo el periodo abonado.
    expect(nextBillingDateAfter("2026-09-10", "monthly", 10)).toBe("2026-10-10");
  });

  it("un pago anticipado también avanza un solo periodo desde la renovación abonada", () => {
    expect(nextBillingDateAfter("2027-01-31", "quarterly", 31)).toBe("2027-04-30");
  });

  it("no depende de la zona horaria del proceso", () => {
    const previous = process.env.TZ;
    try {
      process.env.TZ = "Pacific/Kiritimati";
      const east = nextBillingDateAfter("2026-12-31", "monthly", 31);
      process.env.TZ = "Pacific/Pago_Pago";
      const west = nextBillingDateAfter("2026-12-31", "monthly", 31);
      expect(east).toBe("2027-01-31");
      expect(west).toBe("2027-01-31");
    } finally {
      process.env.TZ = previous;
    }
  });

  it.each([0, 32, 1.5, Number.NaN])("rechaza el ancla %s", (anchorDay) => {
    expect(() => nextBillingDateAfter("2026-01-31", "monthly", anchorDay)).toThrow(RangeError);
  });

  it("rechaza un periodo que no es una fecha válida", () => {
    expect(() => nextBillingDateAfter("2026-02-30", "monthly", 30)).toThrow(RangeError);
  });
});

describe("cadenas del fixture: el avance encadenado coincide con el calendario desde el inicio", () => {
  const chains = buildTsRenewalChains();

  it("genera todas las combinaciones (inicios × periodicidades × iteraciones)", () => {
    expect(chains).toHaveLength(RENEWAL_PARITY_START_DATES.length * BILLING_CYCLES.length * RENEWAL_PARITY_ITERATIONS);
    expect(new Set(chains.map(chainKey)).size).toBe(chains.length);
  });

  it("cubre días 28–31, febreros bisiestos y no bisiestos y cambios de año", () => {
    const days = new Set(RENEWAL_PARITY_START_DATES.map((date) => date.slice(8)));
    expect([...days].sort()).toEqual(["28", "29", "30", "31"]);
    const periods = chains.map((step) => step.period);
    expect(periods).toContain("2000-02-29");
    expect(periods).toContain("2028-02-29");
    expect(periods).toContain("2100-02-28");
    expect(periods).toContain("2027-02-28");
    expect(chains.some((step) => step.period.slice(0, 4) !== step.startDate.slice(0, 4))).toBe(true);
  });

  it("cada paso n es la renovación n del calendario (inicio + n periodos con el ancla)", () => {
    const mismatches = chains
      .filter((step) => step.period !== getRenewalDate(step.startDate, step.cycle, step.n))
      .map(chainKey);
    expect(mismatches).toEqual([]);
  });

  it("el ancla de cada cadena es el día del inicio", () => {
    expect(getAnchorDay(RENEWAL_PARITY_START_DATES[0])).toBe(28);
  });
});

describe("consulta SQL de paridad", () => {
  it("es constante y usa la función privada con los mismos inicios, iteraciones y casos", () => {
    const sql = buildSqlRenewalParityQuery();
    expect(sql).toContain("private.add_billing_period");
    expect(sql).toContain(`ch.n < ${RENEWAL_PARITY_ITERATIONS}`);
    for (const date of RENEWAL_PARITY_START_DATES) expect(sql).toContain(`'${date}'::date`);
    for (const item of RENEWAL_PARITY_EXPECTED) expect(sql).toContain(`'${item.period}'::date`);
  });
});
