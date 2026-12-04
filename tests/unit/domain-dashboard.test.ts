/**
 * Cálculos del dashboard (etapa 7, RF-05): indicadores estimados y registrados, gasto por
 * categoría, evolución mensual de pagos, renovaciones próximas y vencidas, distribución por
 * estado y últimos pagos. "Hoy" siempre como parámetro (sin depender del reloj real).
 */
import { describe, expect, it } from "vitest";

import type { BillingCycle, SubscriptionStatus } from "@/lib/domain/billing";
import {
  DASHBOARD_LIST_LIMIT,
  EVOLUTION_MONTHS,
  UPCOMING_DAYS,
  categoryBreakdown,
  firstDayOfMonth,
  formatPercent,
  latestPayments,
  monthBounds,
  monthKey,
  monthlyPaymentsSeries,
  overdueRenewals,
  paymentsRangeStart,
  shiftMonth,
  statusDistribution,
  summarizeDashboard,
  upcomingRenewals,
  type DashboardCategory,
  type DashboardPayment,
  type DashboardSubscription,
} from "@/lib/domain/dashboard";
import { addDays, todayInMadrid } from "@/lib/domain/dates";

const TODAY = "2026-12-04";
const UNCATEGORIZED = { name: "Sin categoría", color: "#94a3b8" };

const MUSIC: DashboardCategory = { id: "c-music", name: "Música", color: "#ef4444" };
const VIDEO: DashboardCategory = { id: "c-video", name: "Vídeo", color: "#3b82f6" };
const GAMES: DashboardCategory = { id: "c-games", name: "Gaming", color: "#22c55e" };

let sequence = 0;
function sub(overrides: Partial<DashboardSubscription> = {}): DashboardSubscription {
  sequence += 1;
  return {
    id: `s-${String(sequence).padStart(3, "0")}`,
    name: `Suscripción ${sequence}`,
    amountCents: 1000,
    billingCycle: "monthly",
    status: "active",
    nextBillingDate: addDays(TODAY, 40),
    category: null,
    ...overrides,
  };
}

function pay(paymentDate: string, amountCents: number, overrides: Partial<DashboardPayment> = {}): DashboardPayment {
  sequence += 1;
  return {
    id: `p-${String(sequence).padStart(3, "0")}`,
    amountCents,
    paymentDate,
    createdAt: `${paymentDate}T10:00:00.000Z`,
    ...overrides,
  };
}

function plain(value: string): string {
  return value.replace(/[  ]/g, " ");
}

describe("meses naturales", () => {
  it("desplaza meses con cambio de año en ambos sentidos", () => {
    expect(shiftMonth({ year: 2026, month: 1 }, -1)).toEqual({ year: 2025, month: 12 });
    expect(shiftMonth({ year: 2026, month: 12 }, 1)).toEqual({ year: 2027, month: 1 });
    expect(shiftMonth({ year: 2026, month: 12 }, -11)).toEqual({ year: 2026, month: 1 });
    expect(shiftMonth({ year: 2026, month: 3 }, -14)).toEqual({ year: 2025, month: 1 });
  });

  it("forma la clave YYYY-MM y el primer día del mes", () => {
    expect(monthKey({ year: 2026, month: 3 })).toBe("2026-03");
    expect(firstDayOfMonth({ year: 2026, month: 3 })).toBe("2026-03-01");
  });

  it("el rango de pagos empieza el día 1 del mes de hace 11 meses (12 meses naturales)", () => {
    expect(paymentsRangeStart("2026-12-04")).toBe("2026-01-01");
    expect(paymentsRangeStart("2026-03-15")).toBe("2025-04-01");
    expect(paymentsRangeStart("2026-01-31")).toBe("2025-02-01");
    expect(paymentsRangeStart("2026-03-15", 6)).toBe("2025-10-01");
    expect(paymentsRangeStart("2026-03-15", 1)).toBe("2026-03-01");
  });

  it("el rango de 12 meses siempre cubre el año en curso", () => {
    for (let month = 1; month <= 12; month += 1) {
      const today = `2026-${String(month).padStart(2, "0")}-15`;
      expect(paymentsRangeStart(today) <= "2026-01-01").toBe(true);
    }
  });

  it("rechaza un número de meses no válido y una fecha no válida", () => {
    expect(() => paymentsRangeStart(TODAY, 0)).toThrow(RangeError);
    expect(() => paymentsRangeStart(TODAY, 1.5)).toThrow(RangeError);
    expect(() => paymentsRangeStart("2026-02-30")).toThrow(RangeError);
  });

  it("calcula los límites del mes, incluido febrero bisiesto", () => {
    expect(monthBounds("2026-12-04")).toEqual({ from: "2026-12-01", to: "2026-12-31" });
    expect(monthBounds("2028-02-10")).toEqual({ from: "2028-02-01", to: "2028-02-29" });
    expect(monthBounds("2026-02-28")).toEqual({ from: "2026-02-01", to: "2026-02-28" });
  });
});

