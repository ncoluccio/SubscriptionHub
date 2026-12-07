import { describe, expect, it } from "vitest";

import {
  DEFAULT_FILTERS,
  SORT_LABELS,
  SORT_OPTIONS,
  applySubscriptionFilters,
  buildSubscriptionsHref,
  filterSubscriptions,
  foldForSearch,
  formatSubscriptionCount,
  hasActiveFilters,
  normalizeSearchQuery,
  parseSubscriptionFilters,
  sortByName,
  sortSubscriptions,
  subscriptionPath,
  type FilterableSubscription,
  type SubscriptionFilters,
} from "@/features/subscriptions/filters";

const MUSIC = "11111111-1111-4111-8111-111111111111";
const VIDEO = "22222222-2222-4222-8222-222222222222";

function sub(overrides: Partial<FilterableSubscription> & { id: string; name: string }): FilterableSubscription {
  return {
    amountCents: 1000,
    billingCycle: "monthly",
    status: "active",
    nextBillingDate: "2027-01-01",
    category: null,
    ...overrides,
  };
}

const ITEMS: FilterableSubscription[] = [
  sub({ id: "a", name: "Spotify", amountCents: 1099, category: { id: MUSIC }, nextBillingDate: "2026-12-10" }),
  sub({
    id: "b",
    name: "Música Pro",
    amountCents: 3000,
    billingCycle: "quarterly",
    category: { id: MUSIC },
    nextBillingDate: "2026-12-05",
  }),
  sub({ id: "c", name: "netflix", amountCents: 1299, category: { id: VIDEO }, nextBillingDate: "2026-12-20" }),
  sub({ id: "d", name: "Ábaco", amountCents: 12_000, billingCycle: "yearly", status: "paused" }),
  sub({ id: "e", name: "Zeta", amountCents: 500, status: "cancelled", nextBillingDate: "2020-01-01" }),
  sub({ id: "f", name: "iCloud", amountCents: 99, nextBillingDate: "2026-12-05" }),
];

function filters(overrides: Partial<SubscriptionFilters>): SubscriptionFilters {
  return { ...DEFAULT_FILTERS, ...overrides };
}

function names(items: readonly FilterableSubscription[]): string[] {
  return items.map((item) => item.name);
}

describe("parseSubscriptionFilters", () => {
  it("lee todos los parámetros válidos", () => {
    expect(
      parseSubscriptionFilters(
        { q: "  spot ", category: MUSIC, status: "paused", cycle: "yearly", sort: "amount-desc" },
        [MUSIC, VIDEO],
      ),
    ).toEqual({ q: "spot", category: MUSIC, status: "paused", cycle: "yearly", sort: "amount-desc" });
  });

  it("sin parámetros usa los valores por defecto (orden por próxima renovación)", () => {
    expect(parseSubscriptionFilters({}, [])).toEqual(DEFAULT_FILTERS);
    expect(DEFAULT_FILTERS.sort).toBe("renewal-asc");
  });

  it("ignora los valores no válidos sin error", () => {
    expect(
      parseSubscriptionFilters({ category: "no-es-mia", status: "deleted", cycle: "weekly", sort: "price" }, [MUSIC]),
    ).toEqual(DEFAULT_FILTERS);
  });

  it("ignora una categoría que no es del usuario y acepta «none»", () => {
    expect(parseSubscriptionFilters({ category: VIDEO }, [MUSIC]).category).toBeNull();
    expect(parseSubscriptionFilters({ category: "none" }, []).category).toBe("none");
  });

  it("usa el primer valor de un parámetro repetido", () => {
    expect(parseSubscriptionFilters({ status: ["active", "paused"], q: ["a", "b"] }, []).status).toBe("active");
  });

  it("recorta la búsqueda a 100 caracteres", () => {
    expect(normalizeSearchQuery("x".repeat(150))).toHaveLength(100);
    expect(normalizeSearchQuery(undefined)).toBe("");
    expect(normalizeSearchQuery(null)).toBe("");
  });
});

