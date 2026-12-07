import { describe, expect, it } from "vitest";

import {
  SUBSCRIPTION_ERROR_MESSAGES,
  getSubscriptionErrorMessage,
  type SubscriptionOperation,
} from "@/features/subscriptions/errors";

const WRITES: SubscriptionOperation[] = ["create", "update", "status", "delete"];

describe("getSubscriptionErrorMessage", () => {
  it("23503 al eliminar → tiene pagos (ofrece cancelarla)", () => {
    expect(getSubscriptionErrorMessage({ code: "23503" }, "delete")).toEqual({
      message: SUBSCRIPTION_ERROR_MESSAGES.hasPayments,
      reason: "has-payments",
    });
  });

  it.each(["create", "update"] as const)("23503 y 42501 al guardar (%s) → categoría no disponible", (operation) => {
    for (const code of ["23503", "42501"]) {
      expect(getSubscriptionErrorMessage({ code }, operation)).toEqual({
        message: SUBSCRIPTION_ERROR_MESSAGES.categoryUnavailable,
        field: "categoryId",
      });
    }
  });

  it.each(["23514", "23502", "22001", "22P02", "22007", "22008"])("%s al escribir → datos no válidos", (code) => {
    for (const operation of WRITES) {
      expect(getSubscriptionErrorMessage({ code }, operation).message).toBe(SUBSCRIPTION_ERROR_MESSAGES.invalidData);
    }
  });

  it("los códigos de datos no válidos al leer dan el mensaje genérico de la lectura", () => {
    expect(getSubscriptionErrorMessage({ code: "22P02" }, "list").message).toBe(SUBSCRIPTION_ERROR_MESSAGES.loadFailed);
    expect(getSubscriptionErrorMessage({ code: "22P02" }, "read").message).toBe(SUBSCRIPTION_ERROR_MESSAGES.readFailed);
  });

  it.each(["list", "read", "status", "delete"] as const)("42501 en %s → sin permiso", (operation) => {
    expect(getSubscriptionErrorMessage({ code: "42501" }, operation).message).toBe(
      SUBSCRIPTION_ERROR_MESSAGES.forbidden,
    );
  });

  it.each(["PGRST301", "PGRST302", "PGRST303"])("%s (JWT) → sesión caducada", (code) => {
    expect(getSubscriptionErrorMessage({ code }, "update").message).toBe(SUBSCRIPTION_ERROR_MESSAGES.sessionExpired);
  });

  it.each([
    ["list", SUBSCRIPTION_ERROR_MESSAGES.loadFailed],
    ["read", SUBSCRIPTION_ERROR_MESSAGES.readFailed],
    ["create", SUBSCRIPTION_ERROR_MESSAGES.createFailed],
    ["update", SUBSCRIPTION_ERROR_MESSAGES.updateFailed],
    ["status", SUBSCRIPTION_ERROR_MESSAGES.statusFailed],
    ["delete", SUBSCRIPTION_ERROR_MESSAGES.deleteFailed],
  ] as const)("un error desconocido en %s da el mensaje genérico", (operation, message) => {
    expect(getSubscriptionErrorMessage({ code: "XX000" }, operation).message).toBe(message);
    expect(getSubscriptionErrorMessage(null, operation).message).toBe(message);
    expect(getSubscriptionErrorMessage({}, operation).message).toBe(message);
  });

  it("nunca devuelve el texto interno del error", () => {
    const internal = { code: "23514", message: 'violates check constraint "subscriptions_amount_range"' };
    const { message } = getSubscriptionErrorMessage(internal, "create");
    expect(message).not.toContain("constraint");
    expect(message).not.toContain("subscriptions_");
  });

  it("ningún mensaje contiene detalles técnicos y todos son frases completas", () => {
    for (const message of Object.values(SUBSCRIPTION_ERROR_MESSAGES)) {
      expect(message).not.toMatch(/error|exception|PGRST|\d{5}|constraint|violat/i);
      expect(message).toMatch(/\.$/);
    }
  });
});