describe("summarizeDashboard: gasto estimado (RN-01 a RN-04)", () => {
  it("suma las 4 periodicidades como costes anuales y divide entre 12 al final", () => {
    const cycles: BillingCycle[] = ["monthly", "quarterly", "semiannual", "yearly"];
    const result = summarizeDashboard(
      cycles.map((billingCycle) => sub({ billingCycle, amountCents: 1000 })),
      [],
      TODAY,
    );
    // 12.000 + 4.000 + 2.000 + 1.000 = 19.000 céntimos/año → 1583,33… → 1583.
    expect(result.subscriptions.annualCents).toBe(19_000);
    expect(result.subscriptions.monthlyCents).toBe(1583);
  });

  it("tres de 10,00 € trimestral → 120,00 €/año y 10,00 €/mes (no 9,99 €)", () => {
    const result = summarizeDashboard(
      [1, 2, 3].map(() => sub({ billingCycle: "quarterly", amountCents: 1000 })),
      [],
      TODAY,
    );
    expect(result.subscriptions.annualCents).toBe(12_000);
    expect(result.subscriptions.monthlyCents).toBe(1000);
  });

  it("excluye pausadas y canceladas del gasto, pero las cuenta por estado", () => {
    const result = summarizeDashboard(
      [
        sub({ amountCents: 500 }),
        sub({ amountCents: 9999, status: "paused" }),
        sub({ amountCents: 9999, status: "cancelled" }),
        sub({ amountCents: 9999, status: "cancelled" }),
      ],
      [],
      TODAY,
    );
    expect(result.subscriptions).toMatchObject({
      total: 4,
      active: 1,
      paused: 1,
      cancelled: 2,
      annualCents: 6000,
      monthlyCents: 500,
    });
  });

  it("sin suscripciones ni pagos, todo es 0", () => {
    expect(summarizeDashboard([], [], TODAY)).toEqual({
      subscriptions: { total: 0, active: 0, paused: 0, cancelled: 0, annualCents: 0, monthlyCents: 0 },
      paidThisMonthCents: 0,
      paymentsThisMonth: 0,
      paidThisYearCents: 0,
      overdueCount: 0,
      upcomingCount: 0,
      upcomingCents: 0,
    });
  });
});

describe("summarizeDashboard: gasto registrado", () => {
  const payments = [
    pay("2026-12-01", 1299),
    pay("2026-12-04", 501),
    pay("2026-11-30", 700),
    pay("2026-01-01", 100),
    pay("2025-12-31", 9999),
  ];

  it("pagado este mes: pagos con fecha de pago en el mes natural de hoy, con su número", () => {
    const result = summarizeDashboard([], payments, TODAY);
    expect(result.paidThisMonthCents).toBe(1800);
    expect(result.paymentsThisMonth).toBe(2);
  });

  it("pagado este año: del 1 de enero a hoy, sin el año anterior", () => {
    expect(summarizeDashboard([], payments, TODAY).paidThisYearCents).toBe(1299 + 501 + 700 + 100);
  });

  it("no depende de las suscripciones (pagos de pausadas o canceladas cuentan)", () => {
    const withCancelled = summarizeDashboard([sub({ status: "cancelled" })], payments, TODAY);
    expect(withCancelled.paidThisMonthCents).toBe(1800);
  });

  it("sin pagos, lo registrado es 0 aunque haya suscripciones", () => {
    const result = summarizeDashboard([sub()], [], TODAY);
    expect(result.paidThisMonthCents).toBe(0);
    expect(result.paymentsThisMonth).toBe(0);
    expect(result.paidThisYearCents).toBe(0);
  });
});

