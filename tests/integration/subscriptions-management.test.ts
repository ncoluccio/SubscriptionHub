/**
 * Gestión de suscripciones (etapa 5, RF-03, RN-04 a RN-13, D2 a D6) contra el Supabase
 * local de pruebas, con clientes de usuarios reales (clave publicable, sin service_role) y
 * un cliente anónimo. Las operaciones son las mismas que hacen `queries.ts` y `actions.ts`
 * (mismas columnas, filtros y relaciones embebidas). Tras cada operación se relee el
 * estado real de la BD con el cliente propietario.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { getAnchorDay, getRenewalDate, proposeNextBillingDate } from "@/lib/domain/billing";
import { fromCents, toCents } from "@/lib/domain/money";

import {
  countOwn,
  createAnonClient,
  createTestUser,
  deleteAllUserData,
  expectPgError,
  insertCategory,
  insertPayment,
  insertSubscription,
  PG,
  readPayment,
  readSubscription,
  type LooseClient,
  type TestUser,
  type TypedClient,
  unique,
} from "./helpers/supabase";

let ana: TestUser;
let bruno: TestUser;

beforeAll(async () => {
  [ana, bruno] = await Promise.all([createTestUser("submgmt-ana"), createTestUser("submgmt-bruno")]);
});

afterAll(async () => {
  await deleteAllUserData(ana);
  await deleteAllUserData(bruno);
});

/** Misma consulta que `listSubscriptionsPageData` (una petición con categoría y número de pagos). */
const LIST_SELECT =
  "id, name, description, website_url, amount, billing_cycle, status, start_date, billing_anchor_day, next_billing_date, cancelled_at, created_at, updated_at, category:categories(id, name, color), payments(count)";

async function listOwn(client: TypedClient, userId: string) {
  const { data, error } = await client.from("subscriptions").select(LIST_SELECT).eq("user_id", userId);
  if (error) throw new Error(`No se pudo listar: ${error.message}`);
  return data;
}

/** Columnas que escribe la Server Action al crear (sin user_id, currency, id ni fechas de auditoría). */
function actionColumns(startDate: string, overrides: Record<string, unknown> = {}) {
  const today = "2026-12-03";
  return {
    category_id: null,
    name: unique("Acción"),
    description: null,
    website_url: null,
    amount: fromCents(toCents(12.99)),
    billing_cycle: "monthly" as const,
    status: "active" as const,
    start_date: startDate,
    billing_anchor_day: getAnchorDay(startDate),
    next_billing_date: proposeNextBillingDate(startDate, "monthly", today),
    cancelled_at: null,
    ...overrides,
  };
}

describe("listado: una sola consulta con categoría y número de pagos", () => {
  it("devuelve la categoría embebida, «Sin categoría» como null y el número de pagos", async () => {
    const category = await insertCategory(ana, { name: unique("Vídeo"), color: "#ef4444" });
    const withCategory = await insertSubscription(ana, { category_id: category.id });
    const withoutCategory = await insertSubscription(ana, { category_id: null });
    // Dos renovaciones consecutivas (cada pago abona la renovación pendiente y la avanza).
    await insertPayment(ana, withCategory.id);
    await insertPayment(ana, withCategory.id);

    const list = await listOwn(ana.client, ana.id);

    const first = list.find((row) => row.id === withCategory.id);
    expect(first?.category).toEqual({ id: category.id, name: category.name, color: "#ef4444" });
    expect(first?.payments).toEqual([{ count: 2 }]);
    const second = list.find((row) => row.id === withoutCategory.id);
    expect(second?.category).toBeNull();
    expect(second?.payments).toEqual([{ count: 0 }]);
    expect(list).toHaveLength(await countOwn(ana, "subscriptions"));
  });

  it("no incluye suscripciones de otro usuario, ni pidiendo su user_id", async () => {
    const brunoSubscription = await insertSubscription(bruno);

    expect((await listOwn(ana.client, ana.id)).some((row) => row.id === brunoSubscription.id)).toBe(false);
    expect(await listOwn(ana.client, bruno.id)).toEqual([]);
  });
});

