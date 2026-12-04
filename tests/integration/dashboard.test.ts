/**
 * Dashboard (etapa 7) contra el Supabase local, con las consultas reales del dashboard
 * (`loadDashboardData`) y el modelo que pinta la interfaz (`buildDashboardModel`), con la
 * sesión real de cada usuario (clave publicable, RLS). Los pagos se registran con la RPC
 * `register_subscription_payment` (la única vía desde la etapa 6), con fechas de pago pasadas
 * (≥ inicio) para cubrir varios meses y años. "Hoy" es el real en Europe/Madrid: todas las
 * fechas se calculan a partir de él con el dominio, así que el test no depende del día.
 *
 * Solo se sustituye la fábrica del cliente de servidor (`@/lib/supabase/server`, que depende
 * de las cookies de Next), que estos tests no usan: las consultas reciben el cliente.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { buildDashboardModel, type DashboardModel } from "@/features/dashboard/model";
import { dashboardPaymentsPage, dashboardSubscriptionsPage, loadDashboardData } from "@/features/dashboard/queries";
import type { DashboardData } from "@/features/dashboard/types";
import { CYCLE_MONTHS, getRenewalDate, type BillingCycle } from "@/lib/domain/billing";
import { monthKey, paymentsRangeStart, shiftMonth } from "@/lib/domain/dashboard";
import { addDays, daysInMonth, parseIsoDate, toIsoDate, todayInMadrid } from "@/lib/domain/dates";
import { formatEUR } from "@/lib/domain/money";
import { fetchAllRows } from "@/lib/supabase/fetch-all";

import {
  callRegisterPayment,
  createAnonClient,
  createTestUser,
  deleteAllUserData,
  insertCategory,
  insertSubscription,
  type TestUser,
} from "./helpers/supabase";

vi.mock("@/lib/supabase/server", () => ({
  createClient: () => Promise.reject(new Error("no se usa en estos tests")),
}));

const today = todayInMadrid();
const todayParts = parseIsoDate(today) ?? { year: 0, month: 0, day: 0 };
const thisMonth = { year: todayParts.year, month: todayParts.month };

/** Fecha de inicio cuya renovación número n (n ≥ 1) es exactamente `target` (calendario D5). */
function startFor(target: string, cycle: BillingCycle): { start: string; anchor: number } {
  const parts = parseIsoDate(target);
  if (!parts) throw new Error(`Fecha no válida: ${target}`);
  for (let n = 1; n <= 12; n += 1) {
    const month = shiftMonth(parts, -n * CYCLE_MONTHS[cycle]);
    for (let day = daysInMonth(month.year, month.month); day >= 1; day -= 1) {
      const start = toIsoDate({ ...month, day });
      if (getRenewalDate(start, cycle, n) === target) return { start, anchor: day };
    }
  }
  throw new Error(`Sin fecha de inicio para ${target}`);
}

/** Suscripción con la renovación pendiente almacenada exactamente en `nextBillingDate`. */
async function subscriptionDue(
  user: TestUser,
  fixture: {
    name: string;
    amount: number;
    cycle: BillingCycle;
    nextBillingDate: string;
    categoryId?: string | null;
    status?: "active" | "paused" | "cancelled";
  },
) {
  const { start, anchor } = startFor(fixture.nextBillingDate, fixture.cycle);
  const status = fixture.status ?? "active";
  return insertSubscription(user, {
    name: fixture.name,
    amount: fixture.amount,
    billing_cycle: fixture.cycle,
    start_date: start,
    billing_anchor_day: anchor,
    next_billing_date: fixture.nextBillingDate,
    category_id: fixture.categoryId ?? null,
    status,
    cancelled_at: status === "cancelled" ? new Date().toISOString() : null,
  });
}

/** Registra el pago del periodo indicado con la RPC (lanza si falla). */
async function pay(user: TestUser, subscriptionId: string, period: string, amount: number, paymentDate: string) {
  const { data, error } = await callRegisterPayment(user.client, {
    subscriptionId,
    billingPeriod: period,
    amount,
    paymentDate,
  });
  if (error) throw new Error(`No se pudo registrar el pago ${period}: ${error.message}`);
  return data;
}

async function cancel(user: TestUser, subscriptionId: string) {
  const { error } = await user.client
    .from("subscriptions")
    .update({ status: "cancelled", cancelled_at: new Date().toISOString() })
    .eq("id", subscriptionId);
  if (error) throw new Error(`No se pudo cancelar: ${error.message}`);
}

