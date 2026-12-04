/**
 * Modelo de presentación y textos del dashboard (etapa 7): transformación de los datos
 * leídos en lo que pintan los indicadores, los gráficos (datos y tablas accesibles) y los
 * listados, con el formato `es-ES` ya aplicado. "Hoy" siempre como parámetro.
 */
import { describe, expect, it } from "vitest";

import {
  DASHBOARD_PATH,
  UPCOMING_RENEWALS_HREF,
  formatCount,
  formatDaysOverdue,
  formatDaysUntil,
  formatMonthLong,
  formatMonthShort,
  greetingName,
} from "@/features/dashboard/labels";
import { buildDashboardModel } from "@/features/dashboard/model";
import type { DashboardData, DashboardSubscriptionItem } from "@/features/dashboard/types";
import type { PaymentItem } from "@/features/payments/types";
import { parseSubscriptionFilters } from "@/features/subscriptions/filters";
import { addDays } from "@/lib/domain/dates";
import type { DashboardPayment } from "@/lib/domain/dashboard";
import { formatEUR } from "@/lib/domain/money";

const TODAY = "2026-12-04";
const MUSIC = { id: "c-music", name: "Música", color: "#ef4444" };
const VIDEO = { id: "c-video", name: "Vídeo", color: "#3b82f6" };

let sequence = 0;
function sub(overrides: Partial<DashboardSubscriptionItem> = {}): DashboardSubscriptionItem {
  sequence += 1;
  return {
    id: `s-${String(sequence).padStart(3, "0")}`,
    name: `Suscripción ${sequence}`,
    amountCents: 1000,
    billingCycle: "monthly",
    status: "active",
    nextBillingDate: addDays(TODAY, 40),
    startDate: "2026-01-04",
    billingAnchorDay: 4,
    category: null,
    ...overrides,
  };
}

function pay(paymentDate: string, amountCents: number): DashboardPayment {
  sequence += 1;
  return { id: `p-${sequence}`, amountCents, paymentDate, createdAt: `${paymentDate}T10:00:00.000Z` };
}

function paymentItem(id: string, paymentDate: string, amountCents: number, createdAt: string): PaymentItem {
  return {
    id,
    amountCents,
    paymentDate,
    billingPeriod: paymentDate,
    notes: null,
    createdAt,
    subscription: { id: "s-pay", name: "Spotify", status: "cancelled", category: MUSIC },
  };
}

function data(overrides: Partial<DashboardData> = {}): DashboardData {
  return { subscriptions: [], payments: [], latestPayments: [], categories: [], ...overrides };
}

function plain(value: string): string {
  return value.replace(/[  ]/g, " ");
}

describe("textos del dashboard", () => {
  it("formatea los meses en español, completos y abreviados", () => {
    expect(formatMonthLong({ year: 2026, month: 12 })).toBe("diciembre de 2026");
    expect(formatMonthLong({ year: 2027, month: 1 })).toBe("enero de 2027");
    expect(formatMonthShort({ year: 2026, month: 9 })).toBe("sept 26");
    expect(formatMonthShort({ year: 2005, month: 1 })).toBe("ene 05");
    expect(() => formatMonthLong({ year: 2026, month: 13 })).toThrow(RangeError);
    expect(() => formatMonthShort({ year: 2026, month: 0 })).toThrow(RangeError);
  });

  it("formatea los días restantes y transcurridos", () => {
    expect(formatDaysUntil(0)).toBe("Hoy");
    expect(formatDaysUntil(1)).toBe("Mañana");
    expect(formatDaysUntil(30)).toBe("En 30 días");
    expect(formatDaysOverdue(1)).toBe("hace 1 día");
    expect(formatDaysOverdue(12)).toBe("hace 12 días");
  });

  it("concuerda singular y plural", () => {
    expect(formatCount(0, "pago", "pagos")).toBe("0 pagos");
    expect(formatCount(1, "pago", "pagos")).toBe("1 pago");
    expect(formatCount(2, "pago", "pagos")).toBe("2 pagos");
  });

  it("saluda con la parte local del email, sin inventar nombres", () => {
    expect(greetingName("ana@example.com")).toBe("ana");
    expect(greetingName("  bruno.perez@example.com ")).toBe("bruno.perez");
    expect(greetingName("")).toBeNull();
    expect(greetingName("@example.com")).toBeNull();
  });

  it("«Ver todas» lleva a las activas por próxima renovación, con filtros válidos de la etapa 5", () => {
    expect(DASHBOARD_PATH).toBe("/dashboard");
    const params = Object.fromEntries(new URL(UPCOMING_RENEWALS_HREF, "http://localhost").searchParams);
    expect(parseSubscriptionFilters(params, [])).toMatchObject({ status: "active", sort: "renewal-asc" });
  });
});