describe("creación (columnas de la Server Action)", () => {
  it("crea con user_id de la sesión, EUR y los valores calculados, sin desplazar las fechas", async () => {
    const category = await insertCategory(ana);
    const columns = actionColumns("2026-01-31", {
      category_id: category.id,
      description: "Plan familiar",
      website_url: "https://www.example.com/plan",
    });

    const { data, error } = await ana.client.from("subscriptions").insert(columns).select("id, name").single();

    expect(error).toBeNull();
    const stored = await readSubscription(ana.client, data?.id ?? "");
    expect(stored).toMatchObject({
      user_id: ana.id,
      category_id: category.id,
      currency: "EUR",
      amount: 12.99,
      status: "active",
      start_date: "2026-01-31",
      billing_anchor_day: 31,
      next_billing_date: "2026-12-31",
      cancelled_at: null,
      description: "Plan familiar",
      website_url: "https://www.example.com/plan",
    });
    expect(toCents(stored?.amount ?? 0)).toBe(1299);
  });

  it.each([
    ["31/01/2026 → 28/02/2026", "2026-01-31", "monthly", 1],
    ["31/01/2028 → 29/02/2028", "2028-01-31", "monthly", 1],
    ["31/10/2026 trimestral → 31/01/2027", "2026-10-31", "quarterly", 1],
    ["29/02/2028 anual → 28/02/2029", "2028-02-29", "yearly", 1],
    ["31/08/2026 semestral → 28/02/2027", "2026-08-31", "semiannual", 1],
    ["31/01/2026 mensual, 2.ª renovación → 31/03/2026", "2026-01-31", "monthly", 2],
  ] as const)("la BD acepta el calendario del dominio: %s", async (_label, start, cycle, n) => {
    const next = getRenewalDate(start, cycle, n);
    const { data, error } = await ana.client
      .from("subscriptions")
      .insert(actionColumns(start, { billing_cycle: cycle, next_billing_date: next }))
      .select("id")
      .single();

    expect(error).toBeNull();
    const stored = await readSubscription(ana.client, data?.id ?? "");
    expect(stored).toMatchObject({
      start_date: start,
      next_billing_date: next,
      billing_anchor_day: getAnchorDay(start),
    });
  });

  it("crea una suscripción cancelada con cancelled_at y rechaza una cancelada sin él (RN-09)", async () => {
    const ok = await ana.client
      .from("subscriptions")
      .insert(actionColumns("2026-01-31", { status: "cancelled", cancelled_at: new Date().toISOString() }))
      .select("id")
      .single();
    expect(ok.error).toBeNull();

    const name = unique("Cancelada sin fecha");
    const bad = await ana.client
      .from("subscriptions")
      .insert(actionColumns("2026-01-31", { name, status: "cancelled", cancelled_at: null }));
    expectPgError(bad.error, PG.checkViolation);
    expect((await ana.client.from("subscriptions").select("id").eq("name", name)).data).toEqual([]);
  });

  it("rechaza una categoría de otro usuario o inexistente (RN-12, D2)", async () => {
    const brunoCategory = await insertCategory(bruno);
    const before = await countOwn(ana, "subscriptions");

    const foreign = await ana.client
      .from("subscriptions")
      .insert(actionColumns("2026-01-31", { category_id: brunoCategory.id }));
    const missing = await ana.client
      .from("subscriptions")
      .insert(actionColumns("2026-01-31", { category_id: "00000000-0000-4000-8000-000000000000" }));

    expectPgError(foreign.error, PG.insufficientPrivilege);
    expectPgError(missing.error, PG.insufficientPrivilege);
    expect(await countOwn(ana, "subscriptions")).toBe(before);
  });
});

describe("columnas protegidas al crear (privilegios de columna, etapa 5)", () => {
  it.each([
    ["id", { id: "11111111-1111-4111-8111-111111111111" }],
    ["created_at", { created_at: "2000-01-01T00:00:00Z" }],
    ["updated_at", { updated_at: "2000-01-01T00:00:00Z" }],
    ["currency", { currency: "EUR" }],
  ])("indicar %s se rechaza con 42501 y no crea la fila", async (_column, extra) => {
    const name = unique("Protegida");
    const loose: LooseClient = ana.loose;

    const { error } = await loose.from("subscriptions").insert({ ...actionColumns("2026-01-31", { name }), ...extra });

    expectPgError(error, PG.insufficientPrivilege);
    expect((await ana.client.from("subscriptions").select("id").eq("name", name)).data).toEqual([]);
  });

  it("sin columnas protegidas, id, fechas de auditoría y moneda toman su valor por defecto", async () => {
    const before = Date.now();
    const { data, error } = await ana.client
      .from("subscriptions")
      .insert(actionColumns("2026-01-31"))
      .select("id, created_at, updated_at, currency")
      .single();

    expect(error).toBeNull();
    expect(data?.currency).toBe("EUR");
    expect(Date.parse(data?.created_at ?? "")).toBeGreaterThanOrEqual(before - 60_000);
    expect(data?.updated_at).toBe(data?.created_at);
  });
});

