/**
 * Tests añadidos por Testing (etapa 6, iteración 1): límites de mes y año en
 * Europe/Madrid del «Gasto real registrado» (con el "hoy" que calcula el servidor) y
 * entradas hostiles al esquema de registro de pagos.
 */
import { describe, expect, it } from "vitest";

import { registerPaymentSchema, REGISTER_PAYMENT_FIELDS } from "@/features/payments/schemas";
import { todayInMadrid } from "@/lib/domain/dates";
import { summarizePayments } from "@/lib/domain/payments";
import { validateInput } from "@/lib/validation";

describe("gasto real: límites de mes y año con el hoy de Europe/Madrid", () => {
  const payments = [
    { amountCents: 100, paymentDate: "2025-12-31" },
    { amountCents: 200, paymentDate: "2026-01-01" },
    { amountCents: 400, paymentDate: "2026-11-30" },
    { amountCents: 800, paymentDate: "2026-12-01" },
    { amountCents: 1600, paymentDate: "2026-12-31" },
    { amountCents: 3200, paymentDate: "2027-01-01" },
  ];

  it.each([
    // 31/12/2026 22:59:59 UTC = 23:59:59 en Madrid (UTC+1): aún es diciembre de 2026.
    ["2026-12-31T22:59:59Z", { monthCents: 2400, yearCents: 3000 }],
    // 31/12/2026 23:00:00 UTC = 00:00 del 01/01/2027 en Madrid: ya es enero de 2027.
    ["2026-12-31T23:00:00Z", { monthCents: 3200, yearCents: 3200 }],
    // 30/11/2026 23:30 UTC = 01/12/2026 00:30 en Madrid.
    ["2026-11-30T23:30:00Z", { monthCents: 2400, yearCents: 3000 }],
    // 31/12/2025 23:00 UTC = 01/01/2026 en Madrid: diciembre de 2025 ya no cuenta en el año.
    ["2025-12-31T23:00:00Z", { monthCents: 200, yearCents: 3000 }],
  ] as const)("con el reloj en %s", (instant, expected) => {
    const summary = summarizePayments(payments, todayInMadrid(new Date(instant)));

    expect(summary).toEqual({ ...expected, totalCents: 6300, count: 6 });
  });

  it("en horario de verano (UTC+2) el cambio de mes también sigue a Madrid", () => {
    expect(todayInMadrid(new Date("2026-06-30T21:59:59Z"))).toBe("2026-06-30");
    expect(todayInMadrid(new Date("2026-06-30T22:00:00Z"))).toBe("2026-07-01");
  });
});

describe("esquema de registro: entradas hostiles", () => {
  const schema = registerPaymentSchema({ today: "2026-12-03", startDate: "2026-01-31" });
  const base = {
    subscriptionId: "4f7c2a8e-1b3d-4c5e-9f60-718293a4b5c6",
    billingPeriod: "2026-12-31",
    amount: "9,99",
    paymentDate: "2026-12-03",
    notes: "",
  };

  function check(overrides: Record<string, unknown>) {
    return validateInput(schema, REGISTER_PAYMENT_FIELDS, { ...base, ...overrides });
  }

  it.each(["NaN", "Infinity", "-Infinity", "1e3", "1E2", "0x10", "12,999", "100000", "0,00", "-0", "١٢"])(
    "rechaza el importe %s",
    (amount) => {
      const result = check({ amount });

      expect(result.success).toBe(false);
      if (!result.success) expect(result.fieldErrors.amount).toBeDefined();
    },
  );

  it.each([Number.NaN, Number.POSITIVE_INFINITY, 12.99, null, ["9,99"], { value: "9,99" }])(
    "rechaza un importe que no es texto (%s)",
    (amount) => {
      expect(check({ amount }).success).toBe(false);
    },
  );

  it("acepta 99.999,99 y 0,01", () => {
    const high = check({ amount: "99999,99" });
    const low = check({ amount: "0.01" });

    expect(high.success && high.data.amount).toBe(9_999_999);
    expect(low.success && low.data.amount).toBe(1);
  });

  it.each(["2026-12-04", "2026-02-30", "03/12/2026", "2026-12-03T00:00:00Z", ""])(
    "rechaza la fecha de pago %s (futura, inexistente o con otro formato)",
    (paymentDate) => {
      const result = check({ paymentDate });

      expect(result.success).toBe(false);
      if (!result.success) expect(result.fieldErrors.paymentDate).toBeDefined();
    },
  );

  it("permite el pago anticipado (fecha de pago anterior al periodo) si no es futura", () => {
    const result = check({ billingPeriod: "2026-12-31", paymentDate: "2026-12-01" });

    expect(result.success).toBe(true);
  });

  it("observaciones de solo espacios o saltos de línea → null", () => {
    const result = check({ notes: " \n\t  \r\n " });

    expect(result.success && result.data.notes).toBeNull();
  });

  it("ignora user_id, next_billing_date y cualquier otro campo enviado por el cliente", () => {
    const result = check({ user_id: "otro", next_billing_date: "2099-01-01", billing_period: "2000-01-01" });

    expect(result.success).toBe(true);
    if (result.success) expect(Object.keys(result.data).sort()).toEqual([...REGISTER_PAYMENT_FIELDS].sort());
  });
});
