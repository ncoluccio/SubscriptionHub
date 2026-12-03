import { describe, expect, it } from "vitest";

import {
  CHANGE_STATUS_FIELDS,
  DELETE_SUBSCRIPTION_FIELDS,
  NO_CATEGORY_VALUE,
  SUBSCRIPTION_FORM_FIELDS,
  SUBSCRIPTION_MESSAGES,
  UPDATE_SUBSCRIPTION_FIELDS,
  changeStatusSchema,
  createSubscriptionSchema,
  deleteSubscriptionSchema,
  isHttpUrl,
  offCalendarMessage,
  updateSubscriptionSchema,
  type SubscriptionFormValues,
} from "@/features/subscriptions/schemas";
import { validateInput } from "@/lib/validation";

const CATEGORY_ID = "6f1c1b7e-8a8b-4f3e-9d47-2a7f0e5b9c11";
const SUBSCRIPTION_ID = "0b9d3c55-3c1e-4d3a-8f0e-7a2b6c9d1e22";

function form(overrides: Partial<SubscriptionFormValues> = {}): SubscriptionFormValues {
  return {
    name: "Netflix",
    description: "",
    websiteUrl: "",
    amount: "12,99",
    billingCycle: "monthly",
    status: "active",
    categoryId: CATEGORY_ID,
    startDate: "2026-01-31",
    nextBillingDate: "2026-02-28",
    ...overrides,
  };
}

function create(overrides: Partial<SubscriptionFormValues> = {}) {
  return validateInput(createSubscriptionSchema, SUBSCRIPTION_FORM_FIELDS, form(overrides));
}

function errorsOf(overrides: Partial<SubscriptionFormValues>) {
  const result = create(overrides);
  if (result.success) throw new Error("se esperaba un error de validación");
  return result.fieldErrors;
}

describe("createSubscriptionSchema: datos válidos", () => {
  it("valida y normaliza una suscripción completa", () => {
    const result = create({
      name: "  Netflix  ",
      description: "  Plan familiar ",
      websiteUrl: " https://www.netflix.com/es/ ",
      amount: " 12.99 ",
    });
    expect(result).toEqual({
      success: true,
      data: {
        name: "Netflix",
        description: "Plan familiar",
        websiteUrl: "https://www.netflix.com/es/",
        amount: 1299,
        billingCycle: "monthly",
        status: "active",
        categoryId: CATEGORY_ID,
        startDate: "2026-01-31",
        nextBillingDate: "2026-02-28",
      },
    });
  });

  it("«Sin categoría» es una opción válida (null)", () => {
    const result = create({ categoryId: NO_CATEGORY_VALUE });
    expect(result.success && result.data.categoryId).toBeNull();
  });

  it("descripción y sitio web vacíos se guardan como null", () => {
    const result = create({ description: "   ", websiteUrl: "  " });
    expect(result.success && result.data.description).toBeNull();
    expect(result.success && result.data.websiteUrl).toBeNull();
  });

  it.each(["monthly", "quarterly", "semiannual", "yearly"] as const)("acepta la periodicidad %s", (billingCycle) => {
    const next = { monthly: "2026-02-28", quarterly: "2026-04-30", semiannual: "2026-07-31", yearly: "2027-01-31" };
    expect(create({ billingCycle, nextBillingDate: next[billingCycle] }).success).toBe(true);
  });

  it.each(["active", "paused", "cancelled"] as const)("acepta el estado %s", (status) => {
    expect(create({ status }).success).toBe(true);
  });

  it("acepta una próxima renovación vencida si está en el calendario", () => {
    expect(create({ startDate: "2020-01-15", nextBillingDate: "2020-02-15" }).success).toBe(true);
  });

  it("ignora los campos que no son del formulario (user_id, currency, ancla…)", () => {
    const result = validateInput(createSubscriptionSchema, SUBSCRIPTION_FORM_FIELDS, {
      ...form(),
      user_id: "otro",
      currency: "USD",
      billing_anchor_day: 3,
      id: SUBSCRIPTION_ID,
    });
    expect(result.success).toBe(true);
    if (result.success) expect(Object.keys(result.data).sort()).toEqual([...SUBSCRIPTION_FORM_FIELDS].sort());
  });
});

