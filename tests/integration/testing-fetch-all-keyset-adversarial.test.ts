/**
 * Tests adversariales de Testing (issue #24, iteración 1): la paginación por clave de
 * `fetchAllRows` construye un filtro `or(...)` de PostgREST con el NOMBRE de la categoría
 * (dato que controla el usuario). Se comprueba contra el Supabase local real, con la sesión
 * del usuario (clave publicable, RLS):
 * - que ningún nombre (comillas, barras invertidas, sintaxis de filtros de PostgREST, casts,
 *   comodines, espacios en los bordes, Unicode, la cadena «null») rompe ni amplía el filtro:
 *   la lectura por páginas de 1, 2 y 3 filas devuelve exactamente lo mismo que una sola
 *   petición, sin errores;
 * - que una categoría creada entre páginas «por detrás» de la última leída aparece una vez y
 *   una «por delante» no duplica nada;
 * - que las filas de otra cuenta nunca aparecen.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { categoriesPage } from "@/features/categories/queries";
import { fetchAllRows, type FetchPage } from "@/lib/supabase/fetch-all";

import { createTestUser, deleteAllUserData, insertCategory, type TestUser } from "./helpers/supabase";

vi.mock("@/lib/supabase/server", () => ({
  createClient: () => Promise.reject(new Error("no se usa en estos tests")),
}));

let user: TestUser;
let other: TestUser;

/** Nombres hostiles para el filtro lógico de PostgREST (≤ 50 caracteres, sin repetir en minúsculas). */
const HOSTILE_NAMES = [
  'x",id.not.is.null,name.eq."y',
  "fin\\",
  '\\"',
  ")),or(id.is.null",
  "  bordes con espacios  ",
  "50%*_?",
  "ñandú 🎉 Ωmega",
  "campo::text",
  "nombre->>x",
  '"entrecomillado"',
  "name.eq.Ocio",
  "null",
  ",",
  "and(id.eq.1,name.gt.a)",
  "tab\tdentro",
];

function ids(rows: { id: string }[] | null | undefined): string[] {
  return (rows ?? []).map((row) => row.id);
}

/** Ejecuta `between(n)` antes de pedir la página `n` (n ≥ 2). */
function withHook<TRow>(fetchPage: FetchPage<TRow>, between: (page: number) => Promise<void>): FetchPage<TRow> {
  let pages = 0;
  return async (after, pageSize) => {
    pages += 1;
    if (pages > 1) await between(pages);
    return fetchPage(after, pageSize);
  };
}

beforeAll(async () => {
  [user, other] = await Promise.all([createTestUser("t-keyset"), createTestUser("t-keyset-other")]);
  for (const name of HOSTILE_NAMES) await insertCategory(user, { name });
  // Otra cuenta con nombres que caerían en medio del orden de la primera.
  for (const name of ["a ajena", "m ajena", "z ajena"]) await insertCategory(other, { name });
});

afterAll(async () => {
  await Promise.all([deleteAllUserData(user), deleteAllUserData(other)]);
});

describe("categoriesPage + keysetFilter con nombres hostiles (issue #24, Testing)", () => {
  it("los nombres hostiles se guardaron tal cual (precondición)", async () => {
    const single = await fetchAllRows(categoriesPage(user.client, user.id));
    expect(single.error).toBeNull();
    const names = (single.data ?? []).map((row) => row.name);
    for (const name of HOSTILE_NAMES) expect(names).toContain(name);
  });

  it.each([1, 2, 3])(
    "páginas de %i fila(s): mismo resultado y orden que una sola petición, sin errores",
    async (size) => {
      const single = await fetchAllRows(categoriesPage(user.client, user.id));
      const paged = await fetchAllRows(categoriesPage(user.client, user.id), size);

      expect(single.error).toBeNull();
      expect(paged.error).toBeNull();
      expect(ids(paged.data)).toEqual(ids(single.data));
      expect(new Set(ids(paged.data)).size).toBe(paged.data?.length);
    },
  );

  it("nunca devuelve categorías de otra cuenta", async () => {
    const paged = await fetchAllRows(categoriesPage(user.client, user.id), 1);
    const { data: foreign } = await other.client.from("categories").select("id").eq("user_id", other.id);

    const foreignIds = new Set(ids(foreign));
    expect(foreignIds.size).toBeGreaterThan(0);
    expect(ids(paged.data).filter((id) => foreignIds.has(id))).toEqual([]);
  });

  it("una categoría creada entre páginas por detrás de la última leída aparece una vez; una por delante no duplica nada", async () => {
    const before = await fetchAllRows(categoriesPage(user.client, user.id));
    const preexisting = ids(before.data);
    let behindId = "";
    let aheadId = "";

    const hooked = withHook(categoriesPage(user.client, user.id), async (page) => {
      if (page !== 2) return;
      // Orden por `name` con la collation de la BD: «~» y «zzz…» quedan al final; «!» al principio.
      behindId = (await insertCategory(user, { name: "zzzz detrás" })).id;
      aheadId = (await insertCategory(user, { name: "!!!! delante" })).id;
    });
    const result = await fetchAllRows(hooked, 2);

    expect(result.error).toBeNull();
    const got = ids(result.data);
    expect(new Set(got).size).toBe(got.length);
    expect(got.filter((id) => preexisting.includes(id))).toEqual(preexisting);

    // Posición de cada fila nueva en el orden real de la BD respecto a la clave de
    // continuación (última fila de la primera página): por detrás → una vez; por delante → no.
    const final = ids((await fetchAllRows(categoriesPage(user.client, user.id))).data);
    const keyIndex = final.indexOf(preexisting[1] ?? "");
    expect(keyIndex).toBeGreaterThanOrEqual(0);
    expect(final.indexOf(behindId)).toBeGreaterThan(keyIndex);
    for (const id of [behindId, aheadId]) {
      const expectedTimes = final.indexOf(id) > keyIndex ? 1 : 0;
      expect(got.filter((candidate) => candidate === id)).toHaveLength(expectedTimes);
    }
  });
});