describe("summarizeDashboard: renovaciones", () => {
  it("suma el importe actual de las activas de hoy a hoy + 30 y cuenta las vencidas aparte", () => {
    const result = summarizeDashboard(
      [
        sub({ amountCents: 1000, nextBillingDate: TODAY }),
        sub({ amountCents: 250, nextBillingDate: addDays(TODAY, 30) }),
        sub({ amountCents: 9999, nextBillingDate: addDays(TODAY, 31) }),
        sub({ amountCents: 9999, nextBillingDate: addDays(TODAY, -1) }),
        sub({ amountCents: 9999, nextBillingDate: addDays(TODAY, 2), status: "paused" }),
      ],
      [],
      TODAY,
    );
    expect(result.upcomingCount).toBe(2);
    expect(result.upcomingCents).toBe(1250);
    expect(result.overdueCount).toBe(1);
  });
});

describe("categoryBreakdown (RF-05.5, RN-03)", () => {
  it("agrupa varias suscripciones por categoría sumando costes anuales", () => {
    const result = categoryBreakdown(
      [
        sub({ category: MUSIC, amountCents: 999 }),
        sub({ category: MUSIC, amountCents: 1200, billingCycle: "yearly" }),
        sub({ category: VIDEO, amountCents: 1500, billingCycle: "quarterly" }),
      ],
      UNCATEGORIZED,
    );
    expect(result.categories.map(({ name, annualCents, count }) => ({ name, annualCents, count }))).toEqual([
      { name: "Música", annualCents: 999 * 12 + 1200, count: 2 },
      { name: "Vídeo", annualCents: 6000, count: 1 },
    ]);
    expect(result.totalAnnualCents).toBe(999 * 12 + 1200 + 6000);
  });

  it("incluye «Sin categoría» con su gris reservado", () => {
    const [uncategorized] = categoryBreakdown([sub({ category: null })], UNCATEGORIZED).categories;
    expect(uncategorized).toMatchObject({ categoryId: null, name: "Sin categoría", color: "#94a3b8", share: 1 });
  });

  it("usa el color de cada categoría", () => {
    const result = categoryBreakdown([sub({ category: GAMES })], UNCATEGORIZED);
    expect(result.categories[0]?.color).toBe("#22c55e");
  });

  it("excluye pausadas y canceladas y las categorías sin coste activo", () => {
    const result = categoryBreakdown(
      [
        sub({ category: MUSIC }),
        sub({ category: VIDEO, status: "paused" }),
        sub({ category: GAMES, status: "cancelled" }),
      ],
      UNCATEGORIZED,
    );
    expect(result.categories.map((category) => category.name)).toEqual(["Música"]);
  });

  it("sin activas: sin categorías y total 0 (sin dividir entre 0)", () => {
    const result = categoryBreakdown([sub({ status: "paused" })], UNCATEGORIZED);
    expect(result).toEqual({ categories: [], totalAnnualCents: 0, totalMonthlyCents: 0 });
    expect(categoryBreakdown([], UNCATEGORIZED).categories).toEqual([]);
  });

  it("una sola categoría es el 100 %", () => {
    const result = categoryBreakdown([sub({ category: MUSIC }), sub({ category: MUSIC })], UNCATEGORIZED);
    expect(result.categories).toHaveLength(1);
    expect(result.categories[0]?.share).toBe(1);
    expect(plain(formatPercent(result.categories[0]?.share ?? 0))).toBe("100,0 %");
  });

  it("ordena de mayor a menor coste y, a igual coste, por nombre", () => {
    const result = categoryBreakdown(
      [
        sub({ category: VIDEO, amountCents: 1000 }),
        sub({ category: MUSIC, amountCents: 1000 }),
        sub({ category: GAMES, amountCents: 2000 }),
        sub({ category: null, amountCents: 1000 }),
      ],
      UNCATEGORIZED,
    );
    expect(result.categories.map((category) => category.name)).toEqual(["Gaming", "Música", "Sin categoría", "Vídeo"]);
  });

  it("los porcentajes son exactos sobre el total anual (35,1 %)", () => {
    // 351 / 1000 del total anual.
    const result = categoryBreakdown(
      [
        sub({ category: MUSIC, amountCents: 351, billingCycle: "yearly" }),
        sub({ amountCents: 649, billingCycle: "yearly" }),
      ],
      UNCATEGORIZED,
    );
    const music = result.categories.find((category) => category.name === "Música");
    expect(music?.share).toBeCloseTo(0.351, 10);
    expect(plain(formatPercent(music?.share ?? 0))).toBe("35,1 %");
  });

  it("no redondea antes de tiempo: tres de 10,00 € trimestral en una categoría → 10,00 €/mes", () => {
    const result = categoryBreakdown(
      [1, 2, 3].map(() => sub({ category: MUSIC, billingCycle: "quarterly", amountCents: 1000 })),
      UNCATEGORIZED,
    );
    expect(result.categories[0]?.monthlyCents).toBe(1000);
  });

  it("la suma de los mensuales redondeados puede diferir del total (RN-03: 3,33 + 3,33 ≠ 6,67)", () => {
    const result = categoryBreakdown(
      [
        sub({ category: MUSIC, billingCycle: "quarterly", amountCents: 1000 }),
        sub({ category: VIDEO, billingCycle: "quarterly", amountCents: 1000 }),
      ],
      UNCATEGORIZED,
    );
    expect(result.categories.map((category) => category.monthlyCents)).toEqual([333, 333]);
    expect(result.totalMonthlyCents).toBe(667);
  });
});

