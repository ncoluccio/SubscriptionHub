/**
 * Gestión de categorías (etapa 4, RF-02, RN-11, RN-12, D16) contra el Supabase local
 * de pruebas, con clientes de usuarios reales (clave publicable, sin service_role) y un
 * cliente anónimo. Tras cada operación se relee el estado real de la BD con el cliente
 * propietario. Las operaciones son las mismas que hacen `queries.ts` y `actions.ts`
 * (mismas columnas, filtros y relación embebida).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { DEFAULT_CATEGORIES } from "@/features/categories/defaults";

import {
  categoryInput,
  countOwn,
  createAnonClient,
  createTestUser,
  deleteAllUserData,
  expectPgError,
  insertCategory,
  insertSubscription,
  PG,
  readCategory,
  readSubscription,
  type TestUser,
  type TypedClient,
  unique,
} from "./helpers/supabase";

let ana: TestUser;
let bruno: TestUser;

beforeAll(async () => {
  [ana, bruno] = await Promise.all([createTestUser("catmgmt-ana"), createTestUser("catmgmt-bruno")]);
});

afterAll(async () => {
  await deleteAllUserData(ana);
  await deleteAllUserData(bruno);
});

/** Misma consulta que `listCategories` (una sola petición con el conteo embebido). */
async function listWithCounts(client: TypedClient, userId: string) {
  const { data, error } = await client
    .from("categories")
    .select("id, name, color, subscriptions(count)")
    .eq("user_id", userId)
    .order("name");
  if (error) throw new Error(`No se pudo listar: ${error.message}`);
  return data.map((row) => ({ ...row, subscriptionCount: row.subscriptions[0]?.count ?? 0 }));
}

async function namesOf(user: TestUser): Promise<string[]> {
  const { data, error } = await user.client.from("categories").select("name").eq("user_id", user.id);
  if (error) throw new Error(error.message);
  return data.map((row) => row.name);
}

describe("categorías predeterminadas (D16)", () => {
  it("una cuenta nueva recibe las 10 categorías predeterminadas, propias y con su color", async () => {
    const user = await createTestUser("catmgmt-defaults");
    try {
      const { data, error } = await user.client.from("categories").select("name, color, user_id");
      expect(error).toBeNull();
      const sortByName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, "es");
      expect(data?.map(({ name, color }) => ({ name, color })).sort(sortByName)).toEqual(
        DEFAULT_CATEGORIES.map(({ name, color }) => ({ name, color })).sort(sortByName),
      );
      expect(data?.every((row) => row.user_id === user.id)).toBe(true);
    } finally {
      await deleteAllUserData(user);
    }
  });

  it("cada cuenta tiene sus propios registros (mismo nombre, distinto id y propietario)", async () => {
    const anaMusic = await ana.client.from("categories").select("id, user_id").eq("name", "Música").single();
    const brunoMusic = await bruno.client.from("categories").select("id, user_id").eq("name", "Música").single();

    expect(anaMusic.data?.user_id).toBe(ana.id);
    expect(brunoMusic.data?.user_id).toBe(bruno.id);
    expect(anaMusic.data?.id).not.toBe(brunoMusic.data?.id);
  });

  it("varios registros simultáneos reciben cada uno sus 10 categorías, sin duplicados", async () => {
    const users = await Promise.all([
      createTestUser("catmgmt-concurrent"),
      createTestUser("catmgmt-concurrent"),
      createTestUser("catmgmt-concurrent"),
    ]);
    try {
      for (const user of users) {
        const names = await namesOf(user);
        expect(names).toHaveLength(DEFAULT_CATEGORIES.length);
        expect(new Set(names.map((name) => name.toLowerCase())).size).toBe(DEFAULT_CATEGORIES.length);
      }
    } finally {
      await Promise.all(users.map((user) => deleteAllUserData(user)));
    }
  });

  it("las predeterminadas se pueden editar y eliminar como cualquier otra", async () => {
    const user = await createTestUser("catmgmt-editable");
    try {
      const { data: gaming } = await user.client.from("categories").select("id").eq("name", "Gaming").single();
      const update = await user.client
        .from("categories")
        .update({ name: "Videojuegos", color: "#22c55e" })
        .eq("id", gaming?.id ?? "")
        .select()
        .single();
      expect(update.error).toBeNull();
      expect(await readCategory(user.client, gaming?.id ?? "")).toMatchObject({
        name: "Videojuegos",
        color: "#22c55e",
      });

      const { data: others } = await user.client.from("categories").select("id").eq("name", "Otros").single();
      const removal = await user.client
        .from("categories")
        .delete()
        .eq("id", others?.id ?? "")
        .select();
      expect(removal.error).toBeNull();
      expect(removal.data).toHaveLength(1);
      expect(await readCategory(user.client, others?.id ?? "")).toBeNull();
    } finally {
      await deleteAllUserData(user);
    }
  });

  it("una predeterminada eliminada no se recrea al volver a iniciar sesión", async () => {
    const before = await namesOf(ana);
    expect(before).toContain("Otros");
    const removal = await ana.client.from("categories").delete().eq("user_id", ana.id).eq("name", "Otros").select();
    expect(removal.data).toHaveLength(1);

    // Nuevo inicio de sesión del mismo usuario (Auth actualiza la cuenta: last_sign_in_at).
    const relogin = createAnonClient();
    const signIn = await relogin.auth.signInWithPassword({ email: ana.email, password: ana.password });
    expect(signIn.error).toBeNull();

    const { data, error } = await relogin.from("categories").select("name").eq("user_id", ana.id);
    expect(error).toBeNull();
    expect(data?.map((row) => row.name)).not.toContain("Otros");
    await relogin.auth.signOut({ scope: "local" });
    const after = await namesOf(ana);
    expect(after).not.toContain("Otros");
    expect(after).toHaveLength(before.length - 1);
  });
});