describe("edición", () => {
  it("cambia importe, categoría, periodicidad y fechas recalculadas; id, user_id y created_at no cambian", async () => {
    const original = await insertSubscription(ana);
    const category = await insertCategory(ana);
    const start = "2026-03-31";

    const { data, error } = await ana.client
      .from("subscriptions")
      .update({
        name: "Renombrada",
        amount: fromCents(2550),
        category_id: category.id,
        billing_cycle: "quarterly",
        start_date: start,
        billing_anchor_day: getAnchorDay(start),
        next_billing_date: getRenewalDate(start, "quarterly", 1),
        description: "Nueva descripción",
        website_url: "http://example.org",
      })
      .eq("id", original.id)
      .eq("user_id", ana.id)
      .select("id, name")
      .maybeSingle();

    expect(error).toBeNull();
    expect(data).toEqual({ id: original.id, name: "Renombrada" });
    const stored = await readSubscription(ana.client, original.id);
    expect(stored).toMatchObject({
      id: original.id,
      user_id: ana.id,
      created_at: original.created_at,
      amount: 25.5,
      category_id: category.id,
      billing_cycle: "quarterly",
      start_date: "2026-03-31",
      billing_anchor_day: 31,
      next_billing_date: "2026-06-30",
      description: "Nueva descripción",
      website_url: "http://example.org",
    });
    expect(Date.parse(stored?.updated_at ?? "")).toBeGreaterThan(Date.parse(original.updated_at));
  });

  it("cambiar la fecha de inicio sin recalcular el ancla se rechaza (D5): la app siempre recalcula", async () => {
    const original = await insertSubscription(ana);

    const { error } = await ana.client.from("subscriptions").update({ start_date: "2026-01-15" }).eq("id", original.id);

    expectPgError(error, PG.checkViolation);
    expect(await readSubscription(ana.client, original.id)).toEqual(original);
  });

  it("pasar a «Sin categoría» funciona", async () => {
    const category = await insertCategory(ana);
    const original = await insertSubscription(ana, { category_id: category.id });

    const { error } = await ana.client.from("subscriptions").update({ category_id: null }).eq("id", original.id);

    expect(error).toBeNull();
    expect((await readSubscription(ana.client, original.id))?.category_id).toBeNull();
  });

  it("los pagos conservan su importe histórico al cambiar el importe de la suscripción", async () => {
    const subscription = await insertSubscription(ana, { amount: 9.99 });
    const payment = await insertPayment(ana, subscription.id, { amount: 9.99 });

    const { error } = await ana.client.from("subscriptions").update({ amount: 14.99 }).eq("id", subscription.id);

    expect(error).toBeNull();
    expect((await readSubscription(ana.client, subscription.id))?.amount).toBe(14.99);
    expect(await readPayment(ana.client, payment.id)).toEqual(payment);
  });

  it.each([
    ["id", { id: "11111111-1111-4111-8111-111111111111" }],
    ["created_at", { created_at: "2000-01-01T00:00:00Z" }],
    ["updated_at", { updated_at: "2000-01-01T00:00:00Z" }],
    ["user_id (con su propio valor)", "own-user-id"],
    ["currency", { currency: "EUR" }],
  ] as const)("modificar %s se rechaza con 42501 sin cambiar la fila", async (_column, extra) => {
    const original = await insertSubscription(ana);
    const patch = extra === "own-user-id" ? { user_id: ana.id } : extra;

    const { error } = await ana.loose
      .from("subscriptions")
      .update({ name: "No debe cambiar", ...patch })
      .eq("id", original.id);

    expectPgError(error, PG.insufficientPrivilege);
    expect(await readSubscription(ana.client, original.id)).toEqual(original);
  });
});