describe("monthlyPaymentsSeries", () => {
  it("devuelve 12 meses naturales en orden cronológico, con el actual al final", () => {
    const series = monthlyPaymentsSeries([], TODAY);
    expect(series).toHaveLength(EVOLUTION_MONTHS);
    expect(series.map((month) => month.key)).toEqual([
      "2026-01",
      "2026-02",
      "2026-03",
      "2026-04",
      "2026-05",
      "2026-06",
      "2026-07",
      "2026-08",
      "2026-09",
      "2026-10",
      "2026-11",
      "2026-12",
    ]);
    expect(series.filter((month) => month.current).map((month) => month.key)).toEqual(["2026-12"]);
  });

  it("6 meses: los 6 últimos meses naturales", () => {
    const series = monthlyPaymentsSeries([pay("2026-06-30", 100), pay("2026-07-01", 200)], TODAY, 6);
    expect(series.map((month) => month.key)).toEqual([
      "2026-07",
      "2026-08",
      "2026-09",
      "2026-10",
      "2026-11",
      "2026-12",
    ]);
    expect(series[0]?.totalCents).toBe(200);
  });

  it("los meses sin pagos aparecen con 0", () => {
    const series = monthlyPaymentsSeries([pay("2026-10-15", 1299)], TODAY, 6);
    expect(series.map((month) => month.totalCents)).toEqual([0, 0, 0, 1299, 0, 0]);
    expect(series.map((month) => month.count)).toEqual([0, 0, 0, 1, 0, 0]);
  });

  it("agrupa varios pagos del mismo mes con su importe histórico", () => {
    const series = monthlyPaymentsSeries(
      [pay("2026-11-01", 1299), pay("2026-11-30", 1), pay("2026-11-15", 500)],
      TODAY,
      6,
    );
    expect(series[4]).toMatchObject({ key: "2026-11", totalCents: 1800, count: 3, current: false });
  });

  it("es correcta en el cambio de año", () => {
    const series = monthlyPaymentsSeries([pay("2025-12-31", 100), pay("2026-01-01", 200)], "2026-02-10", 6);
    expect(series.map((month) => month.key)).toEqual([
      "2025-09",
      "2025-10",
      "2025-11",
      "2025-12",
      "2026-01",
      "2026-02",
    ]);
    expect(series.map((month) => month.totalCents)).toEqual([0, 0, 0, 100, 200, 0]);
  });

  it("cuenta el 29 de febrero de un año bisiesto en febrero", () => {
    const series = monthlyPaymentsSeries([pay("2028-02-29", 999), pay("2028-03-01", 1)], "2028-03-05", 6);
    expect(series.find((month) => month.key === "2028-02")?.totalCents).toBe(999);
    expect(series.find((month) => month.key === "2028-03")?.totalCents).toBe(1);
  });

  it("incluye los pagos de suscripciones canceladas (no depende del estado)", () => {
    // Los pagos no llevan estado: una suscripción cancelada conserva sus pagos y cuentan.
    const series = monthlyPaymentsSeries([pay("2026-12-02", 700)], TODAY, 6);
    expect(series[5]?.totalCents).toBe(700);
  });

  it("no proyecta nada futuro: ignora pagos posteriores a hoy y anteriores al rango", () => {
    const series = monthlyPaymentsSeries([pay("2026-12-05", 100), pay("2025-12-31", 100), pay("2026-12-04", 5)], TODAY);
    expect(series.reduce((total, month) => total + month.totalCents, 0)).toBe(5);
  });

  it("respeta el límite de mes de Europe/Madrid (23:30 UTC del 30/11 ya es 1 de diciembre)", () => {
    const today = todayInMadrid(new Date("2026-11-30T23:30:00Z"));
    expect(today).toBe("2026-12-01");
    const series = monthlyPaymentsSeries([pay("2026-12-01", 300), pay("2026-11-30", 200)], today, 6);
    expect(series[5]).toMatchObject({ key: "2026-12", totalCents: 300, current: true });
    expect(series[4]).toMatchObject({ key: "2026-11", totalCents: 200, current: false });
    expect(summarizeDashboard([], [pay("2026-12-01", 300), pay("2026-11-30", 200)], today).paidThisMonthCents).toBe(
      300,
    );
  });
});