describe("listado con número de suscripciones (sin N+1)", () => {
  it("devuelve en una sola consulta las categorías propias con su número de suscripciones", async () => {
    const used = await insertCategory(ana, { name: unique("Usada") });
    const empty = await insertCategory(ana, { name: unique("Vacía") });
    await insertSubscription(ana, { category_id: used.id });
    await insertSubscription(ana, { category_id: used.id });
    await insertSubscription(ana, { category_id: null });

    const list = await listWithCounts(ana.client, ana.id);

    expect(list.find((row) => row.id === used.id)?.subscriptionCount).toBe(2);
    expect(list.find((row) => row.id === empty.id)?.subscriptionCount).toBe(0);
    expect(list).toHaveLength(await countOwn(ana, "categories"));
  });

  it("no incluye categorías ni suscripciones de otro usuario", async () => {
    const brunoCategory = await insertCategory(bruno, { name: unique("Ajena") });
    await insertSubscription(bruno, { category_id: brunoCategory.id });

    const anaList = await listWithCounts(ana.client, ana.id);
    expect(anaList.some((row) => row.id === brunoCategory.id)).toBe(false);

    // Aunque Ana pida explícitamente el user_id de Bruno, RLS no devuelve nada.
    expect(await listWithCounts(ana.client, bruno.id)).toEqual([]);
  });
});

describe("creación", () => {
  it("crea una categoría con user_id de la sesión, nombre y color", async () => {
    const name = unique("Viajes");

    const { data, error } = await ana.client.from("categories").insert({ name, color: "#14b8a6" }).select().single();

    expect(error).toBeNull();
    expect(await readCategory(ana.client, data?.id ?? "")).toMatchObject({ name, color: "#14b8a6", user_id: ana.id });
  });

  it("acepta un color personalizado fuera de la paleta", async () => {
    const category = await insertCategory(ana, { color: "#123abc" });
    expect(await readCategory(ana.client, category.id)).toMatchObject({ color: "#123abc" });
  });

  it("rechaza un duplicado de una predeterminada con otras mayúsculas", async () => {
    const before = await countOwn(ana, "categories");

    const { error } = await ana.client.from("categories").insert(categoryInput({ name: "ENTRETENIMIENTO" }));

    expectPgError(error, PG.uniqueViolation);
    expect(await countOwn(ana, "categories")).toBe(before);
  });

  it("con peticiones simultáneas del mismo nombre solo se guarda una (la BD es la última barrera)", async () => {
    const name = unique("Concurrente");
    const variants = [name, name.toUpperCase(), name.toLowerCase(), name, name.toUpperCase()];

    const results = await Promise.all(
      variants.map((variant) => ana.client.from("categories").insert(categoryInput({ name: variant }))),
    );

    expect(results.filter((result) => result.error === null)).toHaveLength(1);
    for (const result of results.filter((item) => item.error !== null)) expectPgError(result.error, PG.uniqueViolation);
    const { data } = await ana.client.from("categories").select("id").ilike("name", name);
    expect(data).toHaveLength(1);
  });

  it("permite a otro usuario el mismo nombre", async () => {
    const name = unique("Compartido");
    await insertCategory(ana, { name });

    const { error } = await bruno.client.from("categories").insert(categoryInput({ name }));

    expect(error).toBeNull();
  });
});