async function load(user: TestUser): Promise<{ data: DashboardData; model: DashboardModel }> {
  const result = await loadDashboardData(user.client, user.id, today);
  if (!result.ok) throw new Error(`El dashboard no cargó: ${result.error}`);
  return { data: result.data, model: buildDashboardModel(result.data, today) };
}

/** Gasto anual estimado de las activas leídas (céntimos), para comparar antes y después. */
function annualOf({ data }: { data: DashboardData }): number {
  return data.subscriptions
    .filter((subscription) => subscription.status === "active")
    .reduce(
      (total, subscription) => total + subscription.amountCents * (12 / CYCLE_MONTHS[subscription.billingCycle]),
      0,
    );
}

function monthlyFromAnnual(annualCents: number): number {
  // Half-up al céntimo (RN-04), calculado aquí de forma independiente.
  return Math.round(annualCents / 12);
}

/** Pago registrado por el fixture (oráculo independiente de las sumas del dominio). */
interface PaidFixture {
  date: string;
  cents: number;
}

let owner: TestUser;
let other: TestUser;
const paid: PaidFixture[] = [];
const ids: Record<string, string> = {};
let musicId = "";
let videoId = "";
let actualNext = "";

beforeAll(async () => {
  [owner, other] = await Promise.all([createTestUser("dashboard-a"), createTestUser("dashboard-b")]);
  const music = await insertCategory(owner, { name: "Música dashboard", color: "#ef4444" });
  const video = await insertCategory(owner, { name: "Vídeo dashboard", color: "#3b82f6" });
  musicId = music.id;
  videoId = video.id;

  // Las 4 periodicidades y los 3 estados; próximas (0, 7 y 30 días), una a 31 días y una vencida.
  const fixtures = [
    { key: "quarterly", name: "Trimestral hoy", amount: 10, cycle: "quarterly", next: today, category: videoId },
    {
      key: "semiannual",
      name: "Semestral 30",
      amount: 30,
      cycle: "semiannual",
      next: addDays(today, 30),
      category: null,
    },
    { key: "yearly", name: "Anual 31", amount: 120, cycle: "yearly", next: addDays(today, 31), category: musicId },
    {
      key: "overdue",
      name: "Mensual vencida",
      amount: 5,
      cycle: "monthly",
      next: addDays(today, -10),
      category: videoId,
    },
    { key: "soon", name: "Mensual 7", amount: 7, cycle: "monthly", next: addDays(today, 7), category: musicId },
    {
      key: "paused",
      name: "Pausada",
      amount: 99,
      cycle: "monthly",
      next: addDays(today, 2),
      category: musicId,
      status: "paused",
    },
    {
      key: "cancelled",
      name: "Cancelada",
      amount: 50,
      cycle: "quarterly",
      next: addDays(today, 3),
      category: null,
      status: "cancelled",
    },
  ] as const;
  for (const fixture of fixtures) {
    const row = await subscriptionDue(owner, {
      name: fixture.name,
      amount: fixture.amount,
      cycle: fixture.cycle,
      nextBillingDate: fixture.next,
      categoryId: fixture.category,
      status: "status" in fixture ? fixture.status : "active",
    });
    ids[fixture.key] = row.id;
  }

  // Histórico: mensual desde hace 14 meses (día 10), 13 pagos con la fecha de su renovación
  // (varios meses y dos años; los 2 primeros, anteriores al rango de 12 meses), con cambio de
  // precio a mitad y, al final, CANCELADA: sus pagos siguen contando.
  const historyStart = toIsoDate({ ...shiftMonth(thisMonth, -14), day: 10 });
  const history = await insertSubscription(owner, {
    name: "Histórico",
    amount: 10,
    billing_cycle: "monthly",
    start_date: historyStart,
    billing_anchor_day: 10,
    next_billing_date: getRenewalDate(historyStart, "monthly", 1),
    category_id: musicId,
  });
  ids.history = history.id;
  for (let n = 1; n <= 13; n += 1) {
    const period = getRenewalDate(historyStart, "monthly", n);
    const cents = n <= 6 ? 1000 : 1250;
    await pay(owner, history.id, period, cents / 100, period);
    paid.push({ date: period, cents });
  }
  await cancel(owner, history.id);

  // Actual: mensual de 9,99 € con su primera renovación ya llegada, pagada hoy.
  const actualTarget = today;
  const actualStart = startFor(actualTarget, "monthly");
  const actual = await insertSubscription(owner, {
    name: "Actual",
    amount: 9.99,
    billing_cycle: "monthly",
    start_date: actualStart.start,
    billing_anchor_day: actualStart.anchor,
    next_billing_date: actualTarget,
    category_id: musicId,
  });
  ids.actual = actual.id;
  const result = await pay(owner, actual.id, actualTarget, 9.99, today);
  actualNext = result.next_billing_date;
  paid.push({ date: today, cents: 999 });

  // Otra cuenta con sus propios datos (no deben aparecer en el dashboard de la primera).
  const foreign = await subscriptionDue(other, {
    name: "Ajena",
    amount: 77,
    cycle: "monthly",
    nextBillingDate: addDays(today, 1),
  });
  await pay(other, foreign.id, addDays(today, 1), 77, today);
}, 120_000);

