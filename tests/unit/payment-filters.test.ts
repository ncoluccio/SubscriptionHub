/**
 * Filtros, orden, URL y contadores del historial de pagos (etapa 6, RF-04.3).
 */
import { describe, expect, it } from "vitest";

import {
  DEFAULT_PAYMENT_FILTERS,
  MONTH_LABELS,
  PAYMENT_SORT_LABELS,
  PAYMENT_SORT_OPTIONS,
  applyPaymentFilters,
  buildPaymentsHref,
  filterPayments,
  foldPaymentSearch,
  formatPaymentCount,
  hasActivePaymentFilters,
  normalizePaymentSearch,
  parsePaymentFilters,
  paymentPath,
  paymentYears,
  sortOptionsByName,
  sortPayments,
  type PaymentFilters,
} from "@/features/payments/filters";
import type { PaymentItem } from "@/features/payments/types";

const SUB_NETFLIX = "11111111-1111-4111-8111-111111111111";
const SUB_SPOTIFY = "22222222-2222-4222-8222-222222222222";
const SUB_ICLOUD = "33333333-3333-4333-8333-333333333333";
const CAT_VIDEO = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const CAT_MUSIC = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

function item(
  id: string,
  overrides: Partial<Omit<PaymentItem, "subscription">> & { subscription?: Partial<PaymentItem["subscription"]> } = {},
): PaymentItem {
  const { subscription, ...rest } = overrides;
  return {
    id,
    amountCents: 1000,
    paymentDate: "2026-11-15",
    billingPeriod: "2026-11-15",
    notes: null,
    createdAt: "2026-11-15T10:00:00+00:00",
    ...rest,
    subscription: {
      id: SUB_NETFLIX,
      name: "Netflix",
      status: "active",
      category: { id: CAT_VIDEO, name: "Vídeo", color: "#ef4444" },
      ...subscription,
    },
  };
}

const netflixOct = item("p1", { amountCents: 1299, paymentDate: "2026-10-15", notes: "Precio anterior" });
const netflixNov = item("p2", { amountCents: 1399, paymentDate: "2026-11-15" });
const spotify = item("p3", {
  amountCents: 1199,
  paymentDate: "2026-11-30",
  notes: "Pagado con descuento",
  subscription: { id: SUB_SPOTIFY, name: "Música Plus", category: { id: CAT_MUSIC, name: "Música", color: "#ec4899" } },
});
const icloud = item("p4", {
  amountCents: 99,
  paymentDate: "2025-12-31",
  subscription: { id: SUB_ICLOUD, name: "iCloud", status: "cancelled", category: null },
});
const ALL = [netflixOct, netflixNov, spotify, icloud];

const IDS = { subscriptionIds: [SUB_NETFLIX, SUB_SPOTIFY, SUB_ICLOUD], categoryIds: [CAT_VIDEO, CAT_MUSIC] };

function filters(overrides: Partial<PaymentFilters> = {}): PaymentFilters {
  return { ...DEFAULT_PAYMENT_FILTERS, ...overrides };
}

function ids(payments: readonly PaymentItem[]): string[] {
  return payments.map((payment) => payment.id);
}

describe("parámetros de la URL", () => {
  it("lee todos los filtros válidos", () => {
    expect(
      parsePaymentFilters(
        {
          q: "  netflix ",
          subscription: SUB_NETFLIX,
          category: CAT_VIDEO,
          from: "2026-01-01",
          to: "2026-12-31",
          month: "11",
          year: "2026",
          sort: "amount-asc",
        },
        IDS,
      ),
    ).toEqual({
      q: "netflix",
      subscription: SUB_NETFLIX,
      category: CAT_VIDEO,
      from: "2026-01-01",
      to: "2026-12-31",
      month: 11,
      year: 2026,
      sort: "amount-asc",
    });
  });

  it("ignora los valores no válidos", () => {
    expect(
      parsePaymentFilters(
        {
          subscription: "99999999-9999-4999-8999-999999999999",
          category: "ajena",
          from: "2026-02-30",
          to: "mañana",
          month: "13",
          year: "26",
          sort: "random",
        },
        IDS,
      ),
    ).toEqual(DEFAULT_PAYMENT_FILTERS);
    expect(parsePaymentFilters({ month: "0", year: "20260" }, IDS)).toMatchObject({ month: null, year: null });
    expect(parsePaymentFilters({ month: "1.5", year: "-2026" }, IDS)).toMatchObject({ month: null, year: null });
  });

  it("acepta «Sin categoría» y el primer valor de un parámetro repetido", () => {
    expect(parsePaymentFilters({ category: "none", sort: ["name-desc", "date-asc"] }, IDS)).toMatchObject({
      category: "none",
      sort: "name-desc",
    });
  });

  it("recorta la búsqueda a 100 caracteres", () => {
    expect(normalizePaymentSearch("x".repeat(150))).toHaveLength(100);
    expect(normalizePaymentSearch(undefined)).toBe("");
  });

  it("construye la URL sin los valores por defecto y la ida y vuelta conserva los filtros", () => {
    expect(buildPaymentsHref(DEFAULT_PAYMENT_FILTERS)).toBe("/payments");
    const value = filters({
      q: "netflix",
      subscription: SUB_NETFLIX,
      category: "none",
      from: "2026-01-01",
      to: "2026-06-30",
      month: 3,
      year: 2026,
      sort: "name-asc",
    });
    const href = buildPaymentsHref(value);
    expect(href).toBe(
      `/payments?q=netflix&subscription=${SUB_NETFLIX}&category=none&from=2026-01-01&to=2026-06-30&month=3&year=2026&sort=name-asc`,
    );
    const params = Object.fromEntries(new URL(href, "http://localhost").searchParams);
    expect(parsePaymentFilters(params, IDS)).toEqual(value);
  });

  it("indica si hay filtros activos (el orden no cuenta)", () => {
    expect(hasActivePaymentFilters(filters({ sort: "amount-asc" }))).toBe(false);
    expect(hasActivePaymentFilters(filters({ q: "  " }))).toBe(false);
    expect(hasActivePaymentFilters(filters({ q: "x" }))).toBe(true);
    expect(hasActivePaymentFilters(filters({ month: 1 }))).toBe(true);
    expect(hasActivePaymentFilters(filters({ year: 2026 }))).toBe(true);
    expect(hasActivePaymentFilters(filters({ to: "2026-01-01" }))).toBe(true);
  });

  it("ruta del detalle", () => {
    expect(paymentPath("abc")).toBe("/payments/abc");
  });
});