describe("upcomingRenewals (RF-05.4)", () => {
  it("incluye hoy (0 días), 7 días y exactamente 30 días, y excluye 31", () => {
    const subscriptions = [
      sub({ name: "Hoy", nextBillingDate: TODAY }),
      sub({ name: "Mañana", nextBillingDate: addDays(TODAY, 1) }),
      sub({ name: "Siete", nextBillingDate: addDays(TODAY, 7) }),
      sub({ name: "Ocho", nextBillingDate: addDays(TODAY, 8) }),
      sub({ name: "Treinta", nextBillingDate: addDays(TODAY, UPCOMING_DAYS) }),
      sub({ name: "Treinta y uno", nextBillingDate: addDays(TODAY, UPCOMING_DAYS + 1) }),
    ];
    const result = upcomingRenewals(subscriptions, TODAY);
    expect(result.map((renewal) => [renewal.subscription.name, renewal.daysUntil, renewal.indicator])).toEqual([
      ["Hoy", 0, "today"],
      ["Mañana", 1, "soon"],
      ["Siete", 7, "soon"],
      ["Ocho", 8, "upcoming"],
      ["Treinta", 30, "upcoming"],
    ]);
  });

  it("excluye vencidas, pausadas y canceladas", () => {
    const result = upcomingRenewals(
      [
        sub({ name: "Vencida", nextBillingDate: addDays(TODAY, -1) }),
        sub({ name: "Pausada", nextBillingDate: TODAY, status: "paused" }),
        sub({ name: "Cancelada", nextBillingDate: TODAY, status: "cancelled" }),
        sub({ name: "Activa", nextBillingDate: addDays(TODAY, 3) }),
      ],
      TODAY,
    );
    expect(result.map((renewal) => renewal.subscription.name)).toEqual(["Activa"]);
  });

  it("ordena por fecha ascendente y, a igual fecha, por nombre", () => {
    const result = upcomingRenewals(
      [
        sub({ name: "Zeta", nextBillingDate: addDays(TODAY, 2) }),
        sub({ name: "beta", nextBillingDate: addDays(TODAY, 5) }),
        sub({ name: "Álvaro", nextBillingDate: addDays(TODAY, 5) }),
        sub({ name: "Alfa", nextBillingDate: addDays(TODAY, 2) }),
      ],
      TODAY,
    );
    expect(result.map((renewal) => renewal.subscription.name)).toEqual(["Alfa", "Zeta", "Álvaro", "beta"]);
  });

  it("nunca modifica la fecha ni el importe de la suscripción", () => {
    const original = sub({ amountCents: 1234, nextBillingDate: addDays(TODAY, 4) });
    const [renewal] = upcomingRenewals([original], TODAY);
    expect(renewal?.subscription).toBe(original);
    expect(original.nextBillingDate).toBe(addDays(TODAY, 4));
    expect(renewal?.subscription.amountCents).toBe(1234);
  });

  it("acepta otra ventana de días", () => {
    expect(upcomingRenewals([sub({ nextBillingDate: addDays(TODAY, 8) })], TODAY, 7)).toEqual([]);
  });
});

