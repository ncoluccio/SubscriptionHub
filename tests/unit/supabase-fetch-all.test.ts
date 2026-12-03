/**
 * `fetchAllRows` (H1 etapa 6): lee todas las filas de un listado paginando con `.range()`,
 * aunque el servidor corte cada respuesta en `max_rows` (simulado aquí con un límite).
 */
import { PostgrestError } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";

import { fetchAllRows, PAGE_SIZE, type PageResponse } from "@/lib/supabase/fetch-all";

const ERROR = new PostgrestError({ code: "PGRST301", message: "JWT expired", details: "", hint: "" });

/** Simula PostgREST sobre `rows`: `.range(from, to)` recortado a `maxRows`, con recuento exacto. */
function fakeTable(rows: number[], maxRows: number, { withCount = true } = {}) {
  const calls: [number, number][] = [];
  const fetchPage = (from: number, to: number): Promise<PageResponse<number>> => {
    calls.push([from, to]);
    const end = Math.min(to + 1, from + maxRows);
    return Promise.resolve({ data: rows.slice(from, end), error: null, count: withCount ? rows.length : null });
  };
  return { fetchPage, calls };
}

const range = (length: number) => Array.from({ length }, (_, index) => index);

describe("fetchAllRows", () => {
  it.each([0, 1, 999, 1000, 1001, 2500])("devuelve las %i filas en orden", async (length) => {
    const rows = range(length);
    const { fetchPage } = fakeTable(rows, 1000);

    expect(await fetchAllRows(fetchPage)).toEqual({ data: rows, error: null });
  });

  it("pide páginas consecutivas de PAGE_SIZE filas y para al reunir el recuento", async () => {
    const { fetchPage, calls } = fakeTable(range(2001), 1000);

    await fetchAllRows(fetchPage);

    expect(PAGE_SIZE).toBe(1000);
    expect(calls).toEqual([
      [0, 999],
      [1000, 1999],
      [2000, 2999],
    ]);
  });

  it("no depende de max_rows: si el servidor devuelve menos filas de las pedidas, sigue desde ahí", async () => {
    const rows = range(1234);
    const { fetchPage, calls } = fakeTable(rows, 500);

    expect(await fetchAllRows(fetchPage)).toEqual({ data: rows, error: null });
    expect(calls.map(([from]) => from)).toEqual([0, 500, 1000]);
  });

  it("una sola petición si caben en una página", async () => {
    const { fetchPage, calls } = fakeTable(range(10), 1000);

    await fetchAllRows(fetchPage);

    expect(calls).toHaveLength(1);
  });

  it("sin recuento, para en la primera página incompleta", async () => {
    const rows = range(1500);
    const { fetchPage, calls } = fakeTable(rows, 1000, { withCount: false });

    expect(await fetchAllRows(fetchPage)).toEqual({ data: rows, error: null });
    expect(calls).toHaveLength(2);
  });

  it("para si una página llega vacía antes del recuento (filas borradas entre páginas)", async () => {
    const fetchPage = (from: number): Promise<PageResponse<number>> =>
      Promise.resolve({ data: from === 0 ? range(1000) : [], error: null, count: 1500 });

    expect(await fetchAllRows(fetchPage)).toEqual({ data: range(1000), error: null });
  });

  it("devuelve el error de cualquier página", async () => {
    let call = 0;
    const fetchPage = (): Promise<PageResponse<number>> => {
      call += 1;
      return Promise.resolve(
        call === 1 ? { data: range(1000), error: null, count: 2000 } : { data: null, error: ERROR, count: null },
      );
    };

    expect(await fetchAllRows(fetchPage)).toEqual({ data: null, error: ERROR });
  });
});
