/**
 * Regresión H7 etapa 6 (issue #24): `fetchAllRows` paginaba con `.range()` por
 * desplazamiento y cada página es una petición independiente; un pago registrado entre dos
 * páginas duplicaba una fila (y el resumen la contaba dos veces) y una fila borrada hacía
 * saltar otra. Ahora pagina por clave (keyset) desde la última fila leída.
 *
 * Contra el Supabase local, con la sesión real del usuario (clave publicable, RLS), y con las
 * consultas reales de la app (`paymentsPage`, `categoriesPage`) con páginas pequeñas para
 * reproducir el caso sin crear miles de filas. Solo se sustituye la fábrica del cliente de
 * servidor (`@/lib/supabase/server`, que depende de las cookies de Next), que estos tests no usan.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { categoriesPage } from "@/features/categories/queries";
import { paymentsPage } from "@/features/payments/queries";
import { todayInMadrid } from "@/lib/domain/dates";
import { toCents } from "@/lib/domain/money";
import { summarizePayments } from "@/lib/domain/payments";
import { fetchAllRows, type FetchPage } from "@/lib/supabase/fetch-all";

import {
  callRegisterPayment,
  createTestUser,
  deleteAllUserData,
  insertCategory,
  insertSubscription,
  type TestUser,
} from "./helpers/supabase";

vi.mock("@/lib/supabase/server", () => ({
  createClient: () => Promise.reject(new Error("no se usa en estos tests")),
}));

let user: TestUser;

/** Ejecuta `between(n)` antes de pedir la página `n` (n ≥ 2) y cuenta las peticiones. */
function withHook<TRow>(fetchPage: FetchPage<TRow>, between: (page: number) => Promise<void> = async () => {}) {
  let pages = 0;
  const wrapped: FetchPage<TRow> = async (after, pageSize) => {
    pages += 1;
    if (pages > 1) await between(pages);
    return fetchPage(after, pageSize);
  };
  return { fetchPage: wrapped, pages: () => pages };
}

/** Registra el pago de la renovación `period` con fecha de pago `paymentDate` (lanza si falla). */
async function pay(subscriptionId: string, period: string, paymentDate: string, amount = 1): Promise<void> {
  const { error } = await callRegisterPayment(user.client, {
    subscriptionId,
    billingPeriod: period,
    amount,
    paymentDate,
  });
  if (error) throw new Error(`No se pudo registrar el pago ${period}: ${error.message}`);
}

/** Suscripción mensual con ancla 15 cuya primera renovación pendiente es `firstPeriod`. */
function monthlySubscription(firstPeriod: string) {
  return insertSubscription(user, {
    start_date: "2026-01-15",
    billing_anchor_day: 15,
    next_billing_date: firstPeriod,
  });
}

beforeAll(async () => {
  user = await createTestUser("fetch-all");
});

afterAll(async () => {
  await deleteAllUserData(user);
});

