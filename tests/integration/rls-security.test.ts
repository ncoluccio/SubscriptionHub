/**
 * Seguridad (RLS, RN-12, D9): dos usuarios autenticados independientes y un cliente
 * anónimo, todos con la clave publicable y sus permisos reales. Tras cada operación se
 * relee el estado con el cliente propietario: no basta con el código de error ni con
 * un `data` vacío.
 *
 * Etapa 6 (D17, D18): `authenticated` solo tiene SELECT en `payments`; los pagos se
 * registran con la función `register_subscription_payment` y no se pueden modificar ni
 * eliminar, así que cualquier escritura directa en `payments` (propia o ajena) falla con
 * 42501. Como los pagos no se pueden borrar, cada test crea datos nuevos y las
 * comprobaciones de "solo filas propias" no asumen que no haya otras filas propias.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { Tables } from "@/types/database";

import {
  categoryInput,
  countOwn,
  createAnonClient,
  createTestUser,
  callRegisterPayment,
  deleteAllUserData,
  deleteDeletableUserData,
  expectPgError,
  expectRpcError,
  insertCategory,
  insertPayment,
  insertSubscription,
  paymentInput,
  PG,
  readById,
  readSubscription,
  subscriptionInput,
  type TableName,
  type TestUser,
  type TypedClient,
  unique,
} from "./helpers/supabase";

let ana: TestUser;
let bruno: TestUser;
let anon: TypedClient;

/** Datos de Ana, recreados antes de cada test para que sean independientes del orden. */
let anaCategory: Tables<"categories">;
let anaSubscription: Tables<"subscriptions">;
let anaPayment: Tables<"payments">;
let brunoCategory: Tables<"categories">;
let brunoSubscription: Tables<"subscriptions">;

const TABLES: TableName[] = ["categories", "subscriptions", "payments"];

function anaRowId(table: TableName): string {
  if (table === "categories") return anaCategory.id;
  if (table === "subscriptions") return anaSubscription.id;
  return anaPayment.id;
}

function anaRow(table: TableName): Record<string, unknown> {
  if (table === "categories") return anaCategory;
  if (table === "subscriptions") return anaSubscription;
  return anaPayment;
}

/** Ana relee su fila y comprueba que sigue intacta. */
async function expectAnaRowUnchanged(table: TableName): Promise<void> {
  expect(await readById(ana.client, table, anaRowId(table))).toEqual(anaRow(table));
}

beforeAll(async () => {
  ana = await createTestUser("rls-ana");
  bruno = await createTestUser("rls-bruno");
  anon = createAnonClient();
});

beforeEach(async () => {
  await deleteDeletableUserData(ana);
  await deleteDeletableUserData(bruno);
  anaCategory = await insertCategory(ana, { name: unique("Entretenimiento") });
  const created = await insertSubscription(ana, { category_id: anaCategory.id, amount: 13.99 });
  anaPayment = await insertPayment(ana, created.id, { amount: 12.99 });
  // El pago avanza la renovación: el estado de referencia es la fila tras registrarlo.
  const current = await readSubscription(ana.client, created.id);
  if (!current) throw new Error("No se pudo releer la suscripción de Ana");
  anaSubscription = current;
  brunoCategory = await insertCategory(bruno, { name: unique("Música") });
  brunoSubscription = await insertSubscription(bruno, { category_id: brunoCategory.id });
});

afterAll(async () => {
  await deleteAllUserData(ana);
  await deleteAllUserData(bruno);
});

describe("acceso a registros propios", () => {
  it.each(TABLES)("cada usuario ve solo sus propias filas de %s", async (table) => {
    const anaRows = await ana.client.from(table).select("id, user_id");
    const brunoRows = await bruno.client.from(table).select("id, user_id");

    expect(anaRows.error).toBeNull();
    expect(brunoRows.error).toBeNull();
    expect(anaRows.data?.length).toBeGreaterThan(0);
    expect(anaRows.data?.every((row) => row.user_id === ana.id)).toBe(true);
    expect(anaRows.data?.some((row) => row.id === anaRowId(table))).toBe(true);
    expect(brunoRows.data?.every((row) => row.user_id === bruno.id)).toBe(true);
    expect(brunoRows.data?.some((row) => row.id === anaRowId(table))).toBe(false);
  });

  it("el propietario puede leer, modificar y eliminar sus registros", async () => {
    const update = await ana.client.from("categories").update({ color: "#22c55e" }).eq("id", anaCategory.id).select();
    expect(update.error).toBeNull();
    expect(update.data).toHaveLength(1);
    expect(await readById(ana.client, "categories", anaCategory.id)).toMatchObject({ color: "#22c55e" });

    const spare = await insertCategory(ana);
    const remove = await ana.client.from("categories").delete().eq("id", spare.id).select();
    expect(remove.error).toBeNull();
    expect(remove.data).toHaveLength(1);
    expect(await readById(ana.client, "categories", spare.id)).toBeNull();
  });

  it("los pagos propios se leen pero no se pueden modificar ni eliminar (D18, 42501)", async () => {
    const update = await ana.client.from("payments").update({ amount: 1 }).eq("id", anaPayment.id).select();
    expectPgError(update.error, PG.insufficientPrivilege);
    const remove = await ana.client.from("payments").delete().eq("id", anaPayment.id).select();
    expectPgError(remove.error, PG.insufficientPrivilege);
    await expectAnaRowUnchanged("payments");
  });
});

