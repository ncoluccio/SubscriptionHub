/**
 * Auditoría de la etapa 9 (Testing), §11 y §12 de los requisitos de la etapa: batería
 * consolidada de cálculos financieros y de fechas con los casos exigidos explícitamente.
 * Deterministas: ninguna prueba usa el reloj real (`today` siempre explícito).
 */
import { afterEach, describe, expect, it } from "vitest";

import {
  annualCostCents,
  getRenewalDate,
  isOnBillingCalendar,
  monthlyFromAnnualCents,
  nextBillingDateAfter,
  proposeNextBillingDate,
  summarizeSpending,
  type BillableSubscription,
} from "@/lib/domain/billing";
import { categoryBreakdown, summarizeDashboard, upcomingRenewals } from "@/lib/domain/dashboard";
import { addMonthsClamped, todayInMadrid } from "@/lib/domain/dates";
import { MAX_AMOUNT_CENTS, formatEUR, fromCents, parseEuroAmount, toCents } from "@/lib/domain/money";
import { summarizePayments } from "@/lib/domain/payments";

const sub = (amountCents: number, billingCycle: BillableSubscription["billingCycle"], status = "active" as const) => ({
  amountCents,
  billingCycle,
  status,
});

describe("§11 cálculos financieros", () => {
  it("anual y mensual equivalente de las 4 periodicidades, con decimales periódicos", () => {
    expect(annualCostCents(1000, "monthly")).toBe(12_000);
    expect(annualCostCents(1000, "quarterly")).toBe(4_000);
    expect(annualCostCents(1000, "semiannual")).toBe(2_000);
    expect(annualCostCents(1000, "yearly")).toBe(1_000);
    expect(monthlyFromAnnualCents(4_000)).toBe(333); // 333,33…
    expect(monthlyFromAnnualCents(2_000)).toBe(167); // 166,66… half-up
    expect(monthlyFromAnnualCents(1_000)).toBe(83); // 83,33…
    expect(monthlyFromAnnualCents(6)).toBe(1); // 0,5 céntimos → half-up
    expect(monthlyFromAnnualCents(5)).toBe(0);
  });

  it("solo suman las activas y se divide una sola vez sobre el total (sin redondeo prematuro)", () => {
    const three = [sub(1000, "quarterly"), sub(1000, "quarterly"), sub(1000, "quarterly")];
    expect(summarizeSpending(three)).toEqual({ annualCents: 12_000, monthlyCents: 1000 });
    const mixed = [
      ...three,
      { amountCents: 99_999, billingCycle: "monthly" as const, status: "paused" as const },
      { amountCents: 50_000, billingCycle: "yearly" as const, status: "cancelled" as const },
    ];
    expect(summarizeSpending(mixed)).toEqual({ annualCents: 12_000, monthlyCents: 1000 });
    expect(summarizeSpending([])).toEqual({ annualCents: 0, monthlyCents: 0 });
  });

  it("importes pequeños y máximos sin pérdida de precisión, también con muchas suscripciones", () => {
    expect(summarizeSpending([sub(1, "yearly")])).toEqual({ annualCents: 1, monthlyCents: 0 });
    const many = Array.from({ length: 1000 }, () => sub(MAX_AMOUNT_CENTS, "monthly"));
    const annual = MAX_AMOUNT_CENTS * 12 * 1000;
    expect(Number.isSafeInteger(annual)).toBe(true);
    expect(summarizeSpending(many)).toEqual({ annualCents: annual, monthlyCents: MAX_AMOUNT_CENTS * 1000 });
  });

  it("conversión de importes sin coma flotante y formato es-ES", () => {
    expect(parseEuroAmount("0,01")).toEqual({ ok: true, cents: 1 });
    expect(parseEuroAmount("99999,99")).toEqual({ ok: true, cents: MAX_AMOUNT_CENTS });
    expect(parseEuroAmount("19.99")).toEqual({ ok: true, cents: 1999 });
    expect(parseEuroAmount("0,001").ok).toBe(false);
    expect(parseEuroAmount("100000").ok).toBe(false);
    expect(toCents(19.99)).toBe(1999);
    expect(toCents(0.1 + 0.2)).toBe(30);
    expect(fromCents(1999)).toBe(19.99);
    expect(formatEUR(123_456).replace(/\s/g, " ")).toBe("1234,56 €");
    expect(formatEUR(1_234_567).replace(/\s/g, " ")).toBe("12.345,67 €");
  });

  it("gasto real: incluye pagos de suscripciones pausadas o canceladas con su importe histórico", () => {
    const today = "2026-12-05";
    const payments = [
      { amountCents: 1000, paymentDate: "2026-12-01" },
      { amountCents: 1250, paymentDate: "2026-12-05" },
      { amountCents: 700, paymentDate: "2026-01-01" },
      { amountCents: 300, paymentDate: "2025-12-31" },
    ];
    expect(summarizePayments(payments, today)).toEqual({
      monthCents: 2250,
      yearCents: 2950,
      totalCents: 3250,
      count: 4,
    });
  });

  it("agrupación por categoría: los mensuales se redondean por separado y el total es la referencia (RN-03)", () => {
    const c1 = { id: "c1", name: "Uno", color: "#ef4444" };
    const c2 = { id: "c2", name: "Dos", color: "#3b82f6" };
    const make = (id: string, category: typeof c1) => ({
      id,
      name: id,
      amountCents: 1000,
      billingCycle: "quarterly" as const,
      status: "active" as const,
      nextBillingDate: "2026-04-01",
      category,
    });
    const subscriptions = [make("s1", c1), make("s2", c2)];
    const breakdown = categoryBreakdown(subscriptions, { name: "Sin categoría", color: "#94a3b8" });
    expect(breakdown.categories.map((item) => item.monthlyCents)).toEqual([333, 333]);
    expect(breakdown.totalMonthlyCents).toBe(667);
    expect(summarizeSpending(subscriptions).monthlyCents).toBe(667);
  });
});

