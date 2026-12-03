import { describe, expect, it } from "vitest";

import {
  BILLING_CYCLE_LABELS,
  BILLING_CYCLE_UNITS,
  NO_RENEWAL_TEXT,
  RENEWAL_INDICATOR_LABELS,
  STATUS_LABELS,
  UNCATEGORIZED_LABEL,
} from "@/features/subscriptions/labels";
import {
  STATUS_ACTION_LABELS,
  canChangeStatus,
  getStatusTransitions,
  needsRenewalReview,
  resolveCancelledAt,
  statusChangeMessage,
} from "@/features/subscriptions/status";

const NOW = new Date("2026-12-03T10:15:00Z");

describe("transiciones de estado", () => {
  it("se puede pasar a cualquier estado distinto del actual", () => {
    expect(getStatusTransitions("active")).toEqual(["paused", "cancelled"]);
    expect(getStatusTransitions("paused")).toEqual(["active", "cancelled"]);
    expect(getStatusTransitions("cancelled")).toEqual(["active", "paused"]);
  });

  it("no se puede «cambiar» al mismo estado", () => {
    expect(canChangeStatus("active", "active")).toBe(false);
    expect(canChangeStatus("paused", "cancelled")).toBe(true);
  });

  it("textos de las acciones", () => {
    expect(STATUS_ACTION_LABELS).toEqual({ active: "Reactivar", paused: "Pausar", cancelled: "Cancelar" });
  });
});

describe("cancelled_at (RN-09)", () => {
  it("al cancelar se fija el instante actual", () => {
    expect(resolveCancelledAt("cancelled", { status: "active", cancelledAt: null }, NOW)).toBe(
      "2026-12-03T10:15:00.000Z",
    );
    expect(resolveCancelledAt("cancelled", { status: "paused", cancelledAt: null }, NOW)).toBe(NOW.toISOString());
  });

  it("si ya estaba cancelada se conserva la fecha original", () => {
    const original = "2026-01-01T00:00:00+00:00";
    expect(resolveCancelledAt("cancelled", { status: "cancelled", cancelledAt: original }, NOW)).toBe(original);
  });

  it("una cancelada incoherente sin fecha recibe la actual", () => {
    expect(resolveCancelledAt("cancelled", { status: "cancelled", cancelledAt: null }, NOW)).toBe(NOW.toISOString());
  });

  it.each(["active", "paused"] as const)("al pasar a %s se limpia", (next) => {
    expect(resolveCancelledAt(next, { status: "cancelled", cancelledAt: "2026-01-01T00:00:00Z" }, NOW)).toBeNull();
    expect(resolveCancelledAt(next, { status: "active", cancelledAt: null }, NOW)).toBeNull();
  });
});

describe("revisión de la renovación al reactivar", () => {
  it("se pide si se reactiva con la renovación vencida", () => {
    expect(needsRenewalReview("paused", "active", "2026-12-02", "2026-12-03")).toBe(true);
    expect(needsRenewalReview("cancelled", "active", "2025-01-01", "2026-12-03")).toBe(true);
  });

  it("no se pide si la renovación es hoy o futura", () => {
    expect(needsRenewalReview("paused", "active", "2026-12-03", "2026-12-03")).toBe(false);
    expect(needsRenewalReview("paused", "active", "2027-01-01", "2026-12-03")).toBe(false);
  });

  it("no se pide al pausar o cancelar, ni si ya estaba activa", () => {
    expect(needsRenewalReview("active", "paused", "2020-01-01", "2026-12-03")).toBe(false);
    expect(needsRenewalReview("paused", "cancelled", "2020-01-01", "2026-12-03")).toBe(false);
    expect(needsRenewalReview("active", "active", "2020-01-01", "2026-12-03")).toBe(false);
  });
});

describe("mensajes y traducciones", () => {
  it("mensajes de éxito del cambio de estado", () => {
    expect(statusChangeMessage("Netflix", "active")).toBe("Suscripción «Netflix» reactivada.");
    expect(statusChangeMessage("Netflix", "paused")).toBe("Suscripción «Netflix» pausada.");
    expect(statusChangeMessage("Netflix", "cancelled")).toBe("Suscripción «Netflix» cancelada.");
  });

  it("periodicidades, estados e indicadores en español", () => {
    expect(BILLING_CYCLE_LABELS).toEqual({
      monthly: "Mensual",
      quarterly: "Trimestral",
      semiannual: "Semestral",
      yearly: "Anual",
    });
    expect(BILLING_CYCLE_UNITS).toEqual({
      monthly: "mes",
      quarterly: "trimestre",
      semiannual: "semestre",
      yearly: "año",
    });
    expect(STATUS_LABELS).toEqual({ active: "Activa", paused: "Pausada", cancelled: "Cancelada" });
    expect(RENEWAL_INDICATOR_LABELS).toEqual({ overdue: "Vencida", today: "Hoy", soon: "Próxima", upcoming: "Futura" });
    expect(UNCATEGORIZED_LABEL).toBe("Sin categoría");
    expect(NO_RENEWAL_TEXT).toBe("—");
  });
});
