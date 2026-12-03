/**
 * Traducción de errores de pagos (etapa 6): códigos estables de
 * `register_subscription_payment` (P0001) y de PostgreSQL/PostgREST a mensajes fijos en
 * español, sin texto interno.
 */
import { describe, expect, it } from "vitest";

import {
  PAYMENT_ERROR_MESSAGES,
  PAYMENT_RPC_ERRORS,
  getPaymentErrorMessage,
  getPaymentRpcErrorCode,
} from "@/features/payments/errors";

describe("errores de la función de registro (P0001)", () => {
  it.each(["period_not_pending", "period_already_paid"])(
    "%s → la renovación ya se registró o cambió (conflicto, se refrescan los datos)",
    (message) => {
      expect(getPaymentErrorMessage({ code: "P0001", message }, "register")).toEqual({
        message: PAYMENT_ERROR_MESSAGES.conflict,
        reason: "conflict",
      });
      expect(PAYMENT_ERROR_MESSAGES.conflict).toContain("Esta renovación ya se registró o cambió");
    },
  );

  it.each([
    ["invalid_amount", "amount"],
    ["invalid_payment_date", "paymentDate"],
    ["payment_date_in_future", "paymentDate"],
    ["payment_date_before_start", "paymentDate"],
    ["notes_too_long", "notes"],
  ])("%s se asocia al campo %s", (message, field) => {
    expect(getPaymentErrorMessage({ code: "P0001", message }, "register").field).toBe(field);
  });

  it("suscripción inexistente, ajena o no activa → mensaje propio y refresco", () => {
    expect(getPaymentErrorMessage({ code: "P0001", message: "subscription_not_found" }, "register")).toEqual({
      message: PAYMENT_ERROR_MESSAGES.subscriptionNotFound,
      reason: "stale",
    });
    expect(getPaymentErrorMessage({ code: "P0001", message: "subscription_not_active" }, "register")).toEqual({
      message: PAYMENT_ERROR_MESSAGES.subscriptionNotActive,
      reason: "stale",
    });
  });

  it("sin sesión → sesión caducada", () => {
    expect(getPaymentErrorMessage({ code: "P0001", message: "not_authenticated" }, "register").message).toBe(
      PAYMENT_ERROR_MESSAGES.sessionExpired,
    );
  });

  it("todos los códigos conocidos tienen traducción y no se muestra el código", () => {
    for (const code of PAYMENT_RPC_ERRORS) {
      const translated = getPaymentErrorMessage({ code: "P0001", message: code }, "register");
      expect(translated.message).not.toContain(code);
      expect(translated.message).not.toBe(PAYMENT_ERROR_MESSAGES.registerFailed);
    }
  });

  it("un P0001 con un mensaje desconocido no se muestra: mensaje genérico", () => {
    const translated = getPaymentErrorMessage({ code: "P0001", message: "internal detail: x" }, "register");
    expect(translated).toEqual({ message: PAYMENT_ERROR_MESSAGES.registerFailed });
    expect(getPaymentRpcErrorCode({ code: "P0001", message: "internal detail: x" })).toBeNull();
    expect(getPaymentRpcErrorCode({ code: "XX000", message: "period_not_pending" })).toBeNull();
    expect(getPaymentRpcErrorCode(null)).toBeNull();
  });
});

describe("errores de PostgreSQL y PostgREST", () => {
  it("23505 al registrar (unicidad por renovación) → conflicto", () => {
    expect(getPaymentErrorMessage({ code: "23505" }, "register").reason).toBe("conflict");
  });

  it.each(["23514", "23502", "22001", "22P02", "22007", "22008", "22003"])(
    "%s al registrar → datos no válidos",
    (code) => {
      expect(getPaymentErrorMessage({ code }, "register").message).toBe(PAYMENT_ERROR_MESSAGES.invalidData);
    },
  );

  it("42501 (p. ej. anónimo sin EXECUTE) → sin permiso", () => {
    expect(getPaymentErrorMessage({ code: "42501" }, "register").message).toBe(PAYMENT_ERROR_MESSAGES.forbidden);
    expect(getPaymentErrorMessage({ code: "42501" }, "list").message).toBe(PAYMENT_ERROR_MESSAGES.forbidden);
  });

  it.each(["PGRST301", "PGRST302", "PGRST303"])("%s (JWT) → sesión caducada", (code) => {
    expect(getPaymentErrorMessage({ code }, "read").message).toBe(PAYMENT_ERROR_MESSAGES.sessionExpired);
  });

  it("otros errores → mensaje genérico de la operación, nunca el texto interno", () => {
    const internal = { code: "XX000", message: 'relation "payments" does not exist' };
    expect(getPaymentErrorMessage(internal, "list").message).toBe(PAYMENT_ERROR_MESSAGES.loadFailed);
    expect(getPaymentErrorMessage(internal, "read").message).toBe(PAYMENT_ERROR_MESSAGES.readFailed);
    expect(getPaymentErrorMessage(internal, "register").message).toBe(PAYMENT_ERROR_MESSAGES.registerFailed);
    expect(getPaymentErrorMessage(undefined, "register").message).toBe(PAYMENT_ERROR_MESSAGES.registerFailed);
  });

  it("los códigos de datos no válidos al leer no se tratan como datos del pago", () => {
    expect(getPaymentErrorMessage({ code: "22P02" }, "read").message).toBe(PAYMENT_ERROR_MESSAGES.readFailed);
  });
});