describe("buildSubscriptionsHref", () => {
  it("sin filtros es la ruta del listado", () => {
    expect(buildSubscriptionsHref(DEFAULT_FILTERS)).toBe("/subscriptions");
    expect(buildSubscriptionsHref(filters({ q: "   " }))).toBe("/subscriptions");
  });

  it("incluye solo los parámetros distintos del valor por defecto", () => {
    expect(
      buildSubscriptionsHref(
        filters({ q: "música", category: "none", status: "active", cycle: "monthly", sort: "name-asc" }),
      ),
    ).toBe("/subscriptions?q=m%C3%BAsica&category=none&status=active&cycle=monthly&sort=name-asc");
  });

  it("ida y vuelta con parseSubscriptionFilters", () => {
    const original = filters({ q: "spot", category: MUSIC, status: "paused", cycle: "yearly", sort: "monthly-desc" });
    const params = Object.fromEntries(new URL(buildSubscriptionsHref(original), "http://x").searchParams);
    expect(parseSubscriptionFilters(params, [MUSIC])).toEqual(original);
  });

  it("ruta del detalle", () => {
    expect(subscriptionPath("abc")).toBe("/subscriptions/abc");
  });
});

describe("hasActiveFilters", () => {
  it("el orden no cuenta como filtro", () => {
    expect(hasActiveFilters(filters({ sort: "name-desc" }))).toBe(false);
    expect(hasActiveFilters(DEFAULT_FILTERS)).toBe(false);
  });

  it.each([{ q: "a" }, { category: "none" }, { status: "active" as const }, { cycle: "yearly" as const }])(
    "detecta %j",
    (override) => {
      expect(hasActiveFilters(filters(override))).toBe(true);
    },
  );
});

describe("filterSubscriptions", () => {
  it("busca por nombre sin distinguir mayúsculas ni acentos", () => {
    expect(foldForSearch("Música")).toBe("musica");
    expect(names(filterSubscriptions(ITEMS, filters({ q: "MUSICA" })))).toEqual(["Música Pro"]);
    expect(names(filterSubscriptions(ITEMS, filters({ q: "abaco" })))).toEqual(["Ábaco"]);
    expect(names(filterSubscriptions(ITEMS, filters({ q: "fli" })))).toEqual(["netflix"]);
  });

  it("filtra por categoría y por «Sin categoría»", () => {
    expect(names(filterSubscriptions(ITEMS, filters({ category: MUSIC })))).toEqual(["Spotify", "Música Pro"]);
    expect(names(filterSubscriptions(ITEMS, filters({ category: "none" })))).toEqual(["Ábaco", "Zeta", "iCloud"]);
  });

  it("filtra por estado y por periodicidad", () => {
    expect(names(filterSubscriptions(ITEMS, filters({ status: "paused" })))).toEqual(["Ábaco"]);
    expect(names(filterSubscriptions(ITEMS, filters({ cycle: "quarterly" })))).toEqual(["Música Pro"]);
  });

  it("combina búsqueda y filtros", () => {
    expect(
      names(filterSubscriptions(ITEMS, filters({ q: "o", category: MUSIC, status: "active", cycle: "monthly" }))),
    ).toEqual(["Spotify"]);
    expect(filterSubscriptions(ITEMS, filters({ q: "spotify", status: "paused" }))).toEqual([]);
  });

  it("sin filtros devuelve todas (copia)", () => {
    const result = filterSubscriptions(ITEMS, DEFAULT_FILTERS);
    expect(result).toEqual(ITEMS);
    expect(result).not.toBe(ITEMS);
  });
});

