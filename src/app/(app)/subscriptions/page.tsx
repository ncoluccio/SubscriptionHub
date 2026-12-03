import type { Metadata } from "next";
import { Suspense } from "react";

import { requireUser } from "@/features/auth/session";
import { SubscriptionsError } from "@/features/subscriptions/components/subscriptions-error";
import { SubscriptionsSkeleton } from "@/features/subscriptions/components/subscriptions-skeleton";
import { SubscriptionsView } from "@/features/subscriptions/components/subscriptions-view";
import { SUBSCRIPTIONS_PATH, parseSubscriptionFilters } from "@/features/subscriptions/filters";
import { listSubscriptionsPageData } from "@/features/subscriptions/queries";
import { todayInMadrid } from "@/lib/domain/dates";

export const metadata: Metadata = { title: "Suscripciones · SubscriptionHub" };

/** Ruta bloqueante: verifica la sesión antes de renderizar (ver dashboard/page.tsx, issue #9). */
export const instant = false;

type SearchParams = Awaited<PageProps<"/subscriptions">["searchParams"]>;

/**
 * Listado de suscripciones del usuario (RF-03, RF-06). La identidad se verifica en el
 * servidor antes de renderizar nada; los datos se leen en un Server Component con la
 * sesión del usuario (RLS) y se muestran con un estado de carga mientras llegan. Los
 * filtros llegan de la URL y se aplican en el cliente sobre el conjunto completo.
 */
export default async function SubscriptionsPage({ searchParams }: PageProps<"/subscriptions">) {
  // Verificación en el servidor también en la página (el layout y el proxy no son la única barrera).
  const user = await requireUser(SUBSCRIPTIONS_PATH);
  const params = await searchParams;

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Suscripciones</h1>
        <p className="text-sm text-muted-foreground">
          Tus suscripciones y gastos recurrentes, con su coste, su estado y su próxima renovación.
        </p>
      </header>
      <Suspense fallback={<SubscriptionsSkeleton />}>
        <SubscriptionsContent userId={user.id} params={params} />
      </Suspense>
    </div>
  );
}

async function SubscriptionsContent({ userId, params }: { userId: string; params: SearchParams }) {
  const result = await listSubscriptionsPageData(userId);
  if (!result.ok) return <SubscriptionsError message={result.error} />;
  const { subscriptions, categories } = result.data;
  const filters = parseSubscriptionFilters(
    params,
    categories.map((category) => category.id),
  );
  return (
    <SubscriptionsView
      subscriptions={subscriptions}
      categories={categories}
      initialFilters={filters}
      today={todayInMadrid()}
    />
  );
}
