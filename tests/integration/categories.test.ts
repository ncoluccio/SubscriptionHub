/**
 * Integridad de datos: categorías (D2, D8, RF-02.5).
 * Contra el Supabase local de pruebas, con clientes de usuarios reales.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  categoryInput,
  countOwn,
  createTestUser,
  deleteAllUserData,
  expectPgError,
  insertCategory,
  insertSubscription,
  PG,
  readById,
  readCategory,
  type TestUser,
  unique,
} from "./helpers/supabase";

let ana: TestUser;
let bruno: TestUser;

beforeAll(async () => {
  ana = await createTestUser("categories-ana");
  bruno = await createTestUser("categories-bruno");
});

afterAll(async () => {
  await deleteAllUserData(ana);
  await deleteAllUserData(bruno);
});

describe("categories: creación", () => {
  it("crea una categoría válida asignando user_id desde la sesión", async () => {
    const input = categoryInput({ name: unique("Entretenimiento"), color: "#ef4444" });

    const { data, error } = await ana.client.from("categories").insert(input).select().single();

    expect(error).toBeNull();
    const stored = await readById(ana.client, "categories", data?.id ?? "");
    expect(stored).toMatchObject({ name: input.name, color: "#ef4444", user_id: ana.id });
  });

  it("rechaza un nombre duplicado del mismo usuario sin distinguir mayúsculas", async () => {
    const name = unique("Música");
    await insertCategory(ana, { name });
    const before = await countOwn(ana, "categories");

    const { error } = await ana.client.from("categories").insert(categoryInput({ name: name.toUpperCase() }));

    expectPgError(error, PG.uniqueViolation);
    expect(await countOwn(ana, "categories")).toBe(before);
  });

  it("permite el mismo nombre a usuarios diferentes", async () => {
    const name = unique("Productividad");
    const anaCategory = await insertCategory(ana, { name });

    const { data, error } = await bruno.client.from("categories").insert(categoryInput({ name })).select().single();

    expect(error).toBeNull();
    expect(await readById(bruno.client, "categories", data?.id ?? "")).toMatchObject({ name, user_id: bruno.id });
    expect(await readById(ana.client, "categories", anaCategory.id)).toMatchObject({ name, user_id: ana.id });
  });

  it.each(["#EF4444", "#ef444", "#ef44444", "ef4444", "red", "#gggggg", ""])(
    "rechaza el color inválido %j",
    async (color) => {
      const name = unique("Color");

      const { error } = await ana.client.from("categories").insert(categoryInput({ name, color }));

      expectPgError(error, PG.checkViolation);
      const { data } = await ana.client.from("categories").select("id").eq("name", name);
      expect(data).toEqual([]);
    },
  );

  it.each([
    ["vacío", ""],
    ["solo espacios", "   "],
    ["de 51 caracteres", "x".repeat(51)],
  ])("rechaza un nombre %s", async (_label, name) => {
    const before = await countOwn(ana, "categories");

    const { error } = await ana.client.from("categories").insert(categoryInput({ name }));

    expectPgError(error, PG.checkViolation);
    expect(await countOwn(ana, "categories")).toBe(before);
  });

  it("acepta un nombre de 50 caracteres", async () => {
    const name = `${unique("N")}${"x".repeat(50)}`.slice(0, 50);

    const { error } = await ana.client.from("categories").insert(categoryInput({ name }));

    expect(error).toBeNull();
  });
});

describe("categories: eliminación (D2)", () => {
  it("rechaza eliminar una categoría utilizada por una suscripción", async () => {
    const category = await insertCategory(ana);
    const subscription = await insertSubscription(ana, { category_id: category.id });

    const { error } = await ana.client.from("categories").delete().eq("id", category.id);

    expectPgError(error, PG.foreignKeyViolation);
    expect(await readById(ana.client, "categories", category.id)).not.toBeNull();
    expect(await readById(ana.client, "subscriptions", subscription.id)).toMatchObject({ category_id: category.id });
  });

  it("permite eliminarla cuando deja de usarse (suscripción pasada a Sin categoría)", async () => {
    const category = await insertCategory(ana);
    const subscription = await insertSubscription(ana, { category_id: category.id });
    const update = await ana.client.from("subscriptions").update({ category_id: null }).eq("id", subscription.id);
    expect(update.error).toBeNull();

    const { error } = await ana.client.from("categories").delete().eq("id", category.id);

    expect(error).toBeNull();
    expect(await readById(ana.client, "categories", category.id)).toBeNull();
    expect(await readById(ana.client, "subscriptions", subscription.id)).toMatchObject({ category_id: null });
  });

  it("elimina una categoría sin suscripciones", async () => {
    const category = await insertCategory(ana);

    const { error } = await ana.client.from("categories").delete().eq("id", category.id);

    expect(error).toBeNull();
    expect(await readById(ana.client, "categories", category.id)).toBeNull();
  });
});

describe("categories: updated_at", () => {
  it("actualiza updated_at en cada modificación y conserva created_at", async () => {
    const category = await insertCategory(ana);
    expect(category.updated_at).toBe(category.created_at);

    const { error } = await ana.client.from("categories").update({ color: "#22c55e" }).eq("id", category.id);

    expect(error).toBeNull();
    const stored = await readCategory(ana.client, category.id);
    expect(stored).toMatchObject({ color: "#22c55e", created_at: category.created_at });
    expect(Date.parse(stored?.updated_at ?? "")).toBeGreaterThan(Date.parse(category.updated_at));
  });

  // Desde H3 (etapa 4) updated_at no es una columna actualizable por el cliente (privilegio
  // de columna): la petición se rechaza entera en lugar de ignorar el valor. Solo la fija
  // el trigger (test anterior y categories-management.test.ts).
  it("rechaza un updated_at enviado por el cliente y no cambia nada", async () => {
    const category = await insertCategory(ana);

    const { error } = await ana.client
      .from("categories")
      .update({ name: unique("Renombrada"), updated_at: "2000-01-01T00:00:00Z" })
      .eq("id", category.id);

    expectPgError(error, PG.insufficientPrivilege);
    expect(await readCategory(ana.client, category.id)).toEqual(category);
  });
});
