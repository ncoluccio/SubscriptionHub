/**
 * Etapa 9 (QA-001 a QA-003): la edición de una suscripción no contradice sus pagos.
 * - Dominio: `isNextBillingAlreadyPaid` e `isStartAfterPayments` (misma regla que el trigger
 *   `subscriptions_guard_paid_periods`).
 * - Traducción de los errores del trigger (`P0001` + código) a mensajes en español en su campo.
 * - Esquema de la versión que envía el formulario de edición (concurrencia optimista).
 */
import { describe, expect, it } from "vitest";

import { SUBSCRIPTION_ERROR_MESSAGES, getSubscriptionErrorMessage } from "@/features/subscriptions/errors";
import {
  SUBSCRIPTION_MESSAGES,
  SUBSCRIPTION_VERSION_FIELDS,
  subscriptionVersionSchema,
} from "@/features/subscriptions/schemas";
import { isNextBillingAlreadyPaid, isStartAfterPayments, type PaidPeriodBounds } from "@/lib/domain/payments";
import { validateInput } from "@/lib/validation";

const NO_PAYMENTS: PaidPeriodBounds = { firstPaymentDate: null, firstBillingPeriod: null, lastBillingPeriod: null };

/** Mensual desde el 31/01: abonados 28/02 (pagado el 01/03) y 31/03 (pagado el 25/03, anticipado). */
const TWO_PAYMENTS: PaidPeriodBounds = {
  firstPaymentDate: "2026-03-01",
  firstBillingPeriod: "2026-02-28",
  lastBillingPeriod: "2026-03-31",
};

describe("isNextBillingAlreadyPaid", () => {
  it("sin pagos, cualquier renovación es válida", () => {
    expect(isNextBillingAlreadyPaid("2026-02-28", NO_PAYMENTS)).toBe(false);
  });

  it.each([
    ["el último periodo abonado", "2026-03-31", true],
    ["un periodo abonado anterior", "2026-02-28", true],
    ["una fecha anterior a todos los abonados", "2026-01-31", true],
    ["el día siguiente al último abonado", "2026-04-01", false],
    ["la renovación siguiente a la abonada", "2026-04-30", false],
  ])("%s → %s", (_label, date, expected) => {
    expect(isNextBillingAlreadyPaid(date, TWO_PAYMENTS)).toBe(expected);
  });
});

describe("isStartAfterPayments", () => {
  it("sin pagos, cualquier inicio es válido", () => {
    expect(isStartAfterPayments("2027-01-01", NO_PAYMENTS)).toBe(false);
  });

  it.each([
    ["un inicio anterior a todo", "2026-01-15", false],
    ["el inicio original", "2026-01-31", false],
    ["el día anterior al primer periodo abonado", "2026-02-27", false],
    ["el primer periodo abonado", "2026-02-28", true],
    ["posterior al primer pago", "2026-03-02", true],
  ])("%s → %s", (_label, date, expected) => {
    expect(isStartAfterPayments(date, TWO_PAYMENTS)).toBe(expected);
  });

  it("un pago anticipado anterior a su periodo también limita el inicio", () => {
    const early: PaidPeriodBounds = {
      firstPaymentDate: "2026-02-20",
      firstBillingPeriod: "2026-02-28",
      lastBillingPeriod: "2026-02-28",
    };
    expect(isStartAfterPayments("2026-02-20", early)).toBe(false);
    expect(isStartAfterPayments("2026-02-21", early)).toBe(true);
  });
});

describe("errores del trigger de periodos abonados", () => {
  it.each(["update", "status"] as const)("al %s, next_billing_already_paid → mensaje en la renovación", (operation) => {
    expect(getSubscriptionErrorMessage({ code: "P0001", message: "next_billing_already_paid" }, operation)).toEqual({
      message: SUBSCRIPTION_ERROR_MESSAGES.nextBillingAlreadyPaid,
      field: "nextBillingDate",
    });
  });

  it.each(["update", "status"] as const)("al %s, start_date_after_payments → mensaje en el inicio", (operation) => {
    expect(getSubscriptionErrorMessage({ code: "P0001", message: "start_date_after_payments" }, operation)).toEqual({
      message: SUBSCRIPTION_ERROR_MESSAGES.startDateAfterPayments,
      field: "startDate",
    });
  });

  it("un P0001 desconocido o en otra operación cae en el mensaje genérico (sin texto interno)", () => {
    expect(getSubscriptionErrorMessage({ code: "P0001", message: "otro_codigo" }, "update")).toEqual({
      message: SUBSCRIPTION_ERROR_MESSAGES.updateFailed,
    });
    expect(getSubscriptionErrorMessage({ code: "P0001", message: "next_billing_already_paid" }, "create")).toEqual({
      message: SUBSCRIPTION_ERROR_MESSAGES.createFailed,
    });
    expect(getSubscriptionErrorMessage({ code: "P0001", message: "toString" }, "update")).toEqual({
      message: SUBSCRIPTION_ERROR_MESSAGES.updateFailed,
    });
    expect(getSubscriptionErrorMessage({ code: "23514", message: "next_billing_already_paid" }, "update")).toEqual({
      message: SUBSCRIPTION_ERROR_MESSAGES.invalidData,
    });
  });

  it("los mensajes nuevos están en español y no exponen códigos internos", () => {
    for (const message of [
      SUBSCRIPTION_ERROR_MESSAGES.conflict,
      SUBSCRIPTION_ERROR_MESSAGES.nextBillingAlreadyPaid,
      SUBSCRIPTION_ERROR_MESSAGES.startDateAfterPayments,
    ]) {
      expect(message).not.toMatch(/_|P0001|updated_at/);
    }
  });
});

describe("subscriptionVersionSchema", () => {
  const parse = (value: unknown) =>
    validateInput(subscriptionVersionSchema, SUBSCRIPTION_VERSION_FIELDS, { expectedUpdatedAt: value });

  it("acepta el updated_at tal cual lo devuelve PostgREST (microsegundos y zona)", () => {
    expect(parse("2026-12-05T10:15:30.123456+00:00")).toEqual({
      success: true,
      data: { expectedUpdatedAt: "2026-12-05T10:15:30.123456+00:00" },
    });
  });

  it.each([
    ["ausente", undefined],
    ["vacío", ""],
    ["una fecha sin hora", "2026-12-05"],
    ["texto", "ayer"],
    ["un número", 1733390000000],
  ])("rechaza %s", (_label, value) => {
    expect(parse(value)).toEqual({
      success: false,
      fieldErrors: { expectedUpdatedAt: SUBSCRIPTION_MESSAGES.versionInvalid },
    });
  });
});