describe("buildDashboardModel: valores vacíos", () => {
  const model = buildDashboardModel(data(), TODAY);

  it("sin suscripciones ni pagos, indicadores a 0 y estado vacío", () => {
    expect(model.isEmpty).toBe(true);
    expect(model.hasPayments).toBe(false);
    expect(plain(model.indicators.monthlyEstimated)).toBe("0,00 €");
    expect(plain(model.indicators.annualEstimated)).toBe("0,00 €");
    expect(plain(model.indicators.paidThisMonth)).toBe("0,00 €");
    expect(model.indicators.paymentsThisMonth).toBe("0 pagos");
    expect(model.indicators.activeCount).toBe("0");
    expect(model.indicators.activeOfTotal).toBe("de 0 suscripciones");
    expect(model.indicators.upcomingCount).toBe("0 renovaciones");
  });

  it("gráficos y listados vacíos, porcentajes a 0 sin dividir entre 0", () => {
    expect(model.categories.slices).toEqual([]);
    expect(plain(model.categories.totalPercent)).toBe("0,0 %");
    expect(model.evolution.periods[6]).toHaveLength(6);
    expect(model.evolution.periods[12]).toHaveLength(12);
    expect(model.evolution.periods[12].every((month) => month.value === 0)).toBe(true);
    expect(model.upcoming).toEqual({ items: [], total: 0, totalText: "0 renovaciones" });
    expect(model.overdue).toEqual({ items: [], total: 0 });
    expect(model.statuses.items.map((item) => [item.label, item.count, plain(item.percent), item.barWidth])).toEqual([
      ["Activas", 0, "0,0 %", "0%"],
      ["Pausadas", 0, "0,0 %", "0%"],
      ["Canceladas", 0, "0,0 %", "0%"],
    ]);
    expect(model.latestPayments).toEqual([]);
    expect(model.payableSubscriptions).toEqual([]);
  });
});