describe("nombre", () => {
  it.each(["", "   ", "\t\n"])("es obligatorio (%j)", (name) => {
    expect(errorsOf({ name }).name).toBe(SUBSCRIPTION_MESSAGES.nameRequired);
  });

  it("admite 100 caracteres y rechaza 101 (contados como char_length)", () => {
    expect(create({ name: "a".repeat(100) }).success).toBe(true);
    expect(create({ name: "😀".repeat(100) }).success).toBe(true);
    expect(errorsOf({ name: "a".repeat(101) }).name).toBe(SUBSCRIPTION_MESSAGES.nameTooLong);
  });

  it("rechaza un valor que no es texto", () => {
    const result = validateInput(createSubscriptionSchema, SUBSCRIPTION_FORM_FIELDS, { ...form(), name: 42 });
    expect(result.success).toBe(false);
  });
});

describe("importe", () => {
  it.each([
    ["", SUBSCRIPTION_MESSAGES.amountRequired],
    ["0", SUBSCRIPTION_MESSAGES.amountNotPositive],
    ["0,00", SUBSCRIPTION_MESSAGES.amountNotPositive],
    ["-5", SUBSCRIPTION_MESSAGES.amountNotPositive],
    ["-0,01", SUBSCRIPTION_MESSAGES.amountNotPositive],
    ["12,999", SUBSCRIPTION_MESSAGES.amountInvalid],
    ["abc", SUBSCRIPTION_MESSAGES.amountInvalid],
    ["NaN", SUBSCRIPTION_MESSAGES.amountInvalid],
    ["Infinity", SUBSCRIPTION_MESSAGES.amountInvalid],
    ["1e3", SUBSCRIPTION_MESSAGES.amountInvalid],
    ["1.234,56", SUBSCRIPTION_MESSAGES.amountInvalid],
    ["1,234", SUBSCRIPTION_MESSAGES.amountInvalid],
    ["1.234", SUBSCRIPTION_MESSAGES.amountInvalid],
    ["100000", SUBSCRIPTION_MESSAGES.amountTooLarge],
    ["100000,00", SUBSCRIPTION_MESSAGES.amountTooLarge],
  ])("%j → %s", (amount, message) => {
    expect(errorsOf({ amount }).amount).toBe(message);
  });

  it.each([
    ["12,99", 1299],
    ["12.99", 1299],
    ["0,01", 1],
    ["99999,99", 9_999_999],
  ])("%j son %i céntimos", (amount, cents) => {
    const result = create({ amount });
    expect(result.success && result.data.amount).toBe(cents);
  });

  it("un número (no texto) se trata como vacío", () => {
    const result = validateInput(createSubscriptionSchema, SUBSCRIPTION_FORM_FIELDS, { ...form(), amount: 12.99 });
    expect(result.success ? null : result.fieldErrors.amount).toBe(SUBSCRIPTION_MESSAGES.amountRequired);
  });
});

describe("periodicidad, estado y categoría", () => {
  it.each(["weekly", "annual", "", "MONTHLY"])("rechaza la periodicidad %j", (billingCycle) => {
    expect(errorsOf({ billingCycle }).billingCycle).toBe(SUBSCRIPTION_MESSAGES.cycleInvalid);
  });

  it.each(["deleted", "ACTIVE", ""])("rechaza el estado %j", (status) => {
    expect(errorsOf({ status }).status).toBe(SUBSCRIPTION_MESSAGES.statusInvalid);
  });

  it("la categoría es obligatoria de elegir", () => {
    expect(errorsOf({ categoryId: "" }).categoryId).toBe(SUBSCRIPTION_MESSAGES.categoryRequired);
  });

  it.each(["no-es-uuid", "123", "null"])("rechaza la categoría %j", (categoryId) => {
    expect(errorsOf({ categoryId }).categoryId).toBe(SUBSCRIPTION_MESSAGES.categoryInvalid);
  });
});