describe("edición", () => {
  it("cambia el nombre y conserva id, user_id y created_at; updated_at avanza", async () => {
    const category = await insertCategory(ana);
    const name = unique("Renombrada");

    const { data, error } = await ana.client
      .from("categories")
      .update({ name })
      .eq("id", category.id)
      .eq("user_id", ana.id)
      .select("id, name, color")
      .maybeSingle();

    expect(error).toBeNull();
    expect(data).toEqual({ id: category.id, name, color: category.color });
    const stored = await readCategory(ana.client, category.id);
    expect(stored).toMatchObject({ id: category.id, user_id: ana.id, name, created_at: category.created_at });
    expect(Date.parse(stored?.updated_at ?? "")).toBeGreaterThan(Date.parse(category.updated_at));
  });

  it("cambia el color", async () => {
    const category = await insertCategory(ana, { color: "#ef4444" });

    const { error } = await ana.client.from("categories").update({ color: "#8b5cf6" }).eq("id", category.id);

    expect(error).toBeNull();
    expect(await readCategory(ana.client, category.id)).toMatchObject({ color: "#8b5cf6", name: category.name });
  });

  it("permite conservar el nombre propio y cambiar solo sus mayúsculas", async () => {
    const category = await insertCategory(ana, { name: unique("mayúsculas") });

    const same = await ana.client.from("categories").update({ name: category.name }).eq("id", category.id).select();
    const upper = await ana.client
      .from("categories")
      .update({ name: category.name.toUpperCase() })
      .eq("id", category.id)
      .select();

    expect(same.error).toBeNull();
    expect(upper.error).toBeNull();
    expect(await readCategory(ana.client, category.id)).toMatchObject({ name: category.name.toUpperCase() });
  });

  it("rechaza el nombre de otra categoría del usuario y no cambia nada", async () => {
    const first = await insertCategory(ana, { name: unique("Primera") });
    const second = await insertCategory(ana, { name: unique("Segunda") });

    const { error } = await ana.client
      .from("categories")
      .update({ name: first.name.toLowerCase() })
      .eq("id", second.id);

    expectPgError(error, PG.uniqueViolation);
    expect(await readCategory(ana.client, second.id)).toEqual(second);
  });

  it("rechaza un color inválido y no cambia nada", async () => {
    const category = await insertCategory(ana);

    const { error } = await ana.client.from("categories").update({ color: "#FFF" }).eq("id", category.id);

    expectPgError(error, PG.checkViolation);
    expect(await readCategory(ana.client, category.id)).toEqual(category);
  });

  it("conserva las suscripciones vinculadas al editar", async () => {
    const category = await insertCategory(ana);
    const subscription = await insertSubscription(ana, { category_id: category.id });

    const { error } = await ana.client
      .from("categories")
      .update({ name: unique("Editada"), color: "#eab308" })
      .eq("id", category.id);

    expect(error).toBeNull();
    expect(await readSubscription(ana.client, subscription.id)).toMatchObject({ category_id: category.id });
    const list = await listWithCounts(ana.client, ana.id);
    expect(list.find((row) => row.id === category.id)?.subscriptionCount).toBe(1);
  });

  it("no puede transferir la propiedad a otro usuario", async () => {
    const category = await insertCategory(ana);

    const { error } = await ana.client.from("categories").update({ user_id: bruno.id }).eq("id", category.id);

    expectPgError(error, PG.insufficientPrivilege);
    expect(await readCategory(ana.client, category.id)).toEqual(category);
    expect(await readCategory(bruno.client, category.id)).toBeNull();
  });
});