describe("buildDashboardModel: con datos", () => {
  const subscriptions = [
    sub({
      id: "s-a",
      name: "Netflix",
      amountCents: 1000,
      billingCycle: "quarterly",
      category: VIDEO,
      nextBillingDate: TODAY,
    }),
    sub({
      id: "s-b",
      name: "Spotify",
      amountCents: 1000,
      billingCycle: "quarterly",
      category: MUSIC,
      nextBillingDate: addDays(TODAY, 3),
    }),
    sub({
      id: "s-c",
      name: "Disney",
      amountCents: 1000,
      billingCycle: "quarterly",
      category: VIDEO,
      nextBillingDate: addDays(TODAY, -10),
    }),
    sub({ id: "s-d", name: "Pausada", status: "paused", nextBillingDate: TODAY, category: MUSIC }),
    sub({ id: "s-e", name: "Cancelada", status: "cancelled", nextBillingDate: TODAY }),
    sub({ id: "s-f", name: "Sin cat", amountCents: 1200, billingCycle: "yearly", nextBillingDate: addDays(TODAY, 30) }),
    sub({ id: "s-g", name: "Lejana", amountCents: 500, nextBillingDate: addDays(TODAY, 31) }),
  ];
  const payments = [pay("2026-12-01", 1299), pay("2026-12-03", 501), pay("2026-07-15", 800), pay("2026-02-10", 100)];
  const latest = [
    paymentItem("p1", "2026-12-01", 1299, "2026-12-01T10:00:00.000Z"),
    paymentItem("p2", "2026-12-03", 501, "2026-12-03T10:00:00.000Z"),
  ];
  const model = buildDashboardModel(
    data({ subscriptions, payments, latestPayments: latest, categories: [MUSIC, VIDEO] }),
    TODAY,
  );

  it("indicadores principales estimados y registrados", () => {
    // Activas: 3 × 10 € trimestral (12.000) + 12 € anual (1.200) + 5 € mensual (6.000) = 19.200/año.
    expect(model.indicators.annualEstimated).toBe(formatEUR(19_200));
    expect(model.indicators.monthlyEstimated).toBe(formatEUR(1600));
    expect(model.indicators.paidThisMonth).toBe(formatEUR(1800));
    expect(model.indicators.paymentsThisMonth).toBe("2 pagos");
    expect(model.indicators.activeCount).toBe("5");
    expect(model.indicators.activeOfTotal).toBe("de 7 suscripciones");
  });

  it("indicadores complementarios", () => {
    expect(model.indicators.paidThisYear).toBe(formatEUR(1299 + 501 + 800 + 100));
    expect(model.indicators.pausedCount).toBe("1");
    expect(model.indicators.cancelledCount).toBe("1");
    expect(model.indicators.overdueCount).toBe("1");
    // Hoy (Netflix 10 €), +3 (Spotify 10 €) y +30 (Sin cat 12 €); +31 y la vencida no.
    expect(model.indicators.upcomingAmount).toBe(formatEUR(3200));
    expect(model.indicators.upcomingCount).toBe("3 renovaciones");
  });

  it("transforma el gasto por categoría para el gráfico y su tabla", () => {
    expect(
      model.categories.slices.map((slice) => [
        slice.key,
        slice.name,
        slice.color,
        slice.value,
        plain(slice.monthly),
        plain(slice.annual),
        plain(slice.percent),
        slice.subscriptions,
      ]),
    ).toEqual([
      ["c-video", "Vídeo", "#3b82f6", 8000, "6,67 €", "80,00 €", "41,7 %", "2 suscripciones"],
      ["none", "Sin categoría", "#94a3b8", 7200, "6,00 €", "72,00 €", "37,5 %", "2 suscripciones"],
      ["c-music", "Música", "#ef4444", 4000, "3,33 €", "40,00 €", "20,8 %", "1 suscripción"],
    ]);
    expect(model.categories.totalMonthly).toBe(formatEUR(1600));
    expect(model.categories.totalAnnual).toBe(formatEUR(19_200));
    expect(plain(model.categories.totalPercent)).toBe("100,0 %");
  });

  it("transforma la evolución para el gráfico (6 y 12 meses) con el mes en curso rotulado", () => {
    const six = model.evolution.periods[6];
    expect(six.map((month) => month.short)).toEqual(["jul 26", "ago 26", "sept 26", "oct 26", "nov 26", "dic 26"]);
    expect(six.map((month) => month.value)).toEqual([800, 0, 0, 0, 0, 1800]);
    expect(six[5]).toMatchObject({ long: "diciembre de 2026 (en curso)", current: true, payments: "2 pagos" });
    expect(six[0]).toMatchObject({ long: "julio de 2026", current: false, payments: "1 pago" });
    expect(model.evolution.periods[12][0]?.key).toBe("2026-01");
    expect(model.evolution.periods[12][1]?.value).toBe(100);
    expect(model.evolution.totals[6]).toBe(formatEUR(2600));
    expect(model.evolution.totals[12]).toBe(formatEUR(2700));
  });

  it("próximas renovaciones con días restantes, grupo, importe y enlace al detalle", () => {
    expect(model.upcoming.total).toBe(3);
    expect(
      model.upcoming.items.map((item) => [
        item.name,
        item.daysText,
        item.group,
        plain(item.amount),
        item.cycle,
        item.href,
      ]),
    ).toEqual([
      ["Netflix", "Hoy", "Renueva hoy", "10,00 €", "Trimestral", "/subscriptions/s-a"],
      ["Spotify", "En 3 días", "Próximos 7 días", "10,00 €", "Trimestral", "/subscriptions/s-b"],
      ["Sin cat", "En 30 días", "Próximos 30 días", "12,00 €", "Anual", "/subscriptions/s-f"],
    ]);
    expect(model.upcoming.items[2]).toMatchObject({ categoryName: "Sin categoría", categoryColor: "#94a3b8" });
  });

  it("vencidas con días transcurridos e importe del periodo pendiente", () => {
    expect(model.overdue.total).toBe(1);
    expect(model.overdue.items[0]).toMatchObject({
      name: "Disney",
      daysText: "hace 10 días",
      date: "24/11/2026",
      dateIso: "2026-11-24",
    });
    expect(plain(model.overdue.items[0]?.amountPerPeriod ?? "")).toBe("10,00 € / trimestre");
  });

  it("distribución por estado con el total igual al número de suscripciones", () => {
    expect(model.statuses.items.map((item) => [item.status, item.count, plain(item.percent)])).toEqual([
      ["active", 5, "71,4 %"],
      ["paused", 1, "14,3 %"],
      ["cancelled", 1, "14,3 %"],
    ]);
    expect(model.statuses.items.reduce((total, item) => total + item.count, 0)).toBe(model.statuses.total);
    expect(model.statuses.totalText).toBe("7 suscripciones");
  });

  it("últimos pagos ordenados con enlaces al detalle y fecha de pago", () => {
    expect(model.hasPayments).toBe(true);
    expect(model.latestPayments.map((payment) => [payment.id, payment.date, payment.href])).toEqual([
      ["p2", "03/12/2026", "/payments/p2"],
      ["p1", "01/12/2026", "/payments/p1"],
    ]);
    expect(model.latestPayments[0]).toMatchObject({
      subscriptionName: "Spotify",
      subscriptionHref: "/subscriptions/s-pay",
      category: MUSIC,
      detailLabel: "Ver detalle del pago de Spotify del 03/12/2026",
    });
  });

  it("limita las próximas renovaciones a 5 y conserva el total", () => {
    const many = Array.from({ length: 7 }, (_, index) => sub({ nextBillingDate: addDays(TODAY, index) }));
    const result = buildDashboardModel(data({ subscriptions: many }), TODAY);
    expect(result.upcoming.items).toHaveLength(5);
    expect(result.upcoming.total).toBe(7);
    expect(result.upcoming.totalText).toBe("7 renovaciones");
  });

  it("solo ofrece las activas para registrar pagos, ordenadas por nombre, y todas las categorías", () => {
    expect(model.payableSubscriptions.map((subscription) => subscription.name)).toEqual([
      "Disney",
      "Lejana",
      "Netflix",
      "Sin cat",
      "Spotify",
    ]);
    expect(model.payableSubscriptions[0]).toMatchObject({ startDate: "2026-01-04", billingAnchorDay: 4 });
    expect(model.categoryOptions).toEqual([MUSIC, VIDEO]);
  });
});