describe("sitio web", () => {
  it.each(["https://example.com", "http://example.com/a?b=1#c", "HTTPS://EXAMPLE.COM", "https://localhost:3000/x"])(
    "acepta %j",
    (websiteUrl) => {
      expect(create({ websiteUrl }).success).toBe(true);
    },
  );

  it.each([
    "javascript:alert(1)",
    "data:text/html,hola",
    "ftp://example.com",
    "example.com",
    "https://",
    "http:///ruta",
    "https://exa mple.com",
    "https://example.com/a b",
    "mailto:a@b.c",
  ])("rechaza %j", (websiteUrl) => {
    expect(errorsOf({ websiteUrl }).websiteUrl).toBe(SUBSCRIPTION_MESSAGES.urlInvalid);
  });

  it("admite 2048 caracteres y rechaza 2049", () => {
    const base = "https://example.com/";
    expect(create({ websiteUrl: base + "a".repeat(2048 - base.length) }).success).toBe(true);
    expect(errorsOf({ websiteUrl: base + "a".repeat(2049 - base.length) }).websiteUrl).toBe(
      SUBSCRIPTION_MESSAGES.urlTooLong,
    );
  });

  it("isHttpUrl rechaza URL que la expresión acepta pero URL no interpreta", () => {
    expect(isHttpUrl("https://[::1")).toBe(false);
    expect(isHttpUrl("https://example.com")).toBe(true);
  });
});

describe("descripción", () => {
  it("admite 500 caracteres y rechaza 501", () => {
    expect(create({ description: "a".repeat(500) }).success).toBe(true);
    expect(errorsOf({ description: "a".repeat(501) }).description).toBe(SUBSCRIPTION_MESSAGES.descriptionTooLong);
  });
});

describe("fechas (D5)", () => {
  it.each(["", "2026-02-30", "31/01/2026", "hoy"])("rechaza la fecha de inicio %j", (startDate) => {
    expect(errorsOf({ startDate }).startDate).toBe(SUBSCRIPTION_MESSAGES.startDateInvalid);
  });

  it.each(["", "2026-02-29", "28/02/2026"])("rechaza la próxima renovación %j", (nextBillingDate) => {
    expect(errorsOf({ nextBillingDate }).nextBillingDate).toBe(SUBSCRIPTION_MESSAGES.nextBillingDateInvalid);
  });

  it("la próxima renovación debe ser posterior al inicio", () => {
    expect(errorsOf({ nextBillingDate: "2026-01-31" }).nextBillingDate).toBe(
      SUBSCRIPTION_MESSAGES.nextBillingNotAfterStart,
    );
    expect(errorsOf({ nextBillingDate: "2025-12-31" }).nextBillingDate).toBe(
      SUBSCRIPTION_MESSAGES.nextBillingNotAfterStart,
    );
  });

  it("rechaza una fecha fuera de calendario y sugiere la válida más cercana", () => {
    const message = errorsOf({ nextBillingDate: "2026-03-15" }).nextBillingDate;
    expect(message).toBe(offCalendarMessage("2026-01-31", "monthly", "2026-03-15"));
    expect(message).toContain("Fecha válida más cercana: 28/02/2026.");
    expect(message).toContain("mensual");
  });

  it("trimestral a +1 mes está fuera de calendario", () => {
    const message = errorsOf({ billingCycle: "quarterly", nextBillingDate: "2026-02-28" }).nextBillingDate;
    expect(message).toContain("trimestral");
    expect(message).toContain("30/04/2026");
  });

  it("comprueba las fechas aunque fallen otros campos", () => {
    const errors = errorsOf({ name: "", nextBillingDate: "2026-03-15" });
    expect(errors.name).toBe(SUBSCRIPTION_MESSAGES.nameRequired);
    expect(errors.nextBillingDate).toContain("Fecha válida más cercana");
  });

  it("no comprueba el calendario si la periodicidad o la fecha de inicio no son válidas", () => {
    const errors = errorsOf({ billingCycle: "weekly", nextBillingDate: "2026-03-15" });
    expect(errors.billingCycle).toBe(SUBSCRIPTION_MESSAGES.cycleInvalid);
    expect(errors.nextBillingDate).toBeUndefined();
  });

  it("acepta fin de mes y bisiesto en el calendario", () => {
    expect(create({ startDate: "2028-01-31", nextBillingDate: "2028-02-29" }).success).toBe(true);
    expect(create({ startDate: "2028-02-29", billingCycle: "yearly", nextBillingDate: "2029-02-28" }).success).toBe(
      true,
    );
  });
});