describe("estados (RF-03.4, RN-09)", () => {
  it("cancelar fija cancelled_at y reactivar lo limpia", async () => {
    const original = await insertSubscription(ana);
    const cancelledAt = new Date().toISOString();

    const cancel = await ana.client
      .from("subscriptions")
      .update({ status: "cancelled", cancelled_at: cancelledAt })
      .eq("id", original.id)
      .eq("user_id", ana.id)
      .select("id")
      .maybeSingle();
    expect(cancel.error).toBeNull();
    const cancelled = await readSubscription(ana.client, original.id);
    expect(cancelled?.status).toBe("cancelled");
    expect(Date.parse(cancelled?.cancelled_at ?? "")).toBe(Date.parse(cancelledAt));

    const reactivate = await ana.client
      .from("subscriptions")
      .update({ status: "active", cancelled_at: null })
      .eq("id", original.id);
    expect(reactivate.error).toBeNull();
    expect(await readSubscription(ana.client, original.id)).toMatchObject({ status: "active", cancelled_at: null });
  });

  it("pausar conserva la próxima renovación almacenada", async () => {
    const original = await insertSubscription(ana);

    const { error } = await ana.client
      .from("subscriptions")
      .update({ status: "paused", cancelled_at: null })
      .eq("id", original.id);

    expect(error).toBeNull();
    expect(await readSubscription(ana.client, original.id)).toMatchObject({
      status: "paused",
      next_billing_date: original.next_billing_date,
    });
  });

  it("reactivar actualizando la renovación a una fecha del calendario", async () => {
    const original = await insertSubscription(ana, { status: "paused" });
    const next = getRenewalDate(original.start_date, "monthly", 11);

    const { error } = await ana.client
      .from("subscriptions")
      .update({ status: "active", cancelled_at: null, next_billing_date: next })
      .eq("id", original.id);

    expect(error).toBeNull();
    expect(await readSubscription(ana.client, original.id)).toMatchObject({
      status: "active",
      next_billing_date: next,
    });
  });

  it.each([
    ["pausada con cancelled_at", { status: "paused" as const, cancelled_at: "2026-01-01T00:00:00Z" }],
    ["cancelada sin cancelled_at", { status: "cancelled" as const, cancelled_at: null }],
  ])("rechaza un estado incoherente: %s", async (_label, patch) => {
    const original = await insertSubscription(ana);

    const { error } = await ana.client.from("subscriptions").update(patch).eq("id", original.id);

    expectPgError(error, PG.checkViolation);
    expect(await readSubscription(ana.client, original.id)).toEqual(original);
  });
});

describe("eliminación (RF-03.5, D3)", () => {
  it("una suscripción sin pagos se elimina", async () => {
    const subscription = await insertSubscription(ana);

    const { data, error } = await ana.client
      .from("subscriptions")
      .delete()
      .eq("id", subscription.id)
      .eq("user_id", ana.id)
      .select("id, name")
      .maybeSingle();

    expect(error).toBeNull();
    expect(data?.id).toBe(subscription.id);
    expect(await readSubscription(ana.client, subscription.id)).toBeNull();
  });

  it("con pagos: la comprobación previa los cuenta y la BD rechaza el borrado (23503) sin perder nada", async () => {
    const created = await insertSubscription(ana);
    const payment = await insertPayment(ana, created.id);
    // El pago avanza la renovación (etapa 6): se compara con la fila tras registrarlo.
    const subscription = await readSubscription(ana.client, created.id);

    const check = await ana.client
      .from("subscriptions")
      .select("id, payments(count)")
      .eq("id", created.id)
      .eq("user_id", ana.id)
      .maybeSingle();
    expect(check.data?.payments).toEqual([{ count: 1 }]);

    const { error } = await ana.client.from("subscriptions").delete().eq("id", created.id).eq("user_id", ana.id);

    expectPgError(error, PG.foreignKeyViolation);
    expect(await readSubscription(ana.client, created.id)).toEqual(subscription);
    expect(await readPayment(ana.client, payment.id)).toEqual(payment);
  });

  // Etapa 6 (D18): sin eliminación de pagos, una suscripción con pagos solo se puede cancelar.
  it("sus pagos no se pueden eliminar (42501), así que solo se puede cancelar", async () => {
    const subscription = await insertSubscription(ana);
    const payment = await insertPayment(ana, subscription.id);
    const removal = await ana.client.from("payments").delete().eq("id", payment.id);
    expectPgError(removal.error, PG.insufficientPrivilege);

    const { error } = await ana.client.from("subscriptions").delete().eq("id", subscription.id);
    expectPgError(error, PG.foreignKeyViolation);
    expect(await readPayment(ana.client, payment.id)).toEqual(payment);

    const cancel = await ana.client
      .from("subscriptions")
      .update({ status: "cancelled", cancelled_at: new Date().toISOString() })
      .eq("id", subscription.id);
    expect(cancel.error).toBeNull();
    expect(await readSubscription(ana.client, subscription.id)).toMatchObject({ status: "cancelled" });
    expect(await readPayment(ana.client, payment.id)).toEqual(payment);
  });

  it("una id inexistente no elimina nada", async () => {
    const before = await countOwn(ana, "subscriptions");

    const { data, error } = await ana.client
      .from("subscriptions")
      .delete()
      .eq("id", "00000000-0000-4000-8000-000000000000")
      .eq("user_id", ana.id)
      .select("id")
      .maybeSingle();

    expect(error).toBeNull();
    expect(data).toBeNull();
    expect(await countOwn(ana, "subscriptions")).toBe(before);
  });
});