describe("filtros combinables", () => {
  it("busca por nombre de la suscripción u observaciones sin mayúsculas ni acentos", () => {
    expect(ids(filterPayments(ALL, filters({ q: "MUSICA" })))).toEqual(["p3"]);
    expect(ids(filterPayments(ALL, filters({ q: "descuento" })))).toEqual(["p3"]);
    expect(ids(filterPayments(ALL, filters({ q: "anterior" })))).toEqual(["p1"]);
    expect(foldPaymentSearch("Música")).toBe("musica");
  });

  it("filtra por suscripción y por categoría (incluida «Sin categoría»)", () => {
    expect(ids(filterPayments(ALL, filters({ subscription: SUB_NETFLIX })))).toEqual(["p1", "p2"]);
    expect(ids(filterPayments(ALL, filters({ category: CAT_MUSIC })))).toEqual(["p3"]);
    expect(ids(filterPayments(ALL, filters({ category: "none" })))).toEqual(["p4"]);
  });

  it("filtra por rango de fechas de pago con ambos extremos incluidos", () => {
    expect(ids(filterPayments(ALL, filters({ from: "2026-11-15", to: "2026-11-30" })))).toEqual(["p2", "p3"]);
    expect(ids(filterPayments(ALL, filters({ to: "2025-12-31" })))).toEqual(["p4"]);
  });

  it("filtra por mes y año de la fecha de pago", () => {
    expect(ids(filterPayments(ALL, filters({ month: 11 })))).toEqual(["p2", "p3"]);
    expect(ids(filterPayments(ALL, filters({ year: 2025 })))).toEqual(["p4"]);
    expect(ids(filterPayments(ALL, filters({ month: 12, year: 2026 })))).toEqual([]);
  });

  it("combina búsqueda, suscripción, fechas y orden", () => {
    const result = applyPaymentFilters(
      ALL,
      filters({ subscription: SUB_NETFLIX, from: "2026-01-01", year: 2026, sort: "date-asc" }),
    );
    expect(ids(result)).toEqual(["p1", "p2"]);
  });
});

describe("orden", () => {
  it("por defecto, fecha de pago descendente", () => {
    expect(ids(applyPaymentFilters(ALL, DEFAULT_PAYMENT_FILTERS))).toEqual(["p3", "p2", "p1", "p4"]);
  });

  it.each([
    ["date-asc", ["p4", "p1", "p2", "p3"]],
    ["amount-desc", ["p2", "p1", "p3", "p4"]],
    ["amount-asc", ["p4", "p3", "p1", "p2"]],
    ["name-asc", ["p4", "p3", "p2", "p1"]],
    ["name-desc", ["p2", "p1", "p3", "p4"]],
  ] as const)("%s", (sort, expected) => {
    expect(ids(sortPayments(ALL, sort))).toEqual(expected);
  });

  it("desempata de forma estable por fecha de pago, created_at e id", () => {
    const a = item("a", { createdAt: "2026-11-15T10:00:00+00:00" });
    const b = item("b", { createdAt: "2026-11-15T11:00:00+00:00" });
    const c = item("c", { createdAt: "2026-11-15T11:00:00+00:00" });
    const older = item("z", { paymentDate: "2026-11-14" });
    expect(ids(sortPayments([a, older, c, b], "date-desc"))).toEqual(["c", "b", "a", "z"]);
    expect(ids(sortPayments([c, b, a, older], "date-asc"))).toEqual(["z", "a", "b", "c"]);
    // Mismo importe: el más reciente primero.
    expect(ids(sortPayments([older, a, b], "amount-asc"))).toEqual(["b", "a", "z"]);
  });

  it("no modifica la lista original", () => {
    const list = [netflixOct, netflixNov];
    sortPayments(list, "date-desc");
    expect(ids(list)).toEqual(["p1", "p2"]);
  });

  it("tiene una etiqueta en español por orden", () => {
    for (const sort of PAYMENT_SORT_OPTIONS) expect(PAYMENT_SORT_LABELS[sort]).toBeTruthy();
    expect(MONTH_LABELS).toHaveLength(12);
  });
});

describe("contador, años y opciones", () => {
  it("formatea el contador", () => {
    expect(formatPaymentCount(0, 0)).toBe("0 pagos");
    expect(formatPaymentCount(1, 1)).toBe("1 pago");
    expect(formatPaymentCount(3, 3)).toBe("3 pagos");
    expect(formatPaymentCount(2, 10)).toBe("2 de 10 pagos");
  });

  it("años con pagos en orden descendente y sin repetir", () => {
    expect(paymentYears(ALL)).toEqual([2026, 2025]);
    expect(paymentYears([])).toEqual([]);
  });

  it("ordena las opciones por nombre en español", () => {
    expect(sortOptionsByName([{ name: "Zeta" }, { name: "ábaco" }, { name: "Beta" }]).map((o) => o.name)).toEqual([
      "ábaco",
      "Beta",
      "Zeta",
    ]);
  });
});
