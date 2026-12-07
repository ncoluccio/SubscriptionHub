/**
 * `fetchAllRows` (H1 etapa 6; issue #24): lee todas las filas de un listado aunque el
 * servidor corte cada respuesta en `max_rows`, paginando por clave (keyset) desde la última
 * fila leída, de modo que una escritura entre páginas no duplica ni salta filas.
 *
 * `fakeTable` simula PostgREST sobre una tabla mutable: orden total, filtro de continuación
 * (filas posteriores a `after` en ese orden), `limit` recortado a `max_rows` y recuento
 * exacto de las filas que cumplen el filtro de esa página.
 */
import { PostgrestError } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";

import { fetchAllRows, keysetFilter, PAGE_SIZE, type FetchPage, type PageResponse } from "@/lib/supabase/fetch-all";

const ERROR = new PostgrestError({ code: "PGRST301", message: "JWT expired", details: "", hint: "" });

/** Fila como las del historial de pagos: orden `payment_date desc, created_at desc, id desc`. */
interface Row {
  id: string;
  payment_date: string;
  created_at: string;
}

/** Orden del historial (descendente por fecha, `created_at` e `id`). */
function compareRows(a: Row, b: Row): number {
  return (
    b.payment_date.localeCompare(a.payment_date) || b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id)
  );
}

/** Simula PostgREST: orden total, filtro keyset, `limit` recortado a `maxRows` y recuento exacto. */
function fakeTable(initial: Row[], maxRows = PAGE_SIZE, { withCount = true } = {}) {
  const table = [...initial];
  const calls: { after: Row | null; pageSize: number }[] = [];
  const fetchPage: FetchPage<Row> = (after, pageSize) => {
    calls.push({ after, pageSize });
    const matching = table.filter((row) => after === null || compareRows(row, after) > 0).sort(compareRows);
    const page = matching.slice(0, Math.min(pageSize, maxRows));
    return Promise.resolve({ data: page, error: null, count: withCount ? matching.length : null });
  };
  return { table, fetchPage, calls };
}

const pad = (value: number) => String(value).padStart(6, "0");

/** `length` filas en el orden del historial, con fechas y `created_at` distintos. */
function rows(length: number, prefix = "a"): Row[] {
  return Array.from({ length }, (_, index) => ({
    id: `${prefix}-${pad(index)}`,
    payment_date: `2026-01-01+${pad(length - index)}`,
    created_at: `t-${pad(length - index)}`,
  }));
}

const ids = (list: readonly Row[]) => list.map((row) => row.id);

/** Envuelve `fetchPage` para ejecutar `between(n)` antes de pedir la página `n` (n ≥ 2). */
function withWriteBetweenPages(fetchPage: FetchPage<Row>, between: (page: number) => void): FetchPage<Row> {
  let page = 0;
  return (after, pageSize) => {
    page += 1;
    if (page > 1) between(page);
    return fetchPage(after, pageSize);
  };
}

