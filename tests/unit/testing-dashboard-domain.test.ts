/**
 * Regresiones de Testing (etapa 7, iteración 1): cálculos del dashboard frente a una
 * implementación de referencia independiente (fechas con `Date.UTC`, sin reutilizar el
 * dominio), límites de mes y año en Europe/Madrid (invierno y verano), ventanas exactas de
 * 30/31 días en fin de mes y bisiesto, precisión en céntimos, cifras del seed de Ana y
 * desempate de los últimos pagos con la precisión de `created_at` de la BD (microsegundos).
 */
import { describe, expect, it } from "vitest";

import { buildDashboardModel } from "@/features/dashboard/model";
import type { DashboardData, DashboardSubscriptionItem } from "@/features/dashboard/types";
import type { PaymentItem } from "@/features/payments/types";
import type { BillingCycle, SubscriptionStatus } from "@/lib/domain/billing";
import {
  categoryBreakdown,
  latestPayments,
  monthlyPaymentsSeries,
  overdueRenewals,
  statusDistribution,
  summarizeDashboard,
  upcomingRenewals,
  type DashboardPayment,
  type DashboardSubscription,
} from "@/lib/domain/dashboard";
import { todayInMadrid } from "@/lib/domain/dates";
import { formatEUR } from "@/lib/domain/money";

// -----------------------------------------------------------------------------
// Referencia independiente
// -----------------------------------------------------------------------------

const MULTIPLIER: Record<BillingCycle, number> = { monthly: 12, quarterly: 4, semiannual: 2, yearly: 1 };
const DAY_MS = 86_400_000;

function utc(date: string): number {
  const [y, m, d] = date.split("-").map(Number);
  return Date.UTC(y ?? 0, (m ?? 1) - 1, d ?? 1);
}

