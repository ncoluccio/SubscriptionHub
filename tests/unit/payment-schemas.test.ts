/**
 * Esquema del registro de un pago (etapa 6, RF-04.1, RN-10): mismo esquema en el cliente
 * y en la Server Action, con "hoy" (Europe/Madrid) y la fecha de inicio como contexto.
 */
import { describe, expect, it } from "vitest";

import {
  PAYMENT_MESSAGES,
  REGISTER_PAYMENT_FIELDS,
  paymentDateBeforeStartMessage,
  paymentIdSchema,
  registerPaymentSchema,
  type RegisterPaymentContext,
} from "@/features/payments/schemas";
import { validateInput } from "@/lib/validation";

const TODAY = "2026-12-03";
const START = "2026-01-31";
const SUBSCRIPTION_ID = "6f1c1f9e-4a53-4a39-9d0c-3f0b8f1c2a11";

const valid = {
  subscriptionId: SUBSCRIPTION_ID,
  billingPeriod: "2026-12-31",
  amount: "12,99",
  paymentDate: "2026-12-03",
  notes: "",
};

function validate(
  input: Record<string, unknown>,
  context: RegisterPaymentContext = { today: TODAY, startDate: START },
) {
  return validateInput(registerPaymentSchema(context), REGISTER_PAYMENT_FIELDS, input);
}

function errorsOf(input: Record<string, unknown>, context = { today: TODAY, startDate: START }) {
  const result = validate(input, context);
  return result.success ? {} : result.fieldErrors;
}

describe("registro de pago: datos válidos", () => {
  it("acepta un pago válido y convierte el importe a céntimos", () => {
    const result = validate(valid);
    expect(result).toEqual({
      success: true,
      data: {
        subscriptionId: SUBSCRIPTION_ID,
        billingPeriod: "2026-12-31",
        amount: 1299,
        paymentDate: "2026-12-03",
        notes: null,
      },
    });
  });

  it.each([
    ["12.5", 1250],
    ["0,01", 1],
    ["99999,99", 9_999_999],
    [" 7 ", 700],
  ])("acepta el importe %s", (amount, cents) => {
    const result = validate({ ...valid, amount });
    expect(result.success && result.data.amount).toBe(cents);
  });

  it("acepta como fecha de pago hoy y el día de inicio (límites incluidos)", () => {
    expect(validate({ ...valid, paymentDate: TODAY }).success).toBe(true);
    expect(validate({ ...valid, paymentDate: START }).success).toBe(true);
  });

  it("un pago anticipado (fecha de pago anterior a la renovación) es válido", () => {
    expect(validate({ ...valid, paymentDate: "2026-11-20", billingPeriod: "2026-12-31" }).success).toBe(true);
  });

  it("un pago atrasado (renovación vencida) es válido", () => {
    expect(validate({ ...valid, paymentDate: "2026-12-03", billingPeriod: "2026-09-10" }).success).toBe(true);
  });

  it("recorta las observaciones y las vacías (o solo espacios) quedan en null", () => {
    expect(validate({ ...valid, notes: "  Con descuento  " })).toMatchObject({ data: { notes: "Con descuento" } });
    expect(validate({ ...valid, notes: " \n\t " })).toMatchObject({ data: { notes: null } });
  });

  it("admite observaciones de 500 caracteres (contados como char_length)", () => {
    expect(validate({ ...valid, notes: "n".repeat(500) }).success).toBe(true);
    expect(validate({ ...valid, notes: "😀".repeat(500) }).success).toBe(true);
  });

  it("ignora campos ajenos (user_id, next_billing_date…)", () => {
    const result = validate({ ...valid, user_id: SUBSCRIPTION_ID, nextBillingDate: "2030-01-01", id: "x" });
    expect(result.success).toBe(true);
    expect(result.success && Object.keys(result.data).sort()).toEqual([
      "amount",
      "billingPeriod",
      "notes",
      "paymentDate",
      "subscriptionId",
    ]);
  });

  it("en el servidor (sin fecha de inicio) no comprueba el inicio: lo hace la BD", () => {
    expect(validate({ ...valid, paymentDate: "2020-01-01" }, { today: TODAY }).success).toBe(true);
  });
});

describe("registro de pago: importe", () => {
  it.each([
    ["", "Introduce el importe."],
    ["0", "El importe debe ser mayor que 0."],
    ["0,00", "El importe debe ser mayor que 0."],
    ["-5", "El importe debe ser mayor que 0."],
    ["12,999", "como mucho 2 decimales"],
    ["abc", "como mucho 2 decimales"],
    ["1.234,56", "sin separador de miles"],
    ["100000", "El importe no puede superar 99.999,99 €."],
  ])("rechaza %j", (amount, message) => {
    expect(errorsOf({ ...valid, amount }).amount).toContain(message);
  });
});

describe("registro de pago: suscripción, fechas y observaciones", () => {
  it("exige la suscripción y que sea un uuid", () => {
    expect(errorsOf({ ...valid, subscriptionId: "" }).subscriptionId).toBe(PAYMENT_MESSAGES.subscriptionRequired);
    expect(errorsOf({ ...valid, subscriptionId: "no-uuid" }).subscriptionId).toBe(PAYMENT_MESSAGES.subscriptionInvalid);
    expect(errorsOf({ ...valid, subscriptionId: 42 }).subscriptionId).toBe(PAYMENT_MESSAGES.subscriptionRequired);
  });

  it.each(["", "2026-02-30", "03/12/2026", "2026-12-03T10:00:00Z"])("rechaza la fecha de pago %j", (paymentDate) => {
    expect(errorsOf({ ...valid, paymentDate }).paymentDate).toBe(PAYMENT_MESSAGES.paymentDateInvalid);
  });

  it("rechaza una fecha de pago futura (mañana en Madrid)", () => {
    expect(errorsOf({ ...valid, paymentDate: "2026-12-04" }).paymentDate).toBe(PAYMENT_MESSAGES.paymentDateInFuture);
  });

  it("rechaza una fecha de pago anterior al inicio de la suscripción", () => {
    expect(errorsOf({ ...valid, paymentDate: "2026-01-30" }).paymentDate).toBe(paymentDateBeforeStartMessage(START));
    expect(paymentDateBeforeStartMessage(START)).toContain("31/01/2026");
  });

  it.each(["", "2026-12-32", "31/12/2026"])("rechaza el periodo %j", (billingPeriod) => {
    expect(errorsOf({ ...valid, billingPeriod }).billingPeriod).toBe(PAYMENT_MESSAGES.billingPeriodInvalid);
  });

  it("rechaza observaciones de más de 500 caracteres", () => {
    expect(errorsOf({ ...valid, notes: "n".repeat(501) }).notes).toBe(PAYMENT_MESSAGES.notesTooLong);
  });

  it("los mensajes están en español", () => {
    expect(Object.values(PAYMENT_MESSAGES).every((message) => /[a-záéíóú]/i.test(message))).toBe(true);
    expect(PAYMENT_MESSAGES.paymentDateInFuture).toBe("La fecha de pago no puede ser posterior a hoy.");
  });
});

describe("id de pago", () => {
  it("acepta un uuid y rechaza el resto", () => {
    expect(paymentIdSchema.safeParse(SUBSCRIPTION_ID).success).toBe(true);
    expect(paymentIdSchema.safeParse("1").success).toBe(false);
    expect(paymentIdSchema.safeParse(undefined).success).toBe(false);
  });
});