describe("seguridad entre usuarios (RN-12)", () => {
  it("Bruno no puede leer una suscripción de Ana por id", async () => {
    const subscription = await insertSubscription(ana);

    const { data, error } = await bruno.client
      .from("subscriptions")
      .select(LIST_SELECT)
      .eq("id", subscription.id)
      .maybeSingle();

    expect(error).toBeNull();
    expect(data).toBeNull();
  });

  it("Bruno no puede modificar ni cambiar el estado de una suscripción de Ana (0 filas)", async () => {
    const subscription = await insertSubscription(ana);

    const update = await bruno.client
      .from("subscriptions")
      .update({ name: "Hackeada", amount: 0.01 })
      .eq("id", subscription.id)
      .select("id")
      .maybeSingle();
    const status = await bruno.client
      .from("subscriptions")
      .update({ status: "cancelled", cancelled_at: new Date().toISOString() })
      .eq("id", subscription.id)
      .eq("user_id", bruno.id)
      .select("id")
      .maybeSingle();

    expect(update.error).toBeNull();
    expect(update.data).toBeNull();
    expect(status.data).toBeNull();
    expect(await readSubscription(ana.client, subscription.id)).toEqual(subscription);
  });

  it("Bruno no puede eliminar una suscripción de Ana (0 filas)", async () => {
    const subscription = await insertSubscription(ana);

    const { data, error } = await bruno.client
      .from("subscriptions")
      .delete()
      .eq("id", subscription.id)
      .select("id")
      .maybeSingle();

    expect(error).toBeNull();
    expect(data).toBeNull();
    expect(await readSubscription(ana.client, subscription.id)).toEqual(subscription);
  });

  it("Bruno no puede crear suscripciones con el user_id de Ana", async () => {
    const name = unique("Suplantada");

    const { error } = await bruno.client
      .from("subscriptions")
      .insert({ ...actionColumns("2026-01-31", { name }), user_id: ana.id });

    expectPgError(error, PG.insufficientPrivilege);
    expect((await ana.client.from("subscriptions").select("id").eq("name", name)).data).toEqual([]);
  });

  it("Ana no puede transferir una suscripción propia a Bruno", async () => {
    const subscription = await insertSubscription(ana);

    const { error } = await ana.client.from("subscriptions").update({ user_id: bruno.id }).eq("id", subscription.id);

    expectPgError(error, PG.insufficientPrivilege);
    expect(await readSubscription(ana.client, subscription.id)).toEqual(subscription);
    expect(await readSubscription(bruno.client, subscription.id)).toBeNull();
  });

  it("Bruno no puede asociar su suscripción a una categoría de Ana", async () => {
    const anaCategory = await insertCategory(ana);
    const brunoSubscription = await insertSubscription(bruno);

    const { error } = await bruno.client
      .from("subscriptions")
      .update({ category_id: anaCategory.id })
      .eq("id", brunoSubscription.id);

    expectPgError(error, PG.insufficientPrivilege);
    expect(await readSubscription(bruno.client, brunoSubscription.id)).toEqual(brunoSubscription);
  });
});

describe("cliente anónimo", () => {
  it("no puede leer, crear, modificar ni eliminar suscripciones (42501)", async () => {
    const anon = createAnonClient();
    const subscription = await insertSubscription(ana);
    const before = await countOwn(ana, "subscriptions");

    const read = await anon.from("subscriptions").select(LIST_SELECT);
    const insert = await anon.from("subscriptions").insert(actionColumns("2026-01-31"));
    const update = await anon.from("subscriptions").update({ name: "Anónima" }).eq("id", subscription.id);
    const remove = await anon.from("subscriptions").delete().eq("id", subscription.id);

    for (const { error } of [read, insert, update, remove]) expectPgError(error, PG.insufficientPrivilege);
    expect(await readSubscription(ana.client, subscription.id)).toEqual(subscription);
    expect(await countOwn(ana, "subscriptions")).toBe(before);
  });
});
