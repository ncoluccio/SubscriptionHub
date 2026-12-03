import type { Metadata } from "next";
import { Suspense } from "react";

import { requireUser } from "@/features/auth/session";
import { CategoriesError } from "@/features/categories/components/categories-error";
import { CategoriesSkeleton } from "@/features/categories/components/categories-skeleton";
import { CategoriesView } from "@/features/categories/components/categories-view";
import { CATEGORIES_PATH, SEARCH_PARAM, normalizeSearchQuery } from "@/features/categories/filters";
import { listCategories } from "@/features/categories/queries";

export const metadata: Metadata = { title: "Categorías · SubscriptionHub" };

/** Ruta bloqueante: verifica la sesión antes de renderizar (ver dashboard/page.tsx, issue #9). */
export const instant = false;

/**
 * Listado de categorías del usuario (RF-02). La identidad se verifica en el servidor
 * antes de renderizar nada; los datos se leen en un Server Component con la sesión del
 * usuario (RLS) y se muestran con un estado de carga mientras llegan.
 */
export default async function CategoriesPage({ searchParams }: PageProps<"/categories">) {
  // Verificación en el servidor también en la página (el layout y el proxy no son la única barrera).
  const user = await requireUser(CATEGORIES_PATH);
  const query = normalizeSearchQuery((await searchParams)[SEARCH_PARAM]);

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Categorías</h1>
        <p className="text-sm text-muted-foreground">
          Organiza tus suscripciones con categorías y colores. Una categoría con suscripciones vinculadas no se puede
          eliminar hasta reasignarlas.
        </p>
      </header>
      <Suspense fallback={<CategoriesSkeleton />}>
        <CategoriesContent userId={user.id} query={query} />
      </Suspense>
    </div>
  );
}

async function CategoriesContent({ userId, query }: { userId: string; query: string }) {
  const result = await listCategories(userId);
  if (!result.ok) return <CategoriesError message={result.error} />;
  return <CategoriesView categories={result.data} initialQuery={query} />;
}
