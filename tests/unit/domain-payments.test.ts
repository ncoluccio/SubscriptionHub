/**
 * Gasto real registrado (etapa 6): sumas de pagos en céntimos enteros, por la fecha de
 * pago y con "hoy" como parámetro (sin depender del reloj real).
 */
import { describe, expect, it } from "vitest";

import { formatEUR } from "@/lib/domain/money";
import {
  isDateInRange,
  paymentsInRange,
  sumPaymentsCents,
  sumPaymentsInRange,
  summarizePayments,
  type SummablePayment,
} from "@/lib/domain/payments";

function payment(paymentDate: string, amountCents: number): SummablePayment {
  return { paymentDate, amountCents };
}

function plain(value: string): string {
  return value.replace(/[  ]/g, " ");
}

describe("sumPaymentsCents", () => {
  it("suma el histórico en céntimos enteros", () => {
    expect(sumPaymentsCents([payment("2026-01-15", 1299), payment("2026-02-15", 1399), payment("2025-12-01", 1)])).toBe(
      2699,
    );
  });

  it("una lista vacía suma 0", () => {
    expect(sumPaymentsCents([])).toBe(0);
    expect(summarizePayments([], "2026-12-03")).toEqual({ monthCents: 0, yearCents: 0, totalCents: 0, count: 0 });
  });

  it("los decimales no pierden precisión (0,10 + 0,20 = 0,30)", () => {
    const total = sumPaymentsCents([payment("2026-01-01", 10), payment("2026-01-02", 20)]);
    expect(total).toBe(30);
    expect(plain(formatEUR(total))).toBe("0,30 €");
  });
});

describe("summarizePayments: mes y año actuales por la fecha de pago (Europe/Madrid)", () => {
  const payments = [
    payment("2026-11-30", 1000), // mes anterior, mismo año
    payment("2026-12-01", 200), // primer día del mes
    payment("2026-12-31", 30), // último día del mes
    payment("2025-12-31", 4), // mismo mes, año anterior
    payment("2027-01-01", 5000), // año siguiente
  ];

  it("cuenta en el mes solo los pagos del mes y año de hoy (ambos extremos del mes)", () => {
    expect(summarizePayments(payments, "2026-12-15").monthCents).toBe(230);
  });

  it("cuenta en el año los pagos del año de hoy", () => {
    expect(summarizePayments(payments, "2026-12-15").yearCents).toBe(1230);
  });

  it("el total histórico y el número de pagos incluyen todo", () => {
    const summary = summarizePayments(payments, "2026-12-15");
    expect(summary.totalCents).toBe(6234);
    expect(summary.count).toBe(5);
  });

  it("al cambiar de año, el mes y el año empiezan de cero salvo los pagos del nuevo año", () => {
    expect(summarizePayments(payments, "2027-01-01")).toMatchObject({ monthCents: 5000, yearCents: 5000 });
  });

  it("al cambiar de mes, el pago del 30/11 deja de contar en el mes", () => {
    expect(summarizePayments(payments, "2026-12-01").monthCents).toBe(230);
    expect(summarizePayments(payments, "2026-11-30").monthCents).toBe(1000);
  });

  it("los importes son los históricos de cada pago, no el precio actual de la suscripción", () => {
    // Una suscripción que subió de 12,99 € a 13,99 €: cada pago conserva su importe.
    const history = [payment("2026-10-15", 1299), payment("2026-11-15", 1399)];
    expect(summarizePayments(history, "2026-11-20")).toMatchObject({ totalCents: 2698, monthCents: 1399 });
  });

  it("incluye los pagos de suscripciones pausadas y canceladas (el estado no interviene)", () => {
    const history = [
      { ...payment("2026-12-02", 999), status: "paused" },
      { ...payment("2026-12-03", 501), status: "cancelled" },
    ];
    expect(summarizePayments(history, "2026-12-03")).toMatchObject({ monthCents: 1500, count: 2 });
  });

  it("rechaza un hoy no válido", () => {
    expect(() => summarizePayments(payments, "2026-13-01")).toThrow(RangeError);
  });
});

describe("rango de fechas de pago", () => {
  const payments = [payment("2026-01-31", 100), payment("2026-02-01", 200), payment("2026-02-28", 300)];

  it("incluye ambos extremos", () => {
    expect(sumPaymentsInRange(payments, "2026-01-31", "2026-02-28")).toBe(600);
    expect(paymentsInRange(payments, "2026-02-01", "2026-02-01")).toEqual([payments[1]]);
  });

  it("un extremo nulo no limita", () => {
    expect(sumPaymentsInRange(payments, null, "2026-02-01")).toBe(300);
    expect(sumPaymentsInRange(payments, "2026-02-01", null)).toBe(500);
    expect(sumPaymentsInRange(payments, null, null)).toBe(600);
  });

  it("isDateInRange respeta los límites", () => {
    expect(isDateInRange("2026-01-30", "2026-01-31", null)).toBe(false);
    expect(isDateInRange("2026-03-01", null, "2026-02-28")).toBe(false);
    expect(isDateInRange("2026-02-28", "2026-02-28", "2026-02-28")).toBe(true);
  });
});