afterAll(async () => {
  await Promise.all([deleteAllUserData(owner), deleteAllUserData(other)]);
});

describe("consultas del dashboard con datos reales", () => {
  it("lee todas las suscripciones con su categoría y solo los pagos de los últimos 12 meses", async () => {
    const { data } = await load(owner);
    expect(data.subscriptions).toHaveLength(9);
    expect(data.subscriptions.find((subscription) => subscription.id === ids.soon)?.category).toEqual({
      id: musicId,
      name: "Música dashboard",
      color: "#ef4444",
    });
    const from = paymentsRangeStart(today);
    const expected = paid.filter((payment) => payment.date >= from && payment.date <= today);
    expect(expected.length).toBe(paid.length - 2);
    expect(data.payments).toHaveLength(expected.length);
    expect(data.payments.every((payment) => payment.paymentDate >= from)).toBe(true);
    // Todas las categorías propias (las 10 predeterminadas y las 2 del test) para el formulario.
    expect(data.categories.map((category) => category.id)).toEqual(expect.arrayContaining([musicId, videoId]));
  });

  it("indicadores estimados: solo activas, sumando costes anuales y dividiendo al final", async () => {
    const { model } = await load(owner);
    // Activas: trimestral 10 € (4.000) + semestral 30 € (6.000) + anual 120 € (12.000) +
    // vencida 5 € (6.000) + mensual 7 € (8.400) + actual 9,99 € (11.988).
    const annual = 4000 + 6000 + 12_000 + 6000 + 8400 + 11_988;
    expect(model.indicators.annualEstimated).toBe(formatEUR(annual));
    expect(model.indicators.monthlyEstimated).toBe(formatEUR(monthlyFromAnnual(annual)));
    expect(model.indicators.activeCount).toBe("6");
    expect(model.indicators.activeOfTotal).toBe("de 9 suscripciones");
    expect(model.indicators.pausedCount).toBe("1");
    expect(model.indicators.cancelledCount).toBe("2");
  });

  it("indicadores registrados: pagado este mes y este año, también de canceladas", async () => {
    const { model } = await load(owner);
    const monthPrefix = monthKey(thisMonth);
    const month = paid.filter((payment) => payment.date.startsWith(monthPrefix));
    const year = paid.filter((payment) => payment.date.startsWith(`${todayParts.year}-`));
    expect(model.indicators.paidThisMonth).toBe(formatEUR(month.reduce((total, payment) => total + payment.cents, 0)));
    expect(model.indicators.paymentsThisMonth).toBe(`${month.length} ${month.length === 1 ? "pago" : "pagos"}`);
    expect(model.indicators.paidThisYear).toBe(formatEUR(year.reduce((total, payment) => total + payment.cents, 0)));
  });

  it("gasto por categoría con sus colores y «Sin categoría»", async () => {
    const { model } = await load(owner);
    const byName = Object.fromEntries(model.categories.slices.map((slice) => [slice.name, slice]));
    expect(byName["Música dashboard"]).toMatchObject({ value: 12_000 + 8400 + 11_988, color: "#ef4444" });
    expect(byName["Vídeo dashboard"]).toMatchObject({ value: 4000 + 6000, color: "#3b82f6" });
    expect(byName["Sin categoría"]).toMatchObject({ value: 6000, color: "#94a3b8" });
    expect(model.categories.slices).toHaveLength(3);
    expect(model.categories.slices.map((slice) => slice.name)).toEqual([
      "Música dashboard",
      "Vídeo dashboard",
      "Sin categoría",
    ]);
  });

  it("evolución de 12 meses: pagos reales por mes, 0 en los meses vacíos, el actual en curso", async () => {
    const { model } = await load(owner);
    const months = model.evolution.periods[12];
    expect(months).toHaveLength(12);
    for (const month of months) {
      const expected = paid
        .filter((payment) => payment.date.startsWith(month.key))
        .reduce((total, payment) => total + payment.cents, 0);
      expect(month.value, month.key).toBe(expected);
    }
    expect(months[11]).toMatchObject({ key: monthKey(thisMonth), current: true });
    expect(model.evolution.periods[6].map((month) => month.key)).toEqual(months.slice(6).map((month) => month.key));
  });

  it("próximas renovaciones: activas de hoy a hoy + 30, ordenadas, sin inactivas ni vencidas", async () => {
    const { model } = await load(owner);
    const expected = [
      { name: "Trimestral hoy", date: today },
      { name: "Mensual 7", date: addDays(today, 7) },
      { name: "Semestral 30", date: addDays(today, 30) },
    ];
    if (actualNext <= addDays(today, 30)) expected.push({ name: "Actual", date: actualNext });
    expected.sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name, "es"));
    expect(model.upcoming.total).toBe(expected.length);
    expect(model.upcoming.items.map((item) => [item.name, item.dateIso])).toEqual(
      expected.map((item) => [item.name, item.date]),
    );
    expect(model.upcoming.items[0]).toMatchObject({ daysText: "Hoy", group: "Renueva hoy" });
    const names = model.upcoming.items.map((item) => item.name);
    expect(names).not.toContain("Anual 31");
    expect(names).not.toContain("Pausada");
    expect(names).not.toContain("Cancelada");
    expect(names).not.toContain("Mensual vencida");
  });

  it("vencidas: la activa con la renovación anterior a hoy, con su importe y días", async () => {
    const { model } = await load(owner);
    expect(model.overdue.total).toBe(1);
    expect(model.overdue.items[0]).toMatchObject({ name: "Mensual vencida", daysText: "hace 10 días" });
    expect(model.overdue.items[0]?.amount).toBe(formatEUR(500));
    expect(model.indicators.overdueCount).toBe("1");
  });

  it("últimos pagos: los 5 más recientes de todo el historial", async () => {
    const { model } = await load(owner);
    const expected = [...paid].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5);
    expect(model.latestPayments.map((payment) => payment.dateIso)).toEqual(expected.map((payment) => payment.date));
    expect(model.latestPayments[0]).toMatchObject({ subscriptionName: "Actual", amount: formatEUR(999) });
  });

  it("los últimos pagos pueden ser anteriores al rango de 12 meses", async () => {
    const old = await createTestUser("dashboard-old");
    try {
      const start = toIsoDate({ ...shiftMonth(thisMonth, -30), day: 10 });
      const subscription = await insertSubscription(old, {
        name: "Antigua",
        amount: 3,
        billing_cycle: "monthly",
        start_date: start,
        billing_anchor_day: 10,
        next_billing_date: getRenewalDate(start, "monthly", 1),
      });
      for (const n of [1, 2]) {
        const period = getRenewalDate(start, "monthly", n);
        await pay(old, subscription.id, period, 3, period);
      }
      const { data, model } = await load(old);
      expect(data.payments).toEqual([]);
      expect(model.latestPayments.map((payment) => payment.dateIso)).toEqual([
        getRenewalDate(start, "monthly", 2),
        getRenewalDate(start, "monthly", 1),
      ]);
      expect(model.evolution.periods[12].every((month) => month.value === 0)).toBe(true);
      expect(model.indicators.paidThisYear).toBe(formatEUR(0));
    } finally {
      await deleteAllUserData(old);
    }
  });

  it("no omite filas al paginar: con páginas de 2 filas el resultado es el mismo", async () => {
    const from = paymentsRangeStart(today);
    const [allPayments, pagedPayments, allSubscriptions, pagedSubscriptions] = await Promise.all([
      fetchAllRows(dashboardPaymentsPage(owner.client, owner.id, from, today)),
      fetchAllRows(dashboardPaymentsPage(owner.client, owner.id, from, today), 2),
      fetchAllRows(dashboardSubscriptionsPage(owner.client, owner.id)),
      fetchAllRows(dashboardSubscriptionsPage(owner.client, owner.id), 2),
    ]);
    expect(pagedPayments.data?.map((row) => row.id)).toEqual(allPayments.data?.map((row) => row.id));
    expect(pagedPayments.data).toHaveLength(paid.length - 2);
    expect(new Set(pagedPayments.data?.map((row) => row.id)).size).toBe(paid.length - 2);
    expect(pagedSubscriptions.data?.map((row) => row.id)).toEqual(allSubscriptions.data?.map((row) => row.id));
    expect(pagedSubscriptions.data).toHaveLength(9);
  });
});