describe("fetchAllRows", () => {
  it.each([0, 1, 999, 1000, 1001, 2500])("devuelve las %i filas en orden", async (length) => {
    const all = rows(length);
    const { fetchPage } = fakeTable(all);

    expect(await fetchAllRows(fetchPage)).toEqual({ data: all, error: null });
  });

  it("pide páginas de PAGE_SIZE filas, cada una tras la última fila leída, y para al traer las que quedaban", async () => {
    const all = rows(2001);
    const { fetchPage, calls } = fakeTable(all);

    await fetchAllRows(fetchPage);

    expect(PAGE_SIZE).toBe(1000);
    expect(calls).toEqual([
      { after: null, pageSize: 1000 },
      { after: all[999], pageSize: 1000 },
      { after: all[1999], pageSize: 1000 },
    ]);
  });

  it("no depende de max_rows: si el servidor devuelve menos filas de las pedidas, sigue desde la última", async () => {
    const all = rows(1234);
    const { fetchPage, calls } = fakeTable(all, 500);

    expect(await fetchAllRows(fetchPage)).toEqual({ data: all, error: null });
    expect(calls.map(({ after }) => after?.id ?? null)).toEqual([null, all[499]?.id, all[999]?.id]);
  });

  it.each([1, 10, 1000])("una sola petición con %i filas (caben en una página)", async (length) => {
    const { fetchPage, calls } = fakeTable(rows(length));

    await fetchAllRows(fetchPage);

    expect(calls).toHaveLength(1);
  });

  it("sin recuento, para en la primera página incompleta", async () => {
    const all = rows(1500);
    const { fetchPage, calls } = fakeTable(all, 1000, { withCount: false });

    expect(await fetchAllRows(fetchPage)).toEqual({ data: all, error: null });
    expect(calls).toHaveLength(2);
  });

  it("para si una página llega vacía", async () => {
    const first = rows(1000);
    const fetchPage: FetchPage<Row> = (after) =>
      Promise.resolve({ data: after === null ? first : [], error: null, count: 1500 });

    expect(await fetchAllRows(fetchPage)).toEqual({ data: first, error: null });
  });

  it("devuelve el error de cualquier página", async () => {
    const fetchPage: FetchPage<Row> = (after): Promise<PageResponse<Row>> =>
      Promise.resolve(
        after === null ? { data: rows(1000), error: null, count: 2000 } : { data: null, error: ERROR, count: null },
      );

    expect(await fetchAllRows(fetchPage)).toEqual({ data: null, error: ERROR });
  });
});

// Regresión H7 etapa 6 (issue #24): escrituras entre páginas.
describe("fetchAllRows: escrituras entre páginas (issue #24)", () => {
  it("un pago nuevo (el más reciente) registrado entre páginas no duplica ninguna fila", async () => {
    // Reproducción de Testing: 5 pagos, páginas de 2, un pago registrado antes de la página 2.
    const preexisting = rows(5);
    const { table, fetchPage } = fakeTable(preexisting);
    const newest: Row = { id: "z-new", payment_date: "2026-12-31", created_at: "t-999999" };

    const result = await fetchAllRows(
      withWriteBetweenPages(fetchPage, (page) => {
        if (page === 2) table.push(newest);
      }),
      2,
    );

    expect(result.error).toBeNull();
    // Va por delante de la última fila leída: no se ve en esta lectura, y nada se repite.
    expect(ids(result.data ?? [])).toEqual(ids(preexisting));
  });

  it("una fila insertada por detrás de la última leída aparece una sola vez", async () => {
    const preexisting = rows(6);
    const { table, fetchPage } = fakeTable(preexisting);
    const older: Row = { id: "a-older", payment_date: "2000-01-01", created_at: "t-000000" };

    const result = await fetchAllRows(
      withWriteBetweenPages(fetchPage, (page) => {
        if (page === 2) table.push(older);
      }),
      2,
    );

    expect(ids(result.data ?? [])).toEqual([...ids(preexisting), older.id]);
  });

  it.each([
    ["una fila ya leída", 0],
    ["la última fila leída (la de la clave de continuación)", 1],
    ["una fila aún no leída", 3],
  ])("borrar %s entre páginas no salta ninguna de las demás", async (_label, deletedIndex) => {
    const preexisting = rows(6);
    const { table, fetchPage } = fakeTable(preexisting);
    const deleted = preexisting[deletedIndex];
    if (!deleted) throw new Error("índice fuera de rango");

    const result = await fetchAllRows(
      withWriteBetweenPages(fetchPage, (page) => {
        if (page === 2) table.splice(table.indexOf(deleted), 1);
      }),
      2,
    );

    const got = ids(result.data ?? []);
    const survivors = ids(preexisting.filter((row) => row !== deleted));
    // Ninguna superviviente se salta ni se repite (la borrada solo aparece si ya se había leído).
    for (const id of survivors) expect(got.filter((value) => value === id)).toHaveLength(1);
    expect(got).toHaveLength(new Set(got).size);
    expect(got.length - survivors.length).toBe(deletedIndex < 2 ? 1 : 0);
  });

  it("varias escrituras entre todas las páginas: las filas preexistentes salen todas, una vez", async () => {
    const preexisting = rows(9);
    const { table, fetchPage } = fakeTable(preexisting);

    const result = await fetchAllRows(
      withWriteBetweenPages(fetchPage, (page) => {
        table.push({ id: `z-new-${page}`, payment_date: "2027-01-01", created_at: `t-9${page}` });
      }),
      2,
    );

    expect(ids(result.data ?? [])).toEqual(ids(preexisting));
  });

  it("con empates de fecha y de created_at, el id desempata: sin duplicados ni omisiones", async () => {
    // 3 fechas × 2 created_at × 3 ids: páginas de 2 cortan en mitad de cada grupo de empates.
    const tied: Row[] = [];
    for (const date of ["2026-03-01", "2026-02-01", "2026-01-01"]) {
      for (const created of ["t-2", "t-1"]) {
        for (const id of ["c", "b", "a"])
          tied.push({ id: `${date}/${created}/${id}`, payment_date: date, created_at: created });
      }
    }
    const { fetchPage } = fakeTable(tied);

    const result = await fetchAllRows(fetchPage, 2);

    expect(ids(result.data ?? [])).toEqual(ids(tied));
  });

  it("descarta las filas con un id ya leído aunque el servidor las repita", async () => {
    const all = rows(4);
    // Servidor defectuoso: la segunda página repite la última fila de la primera.
    const fetchPage: FetchPage<Row> = (after) =>
      Promise.resolve(
        after === null
          ? { data: all.slice(0, 2), error: null, count: 4 }
          : { data: all.slice(1, 4), error: null, count: 3 },
      );

    expect(ids((await fetchAllRows(fetchPage, 2)).data ?? [])).toEqual(ids(all));
  });

  it("para si una página no trae ninguna fila nueva (filtro de continuación que no avanza)", async () => {
    const all = rows(4);
    let calls = 0;
    const fetchPage: FetchPage<Row> = () => {
      calls += 1;
      return Promise.resolve({ data: all.slice(0, 2), error: null, count: 4 });
    };

    expect(ids((await fetchAllRows(fetchPage, 2)).data ?? [])).toEqual(ids(all.slice(0, 2)));
    expect(calls).toBe(2);
  });
});

