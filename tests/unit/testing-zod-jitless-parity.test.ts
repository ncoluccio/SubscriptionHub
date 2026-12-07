/**
 * Testing, etapa 9 (iteración 3, QA-014): `z.config({ jitless: true })` (src/lib/zod.ts) no
 * cambia ningún resultado de validación. Para cada esquema de objeto de la app se valida un
 * corpus de entradas (válidas, campos ausentes, tipos erróneos, valores límite, claves extra y
 * claves peligrosas) con la ruta compilada de Zod (JIT, `jitless: false`) y sin ella
 * (`jitless: true`), y se exige el mismo `success`, los mismos datos y los mismos `issues`.
 *
 * Zod decide si compila un `z.object` (JIT) al CONSTRUIR el esquema, según `jitless` en ese
 * momento. Por eso se cargan dos copias de los módulos de esquemas: una real (con
 * `src/lib/zod.ts`, `jitless: true`) y otra con `@/lib/zod` sustituido por Zod sin configurar
 * (`jitless: false`), y se comprueba que esta segunda usa de verdad la ruta compilada.
 */
import { beforeAll, describe, expect, it, vi } from "vitest";
import { z as rawZ } from "zod";

type AnySchema = { safeParse: (input: unknown) => unknown };
type SchemaSet = Record<string, AnySchema>;

async function loadSchemas(): Promise<SchemaSet> {
  const auth = await import("@/features/auth/schemas");
  const categories = await import("@/features/categories/schemas");
  const payments = await import("@/features/payments/schemas");
  const subscriptions = await import("@/features/subscriptions/schemas");
  return {
    login: auth.loginSchema,
    register: auth.registerSchema,
    forgotPassword: auth.forgotPasswordSchema,
    resetPassword: auth.resetPasswordSchema,
    createCategory: categories.createCategorySchema,
    updateCategory: categories.updateCategorySchema,
    deleteCategory: categories.deleteCategorySchema,
    registerPayment: payments.registerPaymentSchema({ today: "2026-12-05", startDate: "2026-01-31" }),
    registerPaymentNoStart: payments.registerPaymentSchema({ today: "2026-12-05" }),
    createSubscription: subscriptions.createSubscriptionSchema,
    updateSubscription: subscriptions.updateSubscriptionSchema,
    subscriptionVersion: subscriptions.subscriptionVersionSchema,
    changeStatus: subscriptions.changeStatusSchema,
    deleteSubscription: subscriptions.deleteSubscriptionSchema,
  };
}

let jitSchemas: SchemaSet = {};
let jitlessSchemas: SchemaSet = {};
let jitlessFlag: boolean | undefined;

beforeAll(async () => {
  // Copia con JIT: `@/lib/zod` sustituido por el Zod de este archivo, sin jitless.
  rawZ.config({ jitless: false });
  vi.resetModules();
  vi.doMock("@/lib/zod", () => ({ z: rawZ }));
  jitSchemas = await loadSchemas();
  vi.doUnmock("@/lib/zod");

  // Copia real (la de la app): src/lib/zod.ts activa jitless al cargarse.
  vi.resetModules();
  const real = await import("@/lib/zod");
  jitlessFlag = real.z.config().jitless;
  jitlessSchemas = await loadSchemas();
});

const UUID = "3f1c2b8e-9a4d-4c3b-8f2e-1a2b3c4d5e6f";

