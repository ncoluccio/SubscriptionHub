import { describe, expect, it } from "vitest";

import {
  rememberLatest,
  resolveLatest,
  timestampMicros,
  type LatestSubscriptions,
} from "@/features/subscriptions/latest";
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

describe("precisión de microsegundos de updated_at (issue #34)", () => {
  it("ordena versiones que difieren solo en microsegundos", () => {
    const shown = item({ updatedAt: "2026-12-07T19:55:21.123456+00:00" });
    const saved = item({ name: "Guardada", updatedAt: "2026-12-07T19:55:21.123457+00:00" });
    expect(resolveLatest(rememberLatest(empty, saved), shown)).toBe(saved);

    const known = rememberLatest(empty, saved);
    expect(rememberLatest(known, item({ name: "Anterior", updatedAt: "2026-12-07T19:55:21.123456+00:00" }))).toBe(
      known,
    );
    expect(rememberLatest(known, item({ name: "Igual", updatedAt: saved.updatedAt }))).toBe(known);
  });

  it("ordena fracciones con distinto número de decimales (.1234 < .12345)", () => {
    const shown = item({ updatedAt: "2026-12-07T19:55:21.1234+00:00" });
    const saved = item({ name: "Guardada", updatedAt: "2026-12-07T19:55:21.12345+00:00" });
    expect(resolveLatest(rememberLatest(empty, saved), shown)).toBe(saved);
    expect(resolveLatest(rememberLatest(empty, shown), saved)).toBe(saved);
  });

  it("la página ya revalidada con el mismo instante y otro formato no se sustituye", () => {
    const saved = item({ updatedAt: "2026-12-07T19:55:21.1+00:00" });
    const page = item({ name: "Página", updatedAt: "2026-12-07T19:55:21.100000Z" });
    expect(resolveLatest(rememberLatest(empty, saved), page)).toBe(page);
  });

  it("timestampMicros: microsegundos exactos con 0 a 6 decimales", () => {
    const base = Date.UTC(2026, 11, 7, 19, 55, 21) * 1000;
    expect(timestampMicros("2026-12-07T19:55:21+00:00")).toBe(base);
    expect(timestampMicros("2026-12-07T19:55:21.1+00:00")).toBe(base + 100_000);
    expect(timestampMicros("2026-12-07T19:55:21.12+00:00")).toBe(base + 120_000);
    expect(timestampMicros("2026-12-07T19:55:21.123+00:00")).toBe(base + 123_000);
    expect(timestampMicros("2026-12-07T19:55:21.1234+00:00")).toBe(base + 123_400);
    expect(timestampMicros("2026-12-07T19:55:21.12345+00:00")).toBe(base + 123_450);
    expect(timestampMicros("2026-12-07T19:55:21.123456+00:00")).toBe(base + 123_456);
    expect(timestampMicros("2026-12-07T19:55:21.000001+00:00")).toBe(base + 1);
  });

  it("timestampMicros: respeta la zona (Z, +00:00, +02:00, -05:30) y el mismo instante coincide", () => {
    const utc = timestampMicros("2026-12-07T19:55:21.123456Z");
    expect(timestampMicros("2026-12-07T19:55:21.123456+00:00")).toBe(utc);
    expect(timestampMicros("2026-12-07T21:55:21.123456+02:00")).toBe(utc);
    expect(timestampMicros("2026-12-07T14:25:21.123456-05:30")).toBe(utc);
    expect(timestampMicros("2026-12-07T21:55:21.123457+02:00")).toBe((utc ?? 0) + 1);
  });

  it("timestampMicros: segundos y milisegundos mantienen el orden de Date.parse", () => {
    const values = [
      "2026-01-15T10:00:00+00:00",
      "2026-01-15T10:00:00.001Z",
      "2026-01-15T12:00:00.002+02:00",
      "2026-01-15T10:00:01+00:00",
    ];
    const micros = values.map((value) => timestampMicros(value));
    expect(micros).toEqual(values.map((value) => Date.parse(value) * 1000));
    expect([...micros].sort((a, b) => (a ?? 0) - (b ?? 0))).toEqual(micros);
  });

  it("timestampMicros: descarta cifras por debajo del microsegundo", () => {
    expect(timestampMicros("2026-12-07T19:55:21.1234569+00:00")).toBe(
      timestampMicros("2026-12-07T19:55:21.123456+00:00"),
    );
  });

  it("timestampMicros: null si no es una fecha válida", () => {
    expect(timestampMicros("")).toBeNull();
    expect(timestampMicros("no-es-fecha")).toBeNull();
    expect(timestampMicros("2026-13-40T99:99:99.123456+00:00")).toBeNull();
  });

  it("valores no válidos siguen el criterio anterior también con microsegundos", () => {
    const shown = item({ updatedAt: "2026-12-07T19:55:21.123456+00:00" });
    const broken = item({ updatedAt: "2026-12-07T99:55:21.123457+00:00" });
    expect(resolveLatest(rememberLatest(empty, broken), shown)).toBe(shown);
    expect(resolveLatest(rememberLatest(empty, shown), broken)).toBe(shown);
  });

  it("timestampMicros: formato real de PostgREST (Supabase local)", () => {
    // Formato observado en el Supabase local: 6 decimales y offset +00:00 (Postgres omite ceros finales).
    const base = Date.UTC(2026, 11, 8, 21, 42, 14) * 1000;
    expect(timestampMicros("2026-12-08T21:42:14.997459+00:00")).toBe(base + 997_459);
    expect(timestampMicros("2026-12-08T21:42:14.99745+00:00")).toBe(base + 997_450);
  });

  it("timestampMicros: null si la entrada completa no es válida aunque contenga hh:mm:ss.ffffff (revisión Testing)", () => {
    // Date.parse rechaza estas cadenas; separar la fracción no debe volverlas válidas.
    expect(Date.parse("2026-12-07T19:55:21.123.456Z")).toBeNaN();
    expect(timestampMicros("2026-12-07T19:55:21.123.456Z")).toBeNull();
    expect(timestampMicros("2026-12-07T19:55:21.5.5")).toBeNull();
    expect(timestampMicros("2026-12-07T19:55:21.123456.789+00:00")).toBeNull();
  });

  it("un candidato mal formado con doble fracción no se considera más nuevo (revisión Testing)", () => {
    const shown = item({ updatedAt: "2026-12-07T19:55:21.123456+00:00" });
    const broken = item({ name: "Ilegible", updatedAt: "2026-12-07T19:55:21.123.999Z" });
    expect(resolveLatest(rememberLatest(empty, broken), shown)).toBe(shown);
  });

  it("timestampMicros: casos límite de zona y época, coherentes con Date.parse al milisegundo (iteración 2)", () => {
    const utc = timestampMicros("2026-12-07T19:55:21.123456Z");
    expect(timestampMicros("2026-12-07T19:55:21.123456z")).toBe(utc);
    expect(timestampMicros("2026-12-07T21:55:21.123456+0200")).toBe(utc);
    expect(timestampMicros("2026-12-07 19:55:21.123456+00")).toBe(utc);
    expect(timestampMicros("2026-12-08T09:55:21.123456+14:00")).toBe(utc);
    expect(timestampMicros("2026-12-07T07:55:21.123456-12:00")).toBe(utc);
    expect(timestampMicros("1970-01-01T00:00:00.000001Z")).toBe(1);
    expect(timestampMicros("1969-12-31T23:59:59.999999Z")).toBe(-1);
    for (const value of [
      "2026-12-07T19:55:21.123456-03:30",
      "2026-12-07T19:55:21.1234567890Z",
      "2026-12-07T19:55:21.000000+00:00",
      "2026-12-07T19:55:21.123456",
    ]) {
      expect(Math.floor((timestampMicros(value) ?? Number.NaN) / 1000)).toBe(Date.parse(value));
    }
  });

  it("timestampMicros: null con restos no válidos tras la fracción (iteración 2)", () => {
    expect(timestampMicros("2026-12-07T19:55:21.123456 GMT")).toBeNull();
    expect(timestampMicros("2026-12-07T19:55:21.1+02")).toBeNull();
    expect(timestampMicros("2026-12-07T19:55:21.Z")).toBeNull();
    expect(timestampMicros("2026-12-07T19:55:21.123456+00:00 extra")).toBeNull();
  });
});