// Regresión H3 etapa 4: privilegios de columna (migración 20261202130000). Con la API REST
// (PATCH de PostgREST, lo que hace `update()`), el propio usuario solo puede cambiar
// `name` y `color` de sus categorías.
describe("columnas protegidas en la base de datos (H3)", () => {
  const FIXED_DATE = "2000-01-01T00:00:00+00:00";

  it.each([
    ["id", () => ({ id: "11111111-1111-4111-8111-111111111111" })],
    ["user_id (incluso con su propio id)", () => ({ user_id: ana.id })],
    ["created_at", () => ({ created_at: FIXED_DATE })],
    ["updated_at", () => ({ updated_at: FIXED_DATE })],
  ])("el propio usuario no puede cambiar %s y la fila no cambia", async (_column, changes) => {
    const category = await insertCategory(ana);

    const { data, error } = await ana.client.from("categories").update(changes()).eq("id", category.id).select();

    expectPgError(error, PG.insufficientPrivilege);
    expect(data).toBeNull();
    expect(await readCategory(ana.client, category.id)).toEqual(category);
  });

  it("una petición que mezcla name con una columna protegida se rechaza entera", async () => {
    const category = await insertCategory(ana);

    const { error } = await ana.client
      .from("categories")
      .update({ name: unique("Mezclada"), color: "#22c55e", id: "22222222-2222-4222-8222-222222222222" })
      .eq("id", category.id);

    expectPgError(error, PG.insufficientPrivilege);
    expect(await readCategory(ana.client, category.id)).toEqual(category);
  });

  it("name y color siguen siendo actualizables y updated_at lo fija el trigger", async () => {
    const category = await insertCategory(ana);
    const name = unique("Permitida");

    const { error } = await ana.client.from("categories").update({ name, color: "#14b8a6" }).eq("id", category.id);

    expect(error).toBeNull();
    const stored = await readCategory(ana.client, category.id);
    expect(stored).toMatchObject({
      id: category.id,
      user_id: ana.id,
      name,
      color: "#14b8a6",
      created_at: category.created_at,
    });
    expect(Date.parse(stored?.updated_at ?? "")).toBeGreaterThan(Date.parse(category.updated_at));
  });
});

// Regresión H4 (issue #12): `authenticated` solo puede indicar `user_id`, `name` y `color`
// al crear una categoría (privilegios de columna INSERT, migración
// 20261203120000_categories_insert_columns.sql); `id`, `created_at` y `updated_at` toman
// siempre su valor por defecto, también con la API REST directa.
describe("columnas protegidas al crear (H4)", () => {
  const FIXED_DATE = "2000-01-01T00:00:00+00:00";

  it.each([
    ["id", () => ({ id: "33333333-3333-4333-8333-333333333333" })],
    ["created_at", () => ({ created_at: FIXED_DATE })],
    ["updated_at", () => ({ updated_at: FIXED_DATE })],
    ["created_at y updated_at", () => ({ created_at: FIXED_DATE, updated_at: FIXED_DATE })],
  ])("crear una categoría indicando %s se rechaza (42501) y no crea ninguna fila", async (_column, extra) => {
    const name = unique("Fechada");
    const before = await countOwn(ana, "categories");

    const { data, error } = await ana.client
      .from("categories")
      .insert({ ...categoryInput({ name }), ...extra() })
      .select();

    expectPgError(error, PG.insufficientPrivilege);
    expect(data).toBeNull();
    expect(await countOwn(ana, "categories")).toBe(before);
    const { data: stored, error: readError } = await ana.client.from("categories").select("id").eq("name", name);
    expect(readError).toBeNull();
    expect(stored).toEqual([]);
  });

  it("crear con name y color (y su propio user_id) funciona con id y fechas por defecto", async () => {
    const name = unique("Por defecto");
    const startedAt = Date.now();

    const { data, error } = await ana.client
      .from("categories")
      .insert({ name, color: "#f97316", user_id: ana.id })
      .select()
      .single();

    expect(error).toBeNull();
    const stored = await readCategory(ana.client, data?.id ?? "");
    expect(stored).toMatchObject({ name, color: "#f97316", user_id: ana.id });
    expect(stored?.id).toMatch(/^[0-9a-f-]{36}$/);
    // Margen por la diferencia de reloj entre el contenedor de Postgres y el proceso de test.
    expect(Date.parse(stored?.created_at ?? "")).toBeGreaterThan(startedAt - 60_000);
    expect(stored?.updated_at).toBe(stored?.created_at);
  });
});