describe("keysetFilter (filtro or() de PostgREST para continuar tras la última fila)", () => {
  it("una columna: comparación estricta según el sentido", () => {
    expect(keysetFilter([{ column: "id", ascending: true, value: "u-1" }])).toBe('id.gt."u-1"');
    expect(keysetFilter([{ column: "id", ascending: false, value: "u-1" }])).toBe('id.lt."u-1"');
  });

  it("historial de pagos: tupla (payment_date, created_at, id) descendente, con los empates", () => {
    const filter = keysetFilter([
      { column: "payment_date", ascending: false, value: "2026-12-04" },
      { column: "created_at", ascending: false, value: "2026-12-04T10:00:00.123456+00:00" },
      { column: "id", ascending: false, value: "0b1e" },
    ]);

    expect(filter).toBe(
      [
        'payment_date.lt."2026-12-04"',
        'and(payment_date.eq."2026-12-04",created_at.lt."2026-12-04T10:00:00.123456+00:00")',
        'and(payment_date.eq."2026-12-04",created_at.eq."2026-12-04T10:00:00.123456+00:00",id.lt."0b1e")',
      ].join(","),
    );
  });

  it("categorías: (name, id) ascendente con nombres que llevan caracteres reservados", () => {
    expect(
      keysetFilter([
        { column: "name", ascending: true, value: 'Ocio, (cine) "y" \\ más.' },
        { column: "id", ascending: true, value: "u-1" },
      ]),
    ).toBe('name.gt."Ocio, (cine) \\"y\\" \\\\ más.",and(name.eq."Ocio, (cine) \\"y\\" \\\\ más.",id.gt."u-1")');
  });

  it("sin columnas no hay orden total: error", () => {
    expect(() => keysetFilter([])).toThrow(/al menos una columna/);
  });
});