describe("updateSubscriptionSchema", () => {
  it("exige un id UUID", () => {
    const ok = validateInput(updateSubscriptionSchema, UPDATE_SUBSCRIPTION_FIELDS, { ...form(), id: SUBSCRIPTION_ID });
    expect(ok.success).toBe(true);
    const bad = validateInput(updateSubscriptionSchema, UPDATE_SUBSCRIPTION_FIELDS, { ...form(), id: "x" });
    expect(bad.success ? null : bad.fieldErrors.id).toBe(SUBSCRIPTION_MESSAGES.idInvalid);
  });

  it("aplica las mismas reglas de fechas", () => {
    const result = validateInput(updateSubscriptionSchema, UPDATE_SUBSCRIPTION_FIELDS, {
      ...form({ nextBillingDate: "2026-03-01" }),
      id: SUBSCRIPTION_ID,
    });
    expect(result.success ? null : result.fieldErrors.nextBillingDate).toContain("28/02/2026");
  });
});

describe("changeStatusSchema", () => {
  it("valida el estado y la fecha opcional", () => {
    expect(validateInput(changeStatusSchema, CHANGE_STATUS_FIELDS, { id: SUBSCRIPTION_ID, status: "paused" })).toEqual({
      success: true,
      data: { id: SUBSCRIPTION_ID, status: "paused", nextBillingDate: null },
    });
    expect(
      validateInput(changeStatusSchema, CHANGE_STATUS_FIELDS, {
        id: SUBSCRIPTION_ID,
        status: "active",
        nextBillingDate: "2027-01-31",
      }),
    ).toEqual({ success: true, data: { id: SUBSCRIPTION_ID, status: "active", nextBillingDate: "2027-01-31" } });
  });

  it("rechaza estados y fechas no válidos", () => {
    const result = validateInput(changeStatusSchema, CHANGE_STATUS_FIELDS, {
      id: SUBSCRIPTION_ID,
      status: "deleted",
      nextBillingDate: "2027-02-30",
    });
    expect(result.success ? null : result.fieldErrors).toEqual({
      status: SUBSCRIPTION_MESSAGES.statusInvalid,
      nextBillingDate: SUBSCRIPTION_MESSAGES.nextBillingDateInvalid,
    });
  });
});

describe("deleteSubscriptionSchema", () => {
  it("lee el id y returnToList (solo true cuenta)", () => {
    expect(validateInput(deleteSubscriptionSchema, DELETE_SUBSCRIPTION_FIELDS, { id: SUBSCRIPTION_ID })).toEqual({
      success: true,
      data: { id: SUBSCRIPTION_ID, returnToList: false },
    });
    expect(
      validateInput(deleteSubscriptionSchema, DELETE_SUBSCRIPTION_FIELDS, {
        id: SUBSCRIPTION_ID,
        returnToList: "true",
      }),
    ).toEqual({ success: true, data: { id: SUBSCRIPTION_ID, returnToList: false } });
    expect(
      validateInput(deleteSubscriptionSchema, DELETE_SUBSCRIPTION_FIELDS, { id: SUBSCRIPTION_ID, returnToList: true }),
    ).toEqual({ success: true, data: { id: SUBSCRIPTION_ID, returnToList: true } });
  });

  it("rechaza un id no válido", () => {
    expect(validateInput(deleteSubscriptionSchema, DELETE_SUBSCRIPTION_FIELDS, { id: "1" }).success).toBe(false);
  });
});