describe("fetchAllRows por clave contra PostgREST (issue #24)", () => {
  // Reproducción de la issue: 5 pagos, páginas de 2 y un pago registrado antes de la página 2.
  describe("pago registrado entre páginas", () => {
    let subscriptionId: string;
    let lateSubscriptionId: string;

    beforeAll(async () => {
      const subscription = await monthlySubscription("2026-01-15");
      subscriptionId = subscription.id;
      for (const month of ["01", "02", "03", "04", "05"])
        await pay(subscriptionId, `2026-${month}-15`, `2026-${month}-15`);
      lateSubscriptionId = (await monthlySubscription("2026-06-15")).id;
    });

    it("precondición: con desplazamiento (.range) la fila desplazada sí saldría duplicada", async () => {
      const page = (from: number) =>
        user.client
          .from("payments")
          .select("id")
          .eq("user_id", user.id)
          .eq("subscription_id", subscriptionId)
          .order("payment_date", { ascending: false })
          .order("created_at", { ascending: false })
          .order("id", { ascending: false })
          .range(from, from + 1);
      const first = await page(0);
      // Pago nuevo (el más reciente) de la MISMA suscripción entre las dos páginas.
      const { data: sub } = await user.client
        .from("subscriptions")
        .select("next_billing_date")
        .eq("id", subscriptionId)
        .single();
      await pay(subscriptionId, sub?.next_billing_date ?? "", todayInMadrid());
      const second = await page(2);

      const ids = [...(first.data ?? []), ...(second.data ?? [])].map((row) => row.id);
      expect(new Set(ids).size).toBeLessThan(ids.length);
    });

    it("sin duplicados y el resumen no cuenta dos veces: las filas preexistentes salen todas, una vez", async () => {
      const before = await fetchAllRows(paymentsPage(user.client, user.id));
      expect(before.error).toBeNull();
      const preexisting = before.data ?? [];
      expect(preexisting.length).toBeGreaterThanOrEqual(5);
      const preexistingCents = preexisting.reduce((total, row) => total + toCents(row.amount), 0);

      // El pago nuevo es el más reciente (hoy): con desplazamiento, desplazaría una fila a la página 2.
      const { fetchPage, pages } = withHook(paymentsPage(user.client, user.id), async (page) => {
        if (page === 2) await pay(lateSubscriptionId, "2026-06-15", todayInMadrid(), 50);
      });
      const result = await fetchAllRows(fetchPage, 2);

      expect(result.error).toBeNull();
      const rows = result.data ?? [];
      expect(pages()).toBeGreaterThan(1);
      expect(rows.map((row) => row.id)).toEqual(preexisting.map((row) => row.id));
      const summary = summarizePayments(
        rows.map((row) => ({ amountCents: toCents(row.amount), paymentDate: row.payment_date })),
        todayInMadrid(),
      );
      expect(summary.count).toBe(preexisting.length);
      expect(summary.totalCents).toBe(preexistingCents);

      // Una lectura nueva sí ve el pago nuevo, una vez.
      const after = await fetchAllRows(paymentsPage(user.client, user.id), 2);
      const afterIds = after.data?.map((row) => row.id) ?? [];
      expect(afterIds).toHaveLength(preexisting.length + 1);
      expect(new Set(afterIds).size).toBe(afterIds.length);
    });

    it("con 1000 filas o menos, una sola petición por listado", async () => {
      const { count } = await user.client
        .from("payments")
        .select("id", { count: "exact", head: true })
        .eq("user_id", user.id);
      const { fetchPage, pages } = withHook(paymentsPage(user.client, user.id));

      const result = await fetchAllRows(fetchPage);

      expect(count).toBeGreaterThan(0);
      expect(result.data).toHaveLength(count ?? -1);
      expect(pages()).toBe(1);
    });
  });

  it("empates de fecha de pago: páginas de 2 dan el mismo resultado que una sola petición", async () => {
    // 4 suscripciones × 2 pagos, todos con la misma fecha de pago (pagos anticipados).
    const subscriptions = await Promise.all(
      ["2026-08-15", "2026-08-15", "2026-08-15", "2026-08-15"].map(monthlySubscription),
    );
    for (const subscription of subscriptions) {
      await pay(subscription.id, "2026-08-15", "2026-07-01");
      await pay(subscription.id, "2026-09-15", "2026-07-01");
    }

    const single = await fetchAllRows(paymentsPage(user.client, user.id));
    const paged = await fetchAllRows(paymentsPage(user.client, user.id), 2);
    const oneByOne = await fetchAllRows(paymentsPage(user.client, user.id), 1);

    expect(single.error).toBeNull();
    const expected = single.data?.map((row) => row.id) ?? [];
    expect(single.data?.filter((row) => row.payment_date === "2026-07-01")).toHaveLength(8);
    expect(paged.data?.map((row) => row.id)).toEqual(expected);
    expect(oneByOne.data?.map((row) => row.id)).toEqual(expected);
  });

  it("historial de una suscripción (filtro por subscription_id) paginado por clave", async () => {
    const subscription = await monthlySubscription("2026-01-15");
    for (const month of ["01", "02", "03"]) await pay(subscription.id, `2026-${month}-15`, "2026-03-20");

    const single = await fetchAllRows(paymentsPage(user.client, user.id, subscription.id));
    const paged = await fetchAllRows(paymentsPage(user.client, user.id, subscription.id), 1);

    expect(single.data).toHaveLength(3);
    expect(paged.data?.map((row) => row.id)).toEqual(single.data?.map((row) => row.id));
  });

  it("categorías: borrar la última fila leída entre páginas no salta ninguna otra, con nombres con caracteres reservados", async () => {
    // Además de las 10 predeterminadas, nombres con comas, paréntesis, puntos, comillas y barra invertida.
    for (const name of ['Ocio, (cine) "y" \\ más.', "a.b.c", "Zeta)", "Coma, al final,"]) {
      await insertCategory(user, { name });
    }
    const before = await fetchAllRows(categoriesPage(user.client, user.id));
    expect(before.error).toBeNull();
    const all = before.data ?? [];
    expect(all.length).toBeGreaterThanOrEqual(14);

    let deletedId: string | null = null;
    const pageSize = 3;
    const { fetchPage } = withHook(categoriesPage(user.client, user.id), async (page) => {
      if (page !== 2) return;
      // Borra la fila de la clave de continuación (la última de la primera página).
      deletedId = all[pageSize - 1]?.id ?? null;
      const { error } = await user.client
        .from("categories")
        .delete()
        .eq("id", deletedId ?? "");
      if (error) throw new Error(`No se pudo borrar la categoría: ${error.message}`);
    });
    const result = await fetchAllRows(fetchPage, pageSize);

    expect(result.error).toBeNull();
    // Todas (incluida la borrada, que ya se había leído), en el mismo orden y sin repetir.
    expect(deletedId).not.toBeNull();
    expect(result.data?.map((row) => row.id)).toEqual(all.map((row) => row.id));

    // Y otra lectura por páginas, ya sin la borrada, no se salta ninguna.
    const again = await fetchAllRows(categoriesPage(user.client, user.id), pageSize);
    expect(again.data?.map((row) => row.id)).toEqual(all.filter((row) => row.id !== deletedId).map((row) => row.id));
  });
});
