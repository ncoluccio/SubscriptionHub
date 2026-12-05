import { describe, expect, it } from "vitest";

import { rememberLatest, resolveLatest, type LatestSubscriptions } from "@/features/subscriptions/latest";
import type { SubscriptionItem } from "@/features/subscriptions/types";

function item(overrides: Partial<SubscriptionItem> = {}): SubscriptionItem {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    name: "Netflix",
    description: null,
    websiteUrl: null,
    amountCents: 1299,
    billingCycle: "monthly",
    status: "active",
    startDate: "2026-01-15",
    billingAnchorDay: 15,
    nextBillingDate: "2026-02-15",
    cancelledAt: null,
    createdAt: "2026-01-15T10:00:00.000000+00:00",
    updatedAt: "2026-01-15T10:00:00.000000+00:00",
    category: null,
    paymentCount: 0,
    ...overrides,
  };
}

const empty: LatestSubscriptions = new Map();

describe("versión más reciente de una suscripción (H1 etapa 10)", () => {
  it("sin versión recordada, usa la de la página", () => {
    const shown = item();
    expect(resolveLatest(empty, shown)).toBe(shown);
  });

  it("usa la versión devuelta por la acción mientras la página muestra la anterior", () => {
    const shown = item();
    const saved = item({ name: "Netflix Premium", updatedAt: "2026-01-15T10:00:05.123456+00:00" });
    expect(resolveLatest(rememberLatest(empty, saved), shown)).toBe(saved);
  });

  it("tras un pago, abre con la renovación avanzada y el nuevo updated_at", () => {
    const shown = item();
    const paid = item({ nextBillingDate: "2026-03-15", paymentCount: 1, updatedAt: "2026-01-15T10:01:00+00:00" });
    expect(resolveLatest(rememberLatest(empty, paid), shown)).toMatchObject({
      nextBillingDate: "2026-03-15",
      updatedAt: "2026-01-15T10:01:00+00:00",
    });
  });

  it("si la página ya trae la misma versión o una posterior (otra pestaña), usa la de la página", () => {
    const saved = item({ updatedAt: "2026-01-15T10:00:05+00:00" });
    const known = rememberLatest(empty, saved);
    const sameVersion = item({ updatedAt: "2026-01-15T10:00:05.000+00:00" });
    const otherTab = item({ name: "Cambiada en otra pestaña", updatedAt: "2026-01-15T10:00:09+00:00" });
    expect(resolveLatest(known, sameVersion)).toBe(sameVersion);
    expect(resolveLatest(known, otherTab)).toBe(otherTab);
  });

  it("no sustituye una versión recordada por otra anterior o igual", () => {
    const newer = item({ name: "B", updatedAt: "2026-01-15T10:00:09+00:00" });
    const older = item({ name: "A", updatedAt: "2026-01-15T10:00:05+00:00" });
    const known = rememberLatest(empty, newer);
    expect(rememberLatest(known, older)).toBe(known);
    expect(rememberLatest(known, item({ name: "B2", updatedAt: newer.updatedAt }))).toBe(known);
    expect(rememberLatest(known, item({ name: "C", updatedAt: "2026-01-15T10:00:10+00:00" })).get(newer.id)?.name).toBe(
      "C",
    );
  });

  it("recuerda cada suscripción por separado y no muta el mapa anterior", () => {
    const a = item({ updatedAt: "2026-01-15T10:00:05+00:00" });
    const b = item({ id: "22222222-2222-4222-8222-222222222222", updatedAt: "2026-01-15T10:00:06+00:00" });
    const known = rememberLatest(rememberLatest(empty, a), b);
    expect(empty.size).toBe(0);
    expect(known.size).toBe(2);
    expect(resolveLatest(known, item({ id: b.id }))).toBe(b);
  });

  it("ignora fechas no válidas: nunca prefiere una versión recordada ilegible", () => {
    const shown = item();
    const broken = item({ updatedAt: "no-es-fecha" });
    expect(resolveLatest(rememberLatest(empty, broken), shown)).toBe(shown);
    const legible = item({ updatedAt: "2026-01-15T10:00:05+00:00" });
    expect(resolveLatest(rememberLatest(empty, legible), item({ updatedAt: "" }))).toBe(legible);
  });
});