describe("otro usuario autenticado (Bruno) sobre datos de Ana", () => {
  it.each(TABLES)("no puede consultar filas ajenas de %s ni por id", async (table) => {
    const { data, error } = await bruno.client.from(table).select("*").eq("id", anaRowId(table));

    expect(error).toBeNull();
    expect(data).toEqual([]);
    await expectAnaRowUnchanged(table);
  });

  it("no puede consultar filas ajenas filtrando por user_id", async () => {
    for (const table of TABLES) {
      const { data, error } = await bruno.client.from(table).select("id").eq("user_id", ana.id);
      expect(error).toBeNull();
      expect(data).toEqual([]);
    }
  });

  it("no puede modificar categorías ajenas", async () => {
    const { data, error } = await bruno.client
      .from("categories")
      .update({ name: "Hackeada", color: "#000000" })
      .eq("id", anaCategory.id)
      .select();

    expect(error).toBeNull();
    expect(data).toEqual([]);
    await expectAnaRowUnchanged("categories");
  });

  it("no puede modificar suscripciones ajenas", async () => {
    const { data, error } = await bruno.client
      .from("subscriptions")
      .update({ amount: 0.01, status: "paused" })
      .eq("id", anaSubscription.id)
      .select();

    expect(error).toBeNull();
    expect(data).toEqual([]);
    await expectAnaRowUnchanged("subscriptions");
  });

  it("no puede modificar pagos ajenos (sin UPDATE en payments: 42501)", async () => {
    const { data, error } = await bruno.client
      .from("payments")
      .update({ amount: 0.01 })
      .eq("id", anaPayment.id)
      .select();

    expectPgError(error, PG.insufficientPrivilege);
    expect(data).toBeNull();
    await expectAnaRowUnchanged("payments");
  });

  it("no puede eliminar pagos ajenos (sin DELETE en payments: 42501)", async () => {
    const { error } = await bruno.client.from("payments").delete().eq("id", anaPayment.id).select();

    expectPgError(error, PG.insufficientPrivilege);
    await expectAnaRowUnchanged("payments");
  });

  it.each(["subscriptions", "categories"] as const)("no puede eliminar filas ajenas de %s", async (table) => {
    const { data, error } = await bruno.client.from(table).delete().eq("id", anaRowId(table)).select();

    expect(error).toBeNull();
    expect(data).toEqual([]);
    await expectAnaRowUnchanged(table);
  });

  it("no puede eliminar en bloque los datos de otro usuario", async () => {
    const payments = await bruno.client.from("payments").delete().eq("user_id", ana.id);
    expectPgError(payments.error, PG.insufficientPrivilege);
    for (const table of ["subscriptions", "categories"] as const) {
      const { error } = await bruno.client.from(table).delete().eq("user_id", ana.id);
      expect(error).toBeNull();
    }

    for (const table of TABLES) await expectAnaRowUnchanged(table);
  });

  it("no puede crear categorías con el user_id de Ana", async () => {
    const before = await countOwn(ana, "categories");
    const name = unique("Intrusa");

    const { error } = await bruno.client.from("categories").insert(categoryInput({ name, user_id: ana.id }));

    expectPgError(error, PG.insufficientPrivilege);
    expect(await countOwn(ana, "categories")).toBe(before);
    expect((await ana.client.from("categories").select("id").eq("name", name)).data).toEqual([]);
  });

  it("no puede crear suscripciones con el user_id de Ana", async () => {
    const before = await countOwn(ana, "subscriptions");

    const { error } = await bruno.client.from("subscriptions").insert(subscriptionInput({ user_id: ana.id }));

    expectPgError(error, PG.insufficientPrivilege);
    expect(await countOwn(ana, "subscriptions")).toBe(before);
  });

  it("no puede crear pagos con el user_id de Ana en una suscripción de Ana", async () => {
    const before = await countOwn(ana, "payments");

    const { error } = await bruno.client
      .from("payments")
      .insert(paymentInput(anaSubscription.id, { user_id: ana.id, billing_period: "2026-02-28" }));

    expectPgError(error, PG.insufficientPrivilege);
    expect(await countOwn(ana, "payments")).toBe(before);
  });

  it("no puede asociar una suscripción nueva a una categoría de Ana", async () => {
    const name = unique("Con categoría ajena");

    const { error } = await bruno.client
      .from("subscriptions")
      .insert(subscriptionInput({ name, category_id: anaCategory.id }));

    expectPgError(error, PG.insufficientPrivilege);
    expect((await bruno.client.from("subscriptions").select("id").eq("name", name)).data).toEqual([]);
    await expectAnaRowUnchanged("categories");
  });

  it("no puede mover su propia suscripción a una categoría de Ana", async () => {
    const { error } = await bruno.client
      .from("subscriptions")
      .update({ category_id: anaCategory.id })
      .eq("id", brunoSubscription.id);

    expectPgError(error, PG.insufficientPrivilege);
    expect(await readById(bruno.client, "subscriptions", brunoSubscription.id)).toMatchObject({
      category_id: brunoCategory.id,
    });
  });

  it("no puede acceder a los pagos de una suscripción de Ana", async () => {
    const { data, error } = await bruno.client.from("payments").select("*").eq("subscription_id", anaSubscription.id);

    expect(error).toBeNull();
    expect(data).toEqual([]);
    await expectAnaRowUnchanged("payments");
  });

  it("no puede registrar un pago (con su propio user_id) en una suscripción de Ana", async () => {
    const before = await countOwn(ana, "payments");
    const brunoBefore = await countOwn(bruno, "payments");

    const { error } = await bruno.client
      .from("payments")
      .insert(paymentInput(anaSubscription.id, { billing_period: anaSubscription.next_billing_date }));

    expectPgError(error, PG.insufficientPrivilege);
    expect(await countOwn(ana, "payments")).toBe(before);
    expect(await countOwn(bruno, "payments")).toBe(brunoBefore);
  });

  it("no puede registrar con la función un pago de una suscripción de Ana ni avanzar su renovación", async () => {
    const before = await countOwn(ana, "payments");

    const { data, error } = await callRegisterPayment(bruno.client, {
      subscriptionId: anaSubscription.id,
      billingPeriod: anaSubscription.next_billing_date,
      amount: 1,
      paymentDate: "2026-03-01",
    });

    expectRpcError(error, "subscription_not_found");
    expect(data).toBeNull();
    expect(await countOwn(ana, "payments")).toBe(before);
    await expectAnaRowUnchanged("subscriptions");
  });

  it("no puede mover su propio pago a una suscripción de Ana", async () => {
    const brunoPayment = await insertPayment(bruno, brunoSubscription.id);

    const { error } = await bruno.client
      .from("payments")
      .update({ subscription_id: anaSubscription.id, billing_period: "2026-03-31" })
      .eq("id", brunoPayment.id);

    expectPgError(error, PG.insufficientPrivilege);
    expect(await readById(bruno.client, "payments", brunoPayment.id)).toMatchObject({
      subscription_id: brunoSubscription.id,
    });
    await expectAnaRowUnchanged("payments");
  });
});