describe("sortSubscriptions", () => {
  it("por próxima renovación ascendente, con pausadas y canceladas al final", () => {
    expect(names(sortSubscriptions(ITEMS, "renewal-asc"))).toEqual([
      "iCloud", // 05/12 (desempate por nombre con Música Pro)
      "Música Pro",
      "Spotify",
      "netflix",
      "Ábaco",
      "Zeta",
    ]);
  });

  it("por próxima renovación descendente, pausadas y canceladas también al final", () => {
    expect(names(sortSubscriptions(ITEMS, "renewal-desc"))).toEqual([
      "netflix",
      "Spotify",
      "iCloud",
      "Música Pro",
      "Ábaco",
      "Zeta",
    ]);
  });

  it("por nombre en español (sin acentos ni mayúsculas)", () => {
    expect(names(sortSubscriptions(ITEMS, "name-asc"))).toEqual([
      "Ábaco",
      "iCloud",
      "Música Pro",
      "netflix",
      "Spotify",
      "Zeta",
    ]);
    expect(names(sortSubscriptions(ITEMS, "name-desc"))).toEqual([
      "Zeta",
      "Spotify",
      "netflix",
      "Música Pro",
      "iCloud",
      "Ábaco",
    ]);
  });

  it("por importe del periodo", () => {
    expect(names(sortSubscriptions(ITEMS, "amount-asc"))).toEqual([
      "iCloud",
      "Zeta",
      "Spotify",
      "netflix",
      "Música Pro",
      "Ábaco",
    ]);
    expect(names(sortSubscriptions(ITEMS, "amount-desc"))[0]).toBe("Ábaco");
  });

  it("por coste mensual equivalente (coste anual exacto)", () => {
    // Anual: iCloud 1188, Zeta 6000, Ábaco 12000, Música Pro 12000, Spotify 13188, netflix 15588.
    expect(names(sortSubscriptions(ITEMS, "monthly-asc"))).toEqual([
      "iCloud",
      "Zeta",
      "Ábaco",
      "Música Pro",
      "Spotify",
      "netflix",
    ]);
    expect(names(sortSubscriptions(ITEMS, "monthly-desc"))).toEqual([
      "netflix",
      "Spotify",
      "Ábaco",
      "Música Pro",
      "Zeta",
      "iCloud",
    ]);
  });

  it("desempate estable por nombre y después por id", () => {
    const twins = [sub({ id: "z", name: "Mismo" }), sub({ id: "a", name: "mismo" }), sub({ id: "m", name: "Mismo" })];
    expect(sortSubscriptions(twins, "amount-asc").map((item) => item.id)).toEqual(["a", "m", "z"]);
    expect(sortSubscriptions(twins, "renewal-asc").map((item) => item.id)).toEqual(["a", "m", "z"]);
  });

  it("no modifica la lista original", () => {
    const copy = [...ITEMS];
    sortSubscriptions(ITEMS, "name-desc");
    expect(ITEMS).toEqual(copy);
  });

  it("applySubscriptionFilters filtra y ordena", () => {
    expect(names(applySubscriptionFilters(ITEMS, filters({ category: MUSIC, sort: "amount-desc" })))).toEqual([
      "Música Pro",
      "Spotify",
    ]);
  });

  it("todas las opciones de orden tienen texto en español", () => {
    for (const option of SORT_OPTIONS) expect(SORT_LABELS[option]).toBeTruthy();
  });
});

describe("contadores y categorías", () => {
  it.each([
    [3, 3, "3 suscripciones"],
    [1, 1, "1 suscripción"],
    [0, 0, "0 suscripciones"],
    [2, 10, "2 de 10 suscripciones"],
    [0, 1, "0 de 1 suscripción"],
  ])("%i de %i → %s", (visible, total, text) => {
    expect(formatSubscriptionCount(visible, total)).toBe(text);
  });

  it("ordena categorías por nombre en español", () => {
    expect(sortByName([{ name: "Ocio" }, { name: "música" }, { name: "Ábaco" }]).map((c) => c.name)).toEqual([
      "Ábaco",
      "música",
      "Ocio",
    ]);
  });
});