function iso(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

function refHalfUpDiv12(annual: number): number {
  // Entero: floor((2a + 12) / 24) = half-up de a / 12 para a ≥ 0.
  return Math.floor((2 * annual + 12) / 24);
}

function refMonthKeys(today: string, months: number): string[] {
  const [y, m] = today.split("-").map(Number);
  const keys: string[] = [];
  for (let i = months - 1; i >= 0; i -= 1) {
    const d = new Date(Date.UTC(y ?? 0, (m ?? 1) - 1 - i, 1));
    keys.push(d.toISOString().slice(0, 7));
  }
  return keys;
}

/** PRNG determinista (mulberry32). */
function rng(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const CYCLES: BillingCycle[] = ["monthly", "quarterly", "semiannual", "yearly"];
const STATUSES: SubscriptionStatus[] = ["active", "paused", "cancelled"];
const CATS = [
  { id: "c1", name: "Música", color: "#ef4444" },
  { id: "c2", name: "Vídeo", color: "#3b82f6" },
  { id: "c3", name: "Software", color: "#22c55e" },
  null,
];

function randomData(seed: number, today: string) {
  const r = rng(seed);
  const pick = <T>(list: readonly T[]): T => list[Math.floor(r() * list.length)] as T;
  const subs: DashboardSubscription[] = Array.from({ length: 1 + Math.floor(r() * 25) }, (_, i) => ({
    id: `s${String(i).padStart(3, "0")}`,
    name: `Sub ${Math.floor(r() * 6)}`,
    amountCents: 1 + Math.floor(r() * 9_999_999),
    billingCycle: pick(CYCLES),
    status: pick(STATUSES),
    nextBillingDate: iso(utc(today) + Math.floor(r() * 90 - 45) * DAY_MS),
    category: pick(CATS),
  }));
  const payments: DashboardPayment[] = Array.from({ length: Math.floor(r() * 60) }, (_, i) => ({
    id: `p${String(i).padStart(3, "0")}`,
    amountCents: 1 + Math.floor(r() * 500_000),
    paymentDate: iso(utc(today) - Math.floor(r() * 500) * DAY_MS),
    createdAt: new Date(utc(today) + i * 1000).toISOString(),
  }));
  return { subs, payments };
}

describe("dashboard frente a la referencia independiente (datos aleatorios con semilla)", () => {
  const todays = ["2026-12-04", "2027-01-01", "2028-02-29", "2026-03-31", "2026-12-31"];
  for (const today of todays) {
    for (let seed = 1; seed <= 40; seed += 1) {
      it(`hoy ${today}, semilla ${seed}`, () => {
        const { subs, payments } = randomData(seed * 7919 + utc(today), today);
        const result = summarizeDashboard(subs, payments, today);
        const active = subs.filter((s) => s.status === "active");

        // Estimados: suma de anuales en céntimos y / 12 una vez, half-up.
        const annual = active.reduce((t, s) => t + s.amountCents * MULTIPLIER[s.billingCycle], 0);
        expect(result.subscriptions.annualCents).toBe(annual);
        expect(result.subscriptions.monthlyCents).toBe(refHalfUpDiv12(annual));

        // Registrado: mes y año naturales de hoy por la fecha de pago.
        const month = today.slice(0, 7);
        const year = today.slice(0, 4);
        const notFuture = payments.filter((p) => p.paymentDate <= today);
        expect(result.paidThisMonthCents).toBe(
          notFuture.filter((p) => p.paymentDate.startsWith(month)).reduce((t, p) => t + p.amountCents, 0),
        );
        expect(result.paymentsThisMonth).toBe(notFuture.filter((p) => p.paymentDate.startsWith(month)).length);
        expect(result.paidThisYearCents).toBe(
          notFuture.filter((p) => p.paymentDate.startsWith(year)).reduce((t, p) => t + p.amountCents, 0),
        );

        // Próximas (0..30 incluidos) y vencidas (< hoy), solo activas.
        const limit = utc(today) + 30 * DAY_MS;
        const upcomingRef = active
          .filter((s) => utc(s.nextBillingDate) >= utc(today) && utc(s.nextBillingDate) <= limit)
          .map((s) => s.id)
          .sort();
        const upcoming = upcomingRenewals(subs, today);
        expect(upcoming.map((u) => u.subscription.id).sort()).toEqual(upcomingRef);
        for (const u of upcoming) {
          expect(u.daysUntil).toBe((utc(u.subscription.nextBillingDate) - utc(today)) / DAY_MS);
        }
        for (let i = 1; i < upcoming.length; i += 1) {
          expect(upcoming[i - 1]!.subscription.nextBillingDate <= upcoming[i]!.subscription.nextBillingDate).toBe(true);
        }
        expect(result.upcomingCount).toBe(upcomingRef.length);
        expect(result.upcomingCents).toBe(upcoming.reduce((t, u) => t + u.subscription.amountCents, 0));
        const overdueRef = active.filter((s) => utc(s.nextBillingDate) < utc(today)).map((s) => s.id);
        expect(
          overdueRenewals(subs, today)
            .map((o) => o.subscription.id)
            .sort(),
        ).toEqual(overdueRef.sort());
        expect(result.overdueCount).toBe(overdueRef.length);

        // Categorías: suma de anuales por grupo = total; sin grupos a 0; mensual de cada grupo half-up.
        const breakdown = categoryBreakdown(subs, { name: "Sin categoría", color: "#94a3b8" });
        expect(breakdown.totalAnnualCents).toBe(annual);
        expect(breakdown.categories.reduce((t, c) => t + c.annualCents, 0)).toBe(annual);
        expect(breakdown.categories.every((c) => c.annualCents > 0)).toBe(true);
        for (const c of breakdown.categories) {
          const ref = active
            .filter((s) => (s.category?.id ?? null) === c.categoryId)
            .reduce((t, s) => t + s.amountCents * MULTIPLIER[s.billingCycle], 0);
          expect(c.annualCents).toBe(ref);
          expect(c.monthlyCents).toBe(refHalfUpDiv12(ref));
        }
        if (annual > 0) {
          expect(Math.abs(breakdown.categories.reduce((t, c) => t + c.share, 0) - 1)).toBeLessThan(1e-9);
        }

        // Evolución: 12 meses naturales consecutivos, totales por mes = referencia.
        for (const months of [6, 12]) {
          const series = monthlyPaymentsSeries(payments, today, months);
          const keys = refMonthKeys(today, months);
          expect(series.map((m) => m.key)).toEqual(keys);
          expect(series.filter((m) => m.current).map((m) => m.key)).toEqual([month]);
          for (const m of series) {
            const inMonth = notFuture.filter((p) => p.paymentDate.startsWith(m.key));
            expect(m.totalCents).toBe(inMonth.reduce((t, p) => t + p.amountCents, 0));
            expect(m.count).toBe(inMonth.length);
          }
        }

        // Estados: el total es coherente.
        const statuses = statusDistribution(subs);
        expect(statuses.reduce((t, s) => t + s.count, 0)).toBe(subs.length);
        expect(Math.abs(statuses.reduce((t, s) => t + s.share, 0) - 1)).toBeLessThan(1e-9);
      });
    }
  }
});

// -----------------------------------------------------------------------------
// Límites de Europe/Madrid
// -----------------------------------------------------------------------------

describe("límites de mes y año en Europe/Madrid", () => {
  const payments: DashboardPayment[] = [
    { id: "a", amountCents: 100, paymentDate: "2026-06-30", createdAt: "2026-06-30T10:00:00Z" },
    { id: "b", amountCents: 200, paymentDate: "2026-07-01", createdAt: "2026-07-01T10:00:00Z" },
    { id: "c", amountCents: 400, paymentDate: "2026-12-31", createdAt: "2026-12-31T10:00:00Z" },
    { id: "d", amountCents: 800, paymentDate: "2027-01-01", createdAt: "2027-01-01T10:00:00Z" },
  ];

  it("verano (UTC+2): 22:30 UTC del 30/06 ya es julio en Madrid", () => {
    const today = todayInMadrid(new Date("2026-06-30T22:30:00Z"));
    expect(today).toBe("2026-07-01");
    const result = summarizeDashboard([], payments.slice(0, 2), today);
    expect(result.paidThisMonthCents).toBe(200);
    expect(result.paidThisYearCents).toBe(300);
    // 21:59 UTC sigue siendo junio.
    const before = todayInMadrid(new Date("2026-06-30T21:59:00Z"));
    expect(before).toBe("2026-06-30");
    expect(summarizeDashboard([], payments.slice(0, 2), before).paidThisMonthCents).toBe(100);
  });

  it("invierno (UTC+1): 23:30 UTC del 31/12 ya es el año siguiente en Madrid", () => {
    const today = todayInMadrid(new Date("2026-12-31T23:30:00Z"));
    expect(today).toBe("2027-01-01");
    const result = summarizeDashboard([], payments, today);
    expect(result.paidThisMonthCents).toBe(800);
    expect(result.paidThisYearCents).toBe(800);
    const series = monthlyPaymentsSeries(payments, today, 12);
    expect(series[0]?.key).toBe("2026-02");
    expect(series.at(-1)?.key).toBe("2027-01");
    expect(series.at(-2)?.totalCents).toBe(400);
    expect(series.at(-1)?.totalCents).toBe(800);
    // 22:59 UTC sigue siendo 2026.
    const before = todayInMadrid(new Date("2026-12-31T22:59:00Z"));
    expect(before).toBe("2026-12-31");
    expect(summarizeDashboard([], payments.slice(0, 3), before).paidThisYearCents).toBe(700);
  });
});

// -----------------------------------------------------------------------------
// Ventana de 30 días en fin de mes y bisiesto
// -----------------------------------------------------------------------------

function due(id: string, nextBillingDate: string, status: SubscriptionStatus = "active"): DashboardSubscription {
  return {
    id,
    name: id,
    amountCents: 100,
    billingCycle: "monthly",
    status,
    nextBillingDate,
    category: null,
  };
}

describe("próximas renovaciones: exactamente 30 y 31 días", () => {
  for (const [today, day30, day31] of [
    ["2028-02-15", "2028-03-16", "2028-03-17"], // bisiesto
    ["2027-02-15", "2027-03-17", "2027-03-18"], // no bisiesto
    ["2026-12-31", "2027-01-30", "2027-01-31"], // cambio de año
    ["2026-03-29", "2026-04-28", "2026-04-29"], // cambio de hora (29/03/2026)
    ["2026-10-25", "2026-11-24", "2026-11-25"], // cambio de hora (25/10/2026)
  ] as const) {
    it(`hoy ${today}: ${day30} entra (30 días) y ${day31} no (31)`, () => {
      const result = upcomingRenewals([due("d31", day31), due("d30", day30), due("d0", today)], today);
      expect(result.map((r) => [r.subscription.id, r.daysUntil])).toEqual([
        ["d0", 0],
        ["d30", 30],
      ]);
      expect(result[0]?.indicator).toBe("today");
      expect(result[1]?.indicator).toBe("upcoming");
    });
  }

  it("ayer es vencida (1 día) y no próxima; empates de fecha por nombre y después por id", () => {
    const today = "2026-12-04";
    const subs = [due("b", "2026-12-03"), due("a", "2026-12-03"), { ...due("z", "2026-12-10"), name: "Mismo" }];
    subs.push({ ...due("y", "2026-12-10"), name: "Mismo" });
    expect(overdueRenewals(subs, today).map((o) => [o.subscription.id, o.daysOverdue])).toEqual([
      ["a", 1],
      ["b", 1],
    ]);
    expect(upcomingRenewals(subs, today).map((u) => u.subscription.id)).toEqual(["y", "z"]);
  });
});

// -----------------------------------------------------------------------------
// Precisión
// -----------------------------------------------------------------------------

describe("precisión en céntimos", () => {
  it("importes máximos y mínimos no pierden céntimos", () => {
    const subs: DashboardSubscription[] = [
      { ...due("max", "2027-01-01"), amountCents: 9_999_999, billingCycle: "monthly" },
      { ...due("min", "2027-01-01"), amountCents: 1, billingCycle: "yearly" },
    ];
    const result = summarizeDashboard(subs, [], "2026-12-04");
    expect(result.subscriptions.annualCents).toBe(9_999_999 * 12 + 1);
    // (119.999.989) / 12 = 9.999.999,083… → 9.999.999
    expect(result.subscriptions.monthlyCents).toBe(9_999_999);
    expect(formatEUR(result.subscriptions.annualCents)).toBe(formatEUR(119_999_989));
  });

  it("muchos pagos de 0,01 € suman exacto", () => {
    const payments: DashboardPayment[] = Array.from({ length: 1000 }, (_, i) => ({
      id: `p${i}`,
      amountCents: 1,
      paymentDate: "2026-12-01",
      createdAt: "2026-12-01T00:00:00Z",
    }));
    expect(summarizeDashboard([], payments, "2026-12-04").paidThisMonthCents).toBe(1000);
  });
});

// -----------------------------------------------------------------------------
// Seed de Ana (a 04/12/2026)
// -----------------------------------------------------------------------------

function seedSub(
  name: string,
  amountCents: number,
  billingCycle: BillingCycle,
  status: SubscriptionStatus,
  nextBillingDate: string,
  category: string | null,
): DashboardSubscriptionItem {
  return {
    id: `id-${name}`,
    name,
    amountCents,
    billingCycle,
    status,
    nextBillingDate,
    category: category ? { id: `c-${category}`, name: category, color: "#123456" } : null,
    startDate: "2024-01-01",
    billingAnchorDay: 1,
  };
}

describe("cifras del seed de Ana a 04/12/2026", () => {
  it("coinciden con el cálculo manual", () => {
    const subscriptions = [
      seedSub("Netflix", 1399, "monthly", "active", "2026-12-15", "Entretenimiento"),
      seedSub("Spotify Premium", 1199, "monthly", "active", "2026-12-31", "Música"),
      seedSub("Notion Plus", 3000, "quarterly", "active", "2027-02-28", "Productividad"),
      seedSub("Claude Pro", 10800, "semiannual", "active", "2027-04-30", "Inteligencia artificial"),
      seedSub("Microsoft 365 Personal", 9900, "yearly", "active", "2027-02-28", "Productividad"),
      seedSub("ChatGPT Plus", 2300, "monthly", "paused", "2026-12-10", "Inteligencia artificial"),
      seedSub("HBO Max", 999, "monthly", "cancelled", "2026-10-20", "Entretenimiento"),
      seedSub("Periódico digital", 4900, "yearly", "active", "2027-12-20", null),
    ];
    const raw: [number, string][] = [
      [1299, "2026-10-15"],
      [1399, "2026-11-15"],
      [1199, "2026-10-31"],
      [1199, "2026-11-30"],
      [3000, "2026-11-30"],
      [10800, "2026-10-31"],
      [9900, "2026-02-28"],
      [999, "2026-09-21"],
    ];
    const payments: DashboardPayment[] = raw.map(([amountCents, paymentDate], i) => ({
      id: `p${i}`,
      amountCents,
      paymentDate,
      createdAt: `${paymentDate}T10:00:00Z`,
    }));
    const data: DashboardData = { subscriptions, payments, latestPayments: [], categories: [] };
    const model = buildDashboardModel(data, "2026-12-04");
    const nbsp = (value: string) => value.replace(/[  ]/g, " ");
    // 167,88 + 143,88 + 120 + 216 + 99 + 49 = 795,76 €/año → 66,3133… → 66,31 €/mes.
    expect(nbsp(model.indicators.annualEstimated)).toBe("795,76 €");
    expect(nbsp(model.indicators.monthlyEstimated)).toBe("66,31 €");
    expect(nbsp(model.indicators.paidThisMonth)).toBe("0,00 €");
    expect(nbsp(model.indicators.paidThisYear)).toBe("297,95 €");
    expect(nbsp(model.indicators.upcomingAmount)).toBe("25,98 €");
    expect(model.upcoming.items.map((i) => i.name)).toEqual(["Netflix", "Spotify Premium"]);
    expect(model.indicators.activeCount).toBe("6");
    expect(model.indicators.activeOfTotal).toBe("de 8 suscripciones");
    expect(model.indicators.pausedCount).toBe("1");
    expect(model.indicators.cancelledCount).toBe("1");
    expect(model.overdue.total).toBe(0);
    // Evolución de 6 meses (jul–dic 2026): septiembre 9,99, octubre 132,98 (12,99 + 11,99 + 108,00), noviembre 55,98.
    const six = model.evolution.periods[6].map((m) => [m.key, nbsp(m.amount)]);
    expect(six).toEqual([
      ["2026-07", "0,00 €"],
      ["2026-08", "0,00 €"],
      ["2026-09", "9,99 €"],
      ["2026-10", "132,98 €"],
      ["2026-11", "55,98 €"],
      ["2026-12", "0,00 €"],
    ]);
  });
});

// -----------------------------------------------------------------------------
// Últimos pagos: mismo orden que la BD (created_at con microsegundos)
// -----------------------------------------------------------------------------

function paymentItem(id: string, paymentDate: string, createdAt: string): PaymentItem {
  return {
    id,
    amountCents: 100,
    paymentDate,
    billingPeriod: paymentDate,
    notes: null,
    createdAt,
    subscription: { id: "s", name: "S", status: "active", category: null },
  };
}

// Regresión H1 etapa 7: falla mientras `latestPayments` compare `created_at` con `Date.parse` (milisegundos).
describe("latestPayments: desempate con la precisión de la BD", () => {
  it("a igual fecha de pago, el created_at más reciente va primero aunque solo difiera en microsegundos", () => {
    // La BD ordena `created_at desc` con microsegundos: «b» (…123456) va antes que «a» (…123123).
    // El id de «a» es mayor, así que un desempate a milisegundos lo pondría primero.
    const a = paymentItem("ffffffff-0000-4000-8000-000000000000", "2026-12-01", "2026-12-01T10:00:00.123123+00:00");
    const b = paymentItem("00000000-0000-4000-8000-000000000000", "2026-12-01", "2026-12-01T10:00:00.123456+00:00");
    expect(latestPayments([a, b]).map((p) => p.id)).toEqual([b.id, a.id]);
    expect(latestPayments([b, a]).map((p) => p.id)).toEqual([b.id, a.id]);
  });
});

// Regresión H1 etapa 7 (iteración 2): PostgREST recorta los ceros finales de la fracción
// (`…:00+00:00`, `…:00.5+00:00`, `…:00.45+00:00`); la comparación de texto debe seguir siendo
// cronológica.
describe("latestPayments: created_at con fracciones de distinta longitud", () => {
  it("ordena cronológicamente sin fracción, con 1, 2 y 6 decimales", () => {
    const stamps = [
      "2026-12-01T10:00:00+00:00",
      "2026-12-01T10:00:00.000001+00:00",
      "2026-12-01T10:00:00.45+00:00",
      "2026-12-01T10:00:00.5+00:00",
      "2026-12-01T10:00:00.512+00:00",
      "2026-12-01T10:00:01+00:00",
    ];
    const items = stamps.map((stamp, index) => paymentItem(`id-${index}`, "2026-12-01", stamp));
    const shuffled = [items[3], items[0], items[5], items[1], items[4], items[2]].filter(
      (item): item is PaymentItem => item !== undefined,
    );
    expect(latestPayments(shuffled, 10).map((p) => p.createdAt)).toEqual([...stamps].reverse());
  });
});