describe("transferencia de propiedad", () => {
  it.each(TABLES)("Ana no puede transferir a Bruno una fila propia de %s", async (table) => {
    const { error } = await ana.client.from(table).update({ user_id: bruno.id }).eq("id", anaRowId(table));

    expect(error).not.toBeNull();
    await expectAnaRowUnchanged(table);
    expect(await readById(bruno.client, table, anaRowId(table))).toBeNull();
  });

  it("la transferencia de una categoría la bloquea RLS (WITH CHECK)", async () => {
    const { error } = await ana.client.from("categories").update({ user_id: bruno.id }).eq("id", anaCategory.id);

    expectPgError(error, PG.insufficientPrivilege);
    await expectAnaRowUnchanged("categories");
  });
});

describe("cliente anónimo (sin sesión)", () => {
  it.each(TABLES)("no puede leer %s", async (table) => {
    const { data, error } = await anon.from(table).select("*");

    expectPgError(error, PG.insufficientPrivilege);
    expect(data).toBeNull();
    await expectAnaRowUnchanged(table);
  });

  it("no puede crear categorías, suscripciones ni pagos", async () => {
    const before = await Promise.all(TABLES.map((table) => countOwn(ana, table)));

    const results = await Promise.all([
      anon.from("categories").insert(categoryInput({ user_id: ana.id })),
      anon.from("subscriptions").insert(subscriptionInput({ user_id: ana.id })),
      anon.from("payments").insert(paymentInput(anaSubscription.id, { user_id: ana.id, billing_period: "2026-02-28" })),
    ]);

    for (const { error } of results) expectPgError(error, PG.insufficientPrivilege);
    expect(await Promise.all(TABLES.map((table) => countOwn(ana, table)))).toEqual(before);
  });

  it.each(TABLES)("no puede modificar %s", async (table) => {
    const { error } = await anon.from(table).update({ user_id: bruno.id }).eq("id", anaRowId(table));

    expectPgError(error, PG.insufficientPrivilege);
    await expectAnaRowUnchanged(table);
  });

  it.each(["payments", "subscriptions", "categories"] as const)("no puede eliminar %s", async (table) => {
    const { error } = await anon.from(table).delete().eq("id", anaRowId(table));

    expectPgError(error, PG.insufficientPrivilege);
    await expectAnaRowUnchanged(table);
  });
});