describe("seguridad del dashboard", () => {
  it("cada usuario solo ve sus datos: nada de la otra cuenta", async () => {
    const { data } = await load(owner);
    expect(data.subscriptions.map((subscription) => subscription.name)).not.toContain("Ajena");
    expect(data.latestPayments.every((payment) => payment.subscription.name !== "Ajena")).toBe(true);

    const foreign = await load(other);
    expect(foreign.data.subscriptions.map((subscription) => subscription.name)).toEqual(["Ajena"]);
    expect(foreign.data.categories.map((category) => category.id)).not.toContain(musicId);
    expect(foreign.data.payments.map((payment) => payment.amountCents)).toEqual([7700]);
    expect(foreign.data.latestPayments.map((payment) => payment.subscription.name)).toEqual(["Ajena"]);
  });

  it("pedir el dashboard de otra cuenta con su id no devuelve nada (RLS)", async () => {
    const result = await loadDashboardData(other.client, owner.id, today);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data).toEqual({ subscriptions: [], payments: [], latestPayments: [], categories: [] });
  });

  it("sin sesión no se lee nada: estado de error, no ceros", async () => {
    const result = await loadDashboardData(createAnonClient(), owner.id, today);
    expect(result.ok).toBe(false);
  });
});

describe("actualización tras los cambios", () => {
  let user: TestUser;
  let categoryId = "";
  const sub: Record<string, string> = {};

  beforeAll(async () => {
    user = await createTestUser("dashboard-updates");
    const category = await insertCategory(user, { name: "Streaming", color: "#14b8a6" });
    categoryId = category.id;
    sub.overdue = (
      await subscriptionDue(user, {
        name: "Vencida",
        amount: 5,
        cycle: "monthly",
        nextBillingDate: addDays(today, -3),
        categoryId,
      })
    ).id;
    sub.edit = (
      await subscriptionDue(user, {
        name: "Editable",
        amount: 10,
        cycle: "monthly",
        nextBillingDate: addDays(today, 5),
        categoryId,
      })
    ).id;
    sub.cancel = (
      await subscriptionDue(user, {
        name: "Cancelable",
        amount: 20,
        cycle: "yearly",
        nextBillingDate: addDays(today, 10),
      })
    ).id;
  }, 60_000);

  afterAll(async () => {
    await deleteAllUserData(user);
  });

  it("registrar el pago de una vencida la quita de vencidas y suma a lo pagado", async () => {
    const before = await load(user);
    expect(before.model.overdue.items.map((item) => item.name)).toEqual(["Vencida"]);
    expect(before.model.indicators.paidThisMonth).toBe(formatEUR(0));

    const result = await pay(user, sub.overdue ?? "", addDays(today, -3), 5, today);

    const after = await load(user);
    expect(after.model.overdue.total).toBe(0);
    expect(after.model.indicators.paidThisMonth).toBe(formatEUR(500));
    expect(after.model.latestPayments[0]).toMatchObject({ subscriptionName: "Vencida", dateIso: today });
    const inUpcoming = after.model.upcoming.items.some((item) => item.name === "Vencida");
    expect(inUpcoming).toBe(result.next_billing_date <= addDays(today, 30));
  });

  it("editar el importe de una suscripción cambia el gasto estimado", async () => {
    const before = await load(user);
    const { error } = await user.client
      .from("subscriptions")
      .update({ amount: 12.5 })
      .eq("id", sub.edit ?? "");
    expect(error).toBeNull();
    const after = await load(user);
    // 10,00 → 12,50 € mensual: +30,00 €/año.
    expect(after.data.subscriptions.find((item) => item.id === sub.edit)?.amountCents).toBe(1250);
    expect(annualOf(after)).toBe(annualOf(before) + 3000);
  });

  it("cancelar una suscripción la quita de las próximas renovaciones y del gasto", async () => {
    const before = await load(user);
    await cancel(user, sub.cancel ?? "");
    const after = await load(user);
    expect(after.model.upcoming.items.map((item) => item.name)).not.toContain("Cancelable");
    expect(after.model.indicators.cancelledCount).toBe("1");
    expect(after.model.indicators.activeCount).toBe("2");
    // 20,00 € anual menos.
    expect(annualOf(after)).toBe(annualOf(before) - 2000);
  });

  it("editar una categoría cambia su nombre y su color en el gráfico y en los listados", async () => {
    const { error } = await user.client
      .from("categories")
      .update({ name: "Vídeo y música", color: "#8b5cf6" })
      .eq("id", categoryId);
    expect(error).toBeNull();
    const after = await load(user);
    expect(after.model.categories.slices.map((slice) => [slice.name, slice.color])).toEqual([
      ["Vídeo y música", "#8b5cf6"],
    ]);
    const editable = after.model.upcoming.items.find((item) => item.name === "Editable");
    expect(editable).toMatchObject({ categoryName: "Vídeo y música", categoryColor: "#8b5cf6" });
  });
});
