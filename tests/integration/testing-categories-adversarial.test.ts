/**
 * Pruebas adversariales de Testing para la etapa 4 (categorías, D16), contra el Supabase
 * local de pruebas con clientes de usuarios reales (clave publicable, sin service_role).
 *
 * - La función SECURITY DEFINER del trigger y la de inserción (esquema `private`) no son
 *   invocables por la API REST (/rest/v1/rpc/...) ni con sesión ni sin ella.
 * - El esquema `auth` no está expuesto: no se puede insertar en `auth.users` para abusar
 *   del trigger y crear categorías en cuentas ajenas.
 * - Registrar otra cuenta o actualizar la propia no crea ni recrea categorías.
 * - Concurrencia real: borrar una categoría mientras se le asocia una suscripción nunca
 *   deja ambas operaciones aplicadas (la BD rechaza una con 23503).
 * Tras cada intento se relee el estado real con el cliente propietario.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  countOwn,
  createAnonClient,
  createTestUser,
  deleteAllUserData,
  expectPgError,
  insertCategory,
  PG,
  readCategory,
  subscriptionInput,
  testEnv,
  type TestUser,
} from "./helpers/supabase";

let ana: TestUser;
let bruno: TestUser;

beforeAll(async () => {
  [ana, bruno] = await Promise.all([createTestUser("tst-cat-ana"), createTestUser("tst-cat-bruno")]);
});

afterAll(async () => {
  await deleteAllUserData(ana);
  await deleteAllUserData(bruno);
});

async function accessToken(user: TestUser): Promise<string> {
  const { data, error } = await user.client.auth.getSession();
  if (error || !data.session) throw new Error("Sin sesión en el cliente de prueba");
  return data.session.access_token;
}

/** Petición REST directa a PostgREST con la clave publicable y, opcionalmente, un JWT. */
async function rest(
  path: string,
  init: { method: string; token?: string; headers?: Record<string, string>; body?: unknown },
) {
  const headers: Record<string, string> = {
    apikey: testEnv.publishableKey,
    "Content-Type": "application/json",
    ...init.headers,
  };
  if (init.token) headers.Authorization = `Bearer ${init.token}`;
  const response = await fetch(`${testEnv.supabaseUrl}/rest/v1/${path}`, {
    method: init.method,
    headers,
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
  const text = await response.text();
  return { status: response.status, text };
}

describe("funciones de D16 no invocables desde la API", () => {
  const functions = ["create_default_categories", "handle_new_user_default_categories"] as const;

  for (const fn of functions) {
    it(`/rpc/${fn} no se ejecuta (anónimo ni autenticado, esquema public ni private)`, async () => {
      const before = await countOwn(bruno, "categories");
      const anaBefore = await countOwn(ana, "categories");
      const token = await accessToken(bruno);
      const body = fn === "create_default_categories" ? { target_user_id: ana.id } : {};

      const attempts: { token: string | undefined; headers: Record<string, string> }[] = [
        { token: undefined, headers: {} },
        { token, headers: {} },
        { token: undefined, headers: { "Content-Profile": "private" } },
        { token, headers: { "Content-Profile": "private" } },
      ];
      for (const attempt of attempts) {
        const response = await rest(`rpc/${fn}`, {
          method: "POST",
          token: attempt.token,
          headers: attempt.headers,
          body,
        });
        expect(response.status, `${fn} ${JSON.stringify(attempt.headers)}`).toBeGreaterThanOrEqual(400);
      }

      // Nada se ha creado en ninguna cuenta.
      expect(await countOwn(bruno, "categories")).toBe(before);
      expect(await countOwn(ana, "categories")).toBe(anaBefore);
    });
  }

  it("el esquema private no es accesible por REST (ni lectura de sus objetos)", async () => {
    const token = await accessToken(bruno);
    const response = await rest("create_default_categories", {
      method: "GET",
      token,
      headers: { "Accept-Profile": "private" },
    });
    expect(response.status).toBeGreaterThanOrEqual(400);
  });

  it("no se puede insertar en auth.users por REST para disparar el trigger", async () => {
    const anaBefore = await countOwn(ana, "categories");
    const token = await accessToken(bruno);
    for (const t of [undefined, token]) {
      const response = await rest("users", {
        method: "POST",
        token: t,
        headers: { "Content-Profile": "auth" },
        body: { id: ana.id, email: "x@example.test" },
      });
      expect(response.status).toBeGreaterThanOrEqual(400);
    }
    expect(await countOwn(ana, "categories")).toBe(anaBefore);
  });
});

describe("el trigger solo afecta a la cuenta recién creada", () => {
  it("registrar otra cuenta no añade categorías a las existentes", async () => {
    const [anaBefore, brunoBefore] = await Promise.all([countOwn(ana, "categories"), countOwn(bruno, "categories")]);
    const other = await createTestUser("tst-cat-other");
    try {
      expect(await countOwn(other, "categories")).toBe(10);
      expect(await countOwn(ana, "categories")).toBe(anaBefore);
      expect(await countOwn(bruno, "categories")).toBe(brunoBefore);
    } finally {
      await deleteAllUserData(other);
    }
  });

  it("actualizar los metadatos de la cuenta no recrea una predeterminada eliminada", async () => {
    const { data: rows, error } = await bruno.client
      .from("categories")
      .delete()
      .eq("user_id", bruno.id)
      .eq("name", "Gaming")
      .select("id");
    expect(error).toBeNull();
    expect(rows).toHaveLength(1);
    const before = await countOwn(bruno, "categories");

    const update = await bruno.client.auth.updateUser({ data: { testing: "etapa-4" } });
    expect(update.error).toBeNull();

    expect(await countOwn(bruno, "categories")).toBe(before);
    const { data: gaming } = await bruno.client.from("categories").select("id").eq("name", "Gaming");
    expect(gaming).toEqual([]);
  });
});

describe("concurrencia: borrar una categoría mientras se le asocia una suscripción", () => {
  it("nunca se aplican ambas operaciones; el borrado rechazado falla con 23503", async () => {
    for (let round = 0; round < 6; round += 1) {
      const category = await insertCategory(ana);
      const [deletion, insertion] = await Promise.all([
        ana.client.from("categories").delete().eq("id", category.id).eq("user_id", ana.id).select("id").maybeSingle(),
        ana.client
          .from("subscriptions")
          .insert(subscriptionInput({ category_id: category.id }))
          .select("id, category_id")
          .single(),
      ]);

      const deleted = deletion.error === null && deletion.data !== null;
      const inserted = insertion.error === null;
      expect(deleted && inserted, `ronda ${round}: ambas aplicadas`).toBe(false);
      expect(deleted || inserted, `ronda ${round}: ninguna aplicada`).toBe(true);

      if (deleted) {
        // La suscripción se rechaza por RLS (la categoría ya no es del usuario: 42501)
        // o por la FK si el borrado se confirma durante la inserción (23503).
        expect([PG.insufficientPrivilege, PG.foreignKeyViolation]).toContain(insertion.error?.code);
        expect(await readCategory(ana.client, category.id)).toBeNull();
      } else {
        expectPgError(deletion.error, PG.foreignKeyViolation);
        expect(await readCategory(ana.client, category.id)).toEqual(category);
        const { data: linked } = await ana.client.from("subscriptions").select("id").eq("category_id", category.id);
        expect(linked).toHaveLength(1);
        // Limpieza de la ronda: primero la suscripción, luego la categoría.
        await ana.client.from("subscriptions").delete().eq("category_id", category.id);
        await ana.client.from("categories").delete().eq("id", category.id);
      }
    }
  });
});

describe("acceso cruzado por la API REST con el JWT de otra cuenta", () => {
  it("Bruno no ve, cambia ni borra la categoría de Ana con peticiones REST directas", async () => {
    const target = await insertCategory(ana, { name: "Privada de Ana (REST)" });
    const token = await accessToken(bruno);

    const read = await rest(`categories?id=eq.${target.id}&select=*`, { method: "GET", token });
    expect(read.status).toBe(200);
    expect(JSON.parse(read.text)).toEqual([]);

    const patch = await rest(`categories?id=eq.${target.id}`, {
      method: "PATCH",
      token,
      headers: { Prefer: "return=representation" },
      body: { name: "Robada", user_id: bruno.id },
    });
    expect(patch.status === 200 ? JSON.parse(patch.text) : []).toEqual([]);

    const del = await rest(`categories?id=eq.${target.id}`, {
      method: "DELETE",
      token,
      headers: { Prefer: "return=representation" },
    });
    expect(del.status === 200 ? JSON.parse(del.text) : []).toEqual([]);

    const insert = await rest("categories", {
      method: "POST",
      token,
      body: { name: "Con user_id ajeno", color: "#ef4444", user_id: ana.id },
    });
    expect(insert.status).toBe(403);

    expect(await readCategory(ana.client, target.id)).toEqual(target);
    const { data: injected } = await ana.client.from("categories").select("id").eq("name", "Con user_id ajeno");
    expect(injected).toEqual([]);
  });

  it("sin sesión la API no devuelve ni modifica categorías", async () => {
    const target = await insertCategory(ana, { name: "Privada de Ana (anon)" });
    const anon = createAnonClient();
    const { data } = await anon.from("categories").select("*").eq("id", target.id);
    expect(data ?? []).toEqual([]);
    const response = await rest(`categories?id=eq.${target.id}`, { method: "DELETE" });
    expect(response.status).toBeGreaterThanOrEqual(400);
    expect(await readCategory(ana.client, target.id)).toEqual(target);
  });
});