describe("eliminación", () => {
  it("elimina una categoría sin suscripciones (devuelve la fila borrada)", async () => {
    const category = await insertCategory(ana);

    const { data, error } = await ana.client
      .from("categories")
      .delete()
      .eq("id", category.id)
      .eq("user_id", ana.id)
      .select("id, name, color")
      .maybeSingle();

    expect(error).toBeNull();
    expect(data).toEqual({ id: category.id, name: category.name, color: category.color });
    expect(await readCategory(ana.client, category.id)).toBeNull();
  });

  it("rechaza eliminar una categoría con suscripciones (23503) y conserva ambas", async () => {
    const category = await insertCategory(ana);
    const subscription = await insertSubscription(ana, { category_id: category.id });

    const { data, error } = await ana.client
      .from("categories")
      .delete()
      .eq("id", category.id)
      .select("id")
      .maybeSingle();

    expectPgError(error, PG.foreignKeyViolation);
    expect(data).toBeNull();
    expect(await readCategory(ana.client, category.id)).toEqual(category);
    expect(await readSubscription(ana.client, subscription.id)).toMatchObject({ category_id: category.id });
  });

  it("si se vincula una suscripción después de comprobarlo, la BD sigue rechazando el borrado", async () => {
    const category = await insertCategory(ana);
    const listed = (await listWithCounts(ana.client, ana.id)).find((row) => row.id === category.id);
    expect(listed?.subscriptionCount).toBe(0);
    await insertSubscription(ana, { category_id: category.id });

    const { error } = await ana.client.from("categories").delete().eq("id", category.id);

    expectPgError(error, PG.foreignKeyViolation);
    expect(await readCategory(ana.client, category.id)).toEqual(category);
  });

  it("un id inexistente no borra nada", async () => {
    const before = await countOwn(ana, "categories");

    const { data, error } = await ana.client
      .from("categories")
      .delete()
      .eq("id", "00000000-0000-4000-8000-000000000000")
      .select("id")
      .maybeSingle();

    expect(error).toBeNull();
    expect(data).toBeNull();
    expect(await countOwn(ana, "categories")).toBe(before);
  });
});

describe("seguridad entre usuarios y sin sesión", () => {
  let anaCategory: Awaited<ReturnType<typeof insertCategory>>;

  beforeAll(async () => {
    anaCategory = await insertCategory(ana, { name: unique("Privada") });
    await insertSubscription(ana, { category_id: anaCategory.id });
  });

  it("Bruno no puede consultar una categoría de Ana por id ni con el conteo embebido", async () => {
    expect(await readCategory(bruno.client, anaCategory.id)).toBeNull();
    const { data, error } = await bruno.client
      .from("categories")
      .select("id, subscriptions(count)")
      .eq("id", anaCategory.id);
    expect(error).toBeNull();
    expect(data).toEqual([]);
  });

  it("Bruno no puede modificar una categoría de Ana manipulando el id", async () => {
    const { data, error } = await bruno.client
      .from("categories")
      .update({ name: unique("Robada"), color: "#000000" })
      .eq("id", anaCategory.id)
      .select("id")
      .maybeSingle();

    expect(error).toBeNull();
    expect(data).toBeNull();
    expect(await readCategory(ana.client, anaCategory.id)).toEqual(anaCategory);
  });

  it("Bruno no puede eliminar una categoría de Ana", async () => {
    const { data, error } = await bruno.client
      .from("categories")
      .delete()
      .eq("id", anaCategory.id)
      .select("id")
      .maybeSingle();

    expect(error).toBeNull();
    expect(data).toBeNull();
    expect(await readCategory(ana.client, anaCategory.id)).toEqual(anaCategory);
  });

  it("Bruno no puede crear categorías con el user_id de Ana", async () => {
    const before = await countOwn(ana, "categories");
    const name = unique("Intrusa");

    const { error } = await bruno.client.from("categories").insert({ name, color: "#ef4444", user_id: ana.id });

    expectPgError(error, PG.insufficientPrivilege);
    expect(await countOwn(ana, "categories")).toBe(before);
    const { data } = await ana.client.from("categories").select("id").eq("name", name);
    expect(data).toEqual([]);
  });

  it("Bruno no puede quedarse una categoría de Ana cambiando su user_id", async () => {
    const { error } = await bruno.client.from("categories").update({ user_id: bruno.id }).eq("id", anaCategory.id);

    // H3: user_id no es una columna actualizable (privilegio de columna), antes incluso de RLS.
    expectPgError(error, PG.insufficientPrivilege);
    expect(await readCategory(ana.client, anaCategory.id)).toEqual(anaCategory);
    expect(await readCategory(bruno.client, anaCategory.id)).toBeNull();
  });

  it("sin sesión no se puede consultar, crear, modificar ni eliminar categorías", async () => {
    const anon = createAnonClient();
    const before = await countOwn(ana, "categories");

    const select = await anon.from("categories").select("id, subscriptions(count)");
    const insert = await anon.from("categories").insert({ name: unique("Anónima"), color: "#ef4444" });
    const update = await anon
      .from("categories")
      .update({ name: unique("Anónima") })
      .eq("id", anaCategory.id);
    const remove = await anon.from("categories").delete().eq("id", anaCategory.id);

    for (const result of [select, insert, update, remove]) expectPgError(result.error, PG.insufficientPrivilege);
    expect(await readCategory(ana.client, anaCategory.id)).toEqual(anaCategory);
    expect(await countOwn(ana, "categories")).toBe(before);
  });
});