describe("§12 fechas y renovaciones", () => {
  const originalTz = process.env.TZ;
  afterEach(() => {
    process.env.TZ = originalTz;
  });

  it("31 ene → 28 feb (no bisiesto) → 31 mar; 31 ene → 29 feb (bisiesto)", () => {
    expect(getRenewalDate("2027-01-31", "monthly", 1)).toBe("2027-02-28");
    expect(getRenewalDate("2027-01-31", "monthly", 2)).toBe("2027-03-31");
    expect(getRenewalDate("2028-01-31", "monthly", 1)).toBe("2028-02-29");
    expect(nextBillingDateAfter("2028-02-29", "monthly", 31)).toBe("2028-03-31");
    expect(nextBillingDateAfter("2027-04-30", "monthly", 31)).toBe("2027-05-31");
    expect(addMonthsClamped("2027-01-31", 1, 31)).toBe("2027-02-28");
  });

  it("anual desde el 29 de febrero y cambio de año desde diciembre", () => {
    expect(getRenewalDate("2028-02-29", "yearly", 1)).toBe("2029-02-28");
    expect(getRenewalDate("2028-02-29", "yearly", 4)).toBe("2032-02-29");
    expect(nextBillingDateAfter("2029-02-28", "yearly", 29)).toBe("2030-02-28");
    expect(getRenewalDate("2026-12-15", "monthly", 1)).toBe("2027-01-15");
    expect(getRenewalDate("2026-11-30", "quarterly", 1)).toBe("2027-02-28");
    expect(getRenewalDate("2026-08-31", "semiannual", 1)).toBe("2027-02-28");
  });

  it("propuesta: primera del calendario ≥ hoy y > inicio; inicio hoy → inicio + 1 periodo", () => {
    expect(proposeNextBillingDate("2026-12-05", "monthly", "2026-12-05")).toBe("2027-01-05");
    expect(proposeNextBillingDate("2026-01-31", "monthly", "2026-12-05")).toBe("2026-12-31");
    expect(proposeNextBillingDate("2026-11-05", "monthly", "2026-12-05")).toBe("2026-12-05");
    expect(isOnBillingCalendar("2026-01-31", "monthly", "2026-02-28")).toBe(true);
    expect(isOnBillingCalendar("2026-01-31", "monthly", "2026-02-27")).toBe(false);
  });

  it("límites de 30 días: hoy y +30 incluidos, +31 y vencidas fuera; pausadas fuera", () => {
    const today = "2026-12-05";
    const make = (id: string, next: string, status: "active" | "paused" = "active") => ({
      id,
      name: id,
      amountCents: 100,
      billingCycle: "monthly" as const,
      status,
      category: null,
      nextBillingDate: next,
    });
    const items = [
      make("hoy", "2026-12-05"),
      make("mas30", "2027-01-04"),
      make("mas31", "2027-01-05"),
      make("ayer", "2026-12-04"),
      make("pausada", "2026-12-06", "paused"),
    ];
    expect(upcomingRenewals(items, today).map((renewal) => renewal.subscription.id)).toEqual(["hoy", "mas30"]);
    const indicators = summarizeDashboard(items, [], today);
    expect(indicators.upcomingCount).toBe(2);
    expect(indicators.overdueCount).toBe(1);
  });

  it("hoy en Madrid alrededor de la medianoche y del cambio de hora, sin depender de la TZ del proceso", () => {
    for (const tz of ["UTC", "America/Los_Angeles", "Asia/Tokyo"]) {
      process.env.TZ = tz;
      expect(todayInMadrid(new Date("2026-12-31T22:59:59Z"))).toBe("2026-12-31");
      expect(todayInMadrid(new Date("2026-12-31T23:00:00Z"))).toBe("2027-01-01");
      // Verano (UTC+2): 21:59 UTC del 28-03-2027 ya es 29-03 en Madrid tras el cambio de hora.
      expect(todayInMadrid(new Date("2027-03-28T21:59:59Z"))).toBe("2027-03-28");
      expect(todayInMadrid(new Date("2027-03-28T22:00:00Z"))).toBe("2027-03-29");
      // Fin del horario de verano (31-10-2027): vuelve a UTC+1.
      expect(todayInMadrid(new Date("2027-10-31T22:59:59Z"))).toBe("2027-10-31");
      expect(todayInMadrid(new Date("2027-10-31T23:00:00Z"))).toBe("2027-11-01");
    }
  });
});