const VALID: Record<string, Record<string, unknown>> = {
  login: { email: "ana@example.test", password: "secreto-123" },
  register: { email: "ana@example.test", password: "Contraseña-segura-1", confirmPassword: "Contraseña-segura-1" },
  forgotPassword: { email: "ana@example.test" },
  resetPassword: { password: "Contraseña-segura-1", confirmPassword: "Contraseña-segura-1" },
  createCategory: { name: "Ocio", color: "#3b82f6" },
  updateCategory: { id: UUID, name: "Ocio", color: "#3B82F6" },
  deleteCategory: { id: UUID },
  registerPayment: {
    subscriptionId: UUID,
    billingPeriod: "2026-02-28",
    amount: "9,99",
    paymentDate: "2026-03-01",
    notes: "",
  },
  registerPaymentNoStart: {
    subscriptionId: UUID,
    billingPeriod: "2026-02-28",
    amount: "12.5",
    paymentDate: "2026-12-05",
    notes: "Nota",
  },
  createSubscription: {
    name: "Netflix",
    description: "",
    websiteUrl: "https://netflix.com",
    amount: "12,99",
    billingCycle: "monthly",
    status: "active",
    categoryId: "none",
    startDate: "2026-01-31",
    nextBillingDate: "2026-02-28",
  },
  updateSubscription: {
    id: UUID,
    name: "Netflix",
    description: "Plan estándar",
    websiteUrl: "",
    amount: "99999,99",
    billingCycle: "yearly",
    status: "paused",
    categoryId: UUID,
    startDate: "2024-02-29",
    nextBillingDate: "2027-02-28",
  },
  subscriptionVersion: { expectedUpdatedAt: "2026-12-05T10:11:12.123456+00:00" },
  changeStatus: { id: UUID, status: "active", nextBillingDate: "" },
  deleteSubscription: { id: UUID, returnToList: true },
};

const BAD_VALUES: unknown[] = [
  undefined,
  null,
  "",
  "   ",
  0,
  -1,
  1e21,
  Number.NaN,
  true,
  [],
  {},
  "x".repeat(3000),
  "2026-02-30",
  "<script>alert(1)</script>",
  "0,00",
  "1.234,56",
  "javascript:alert(1)",
  "zz-not-a-uuid",
  "cancelled",
  "quarterly",
  "ÁÉÍ ñ 💳",
];

/** Entradas derivadas de una válida: sin cada campo, cada campo con cada valor malo, extras. */
function corpus(valid: Record<string, unknown>): unknown[] {
  const inputs: unknown[] = [valid, {}, null, undefined, "texto", 42, [valid]];
  for (const key of Object.keys(valid)) {
    const without = { ...valid };
    delete without[key];
    inputs.push(without);
    for (const bad of BAD_VALUES) inputs.push({ ...valid, [key]: bad });
  }
  inputs.push({ ...valid, user_id: UUID, extra: 1 });
  inputs.push(JSON.parse(`{"__proto__": {"polluted": true}, ${JSON.stringify(valid).slice(1)}`));
  inputs.push(Object.assign(Object.create(null), valid));
  return inputs;
}

/** Resultado serializable; un esquema que lanza se compara por su mensaje. */
function parseWith(schema: AnySchema, input: unknown): unknown {
  try {
    return JSON.parse(JSON.stringify(schema.safeParse(input) ?? null));
  } catch (error) {
    return { threw: error instanceof Error ? `${error.name}: ${error.message}` : String(error) };
  }
}

describe("QA-014: jitless no cambia los resultados de validación", () => {
  it("la copia de la app tiene jitless activo y la de comparación usa la ruta compilada (JIT)", () => {
    expect(jitlessFlag).toBe(true);
    const valid = VALID.createCategory;
    const jit = jitSchemas.createCategory;
    const jitless = jitlessSchemas.createCategory;
    if (!valid || !jit || !jitless) throw new Error("sin esquemas");
    const spy = vi.spyOn(globalThis, "Function");
    parseWith(jitless, valid);
    expect(spy).not.toHaveBeenCalled();
    parseWith(jit, valid);
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });

  it.each(Object.keys(VALID))("%s: mismo resultado con y sin JIT en todo el corpus", (name) => {
    const jit = jitSchemas[name];
    const jitless = jitlessSchemas[name];
    const valid = VALID[name];
    if (!jit || !jitless || !valid) throw new Error(`Sin esquema o entrada para ${name}`);
    // La entrada válida debe serlo de verdad (si no, el corpus solo probaría errores).
    expect(parseWith(jitless, valid)).toMatchObject({ success: true });
    for (const input of corpus(valid)) {
      expect(parseWith(jitless, input)).toEqual(parseWith(jit, input));
    }
  });
});