describe("overdueRenewals", () => {
  it("lista las activas con la renovación anterior a hoy, de la más antigua a la más reciente", () => {
    const result = overdueRenewals(
      [
        sub({ name: "Ayer", nextBillingDate: addDays(TODAY, -1) }),
        sub({ name: "Hoy", nextBillingDate: TODAY }),
        sub({ name: "Hace un mes", nextBillingDate: addDays(TODAY, -30) }),
        sub({ name: "Pausada", nextBillingDate: addDays(TODAY, -60), status: "paused" }),
        sub({ name: "Cancelada", nextBillingDate: addDays(TODAY, -60), status: "cancelled" }),
      ],
      TODAY,
    );
    expect(result.map((renewal) => [renewal.subscription.name, renewal.daysOverdue])).toEqual([
      ["Hace un mes", 30],
      ["Ayer", 1],
    ]);
  });

  it("sin vencidas devuelve una lista vacía", () => {
    expect(overdueRenewals([sub({ nextBillingDate: TODAY })], TODAY)).toEqual([]);
  });
});

describe("statusDistribution (RF-05.3)", () => {
  it("cuenta activas, pausadas y canceladas con su proporción; el total coincide", () => {
    const statuses: SubscriptionStatus[] = ["active", "active", "paused", "cancelled"];
    const result = statusDistribution(statuses.map((status) => sub({ status })));
    expect(result).toEqual([
      { status: "active", count: 2, share: 0.5 },
      { status: "paused", count: 1, share: 0.25 },
      { status: "cancelled", count: 1, share: 0.25 },
    ]);
    expect(result.reduce((total, item) => total + item.count, 0)).toBe(4);
  });

  it("con 0 suscripciones todas las proporciones son 0 (sin dividir entre 0)", () => {
    expect(statusDistribution([])).toEqual([
      { status: "active", count: 0, share: 0 },
      { status: "paused", count: 0, share: 0 },
      { status: "cancelled", count: 0, share: 0 },
    ]);
  });
});

describe("latestPayments", () => {
  it("ordena por fecha de pago descendente, después por registro y por id", () => {
    const payments = [
      pay("2026-11-01", 1, { id: "a", createdAt: "2026-11-01T10:00:00.000Z" }),
      pay("2026-12-01", 2, { id: "b", createdAt: "2026-12-01T09:00:00.000Z" }),
      pay("2026-12-01", 3, { id: "c", createdAt: "2026-12-01T11:00:00.000Z" }),
      pay("2026-12-01", 4, { id: "e", createdAt: "2026-12-01T09:00:00.000Z" }),
    ];
    expect(latestPayments(payments).map((payment) => payment.id)).toEqual(["c", "e", "b", "a"]);
  });

  it("devuelve como mucho 5 (o el límite indicado)", () => {
    const payments = Array.from({ length: 8 }, (_, index) => pay(`2026-11-${String(index + 10)}`, index + 1));
    expect(latestPayments(payments)).toHaveLength(DASHBOARD_LIST_LIMIT);
    expect(latestPayments(payments)[0]?.paymentDate).toBe("2026-11-17");
    expect(latestPayments(payments, 2)).toHaveLength(2);
    expect(latestPayments(payments, 0)).toEqual([]);
    expect(latestPayments([])).toEqual([]);
  });

  it("no modifica la lista recibida", () => {
    const payments = [pay("2026-01-01", 1), pay("2026-02-01", 2)];
    latestPayments(payments);
    expect(payments.map((payment) => payment.paymentDate)).toEqual(["2026-01-01", "2026-02-01"]);
  });
});

describe("formatPercent", () => {
  it("usa el formato es-ES con un decimal", () => {
    expect(plain(formatPercent(0))).toBe("0,0 %");
    expect(plain(formatPercent(0.351))).toBe("35,1 %");
    expect(plain(formatPercent(1 / 3))).toBe("33,3 %");
    expect(plain(formatPercent(1))).toBe("100,0 %");
  });

  it("rechaza valores no finitos", () => {
    expect(() => formatPercent(Number.NaN)).toThrow(RangeError);
    expect(() => formatPercent(Number.POSITIVE_INFINITY)).toThrow(RangeError);
  });
});
