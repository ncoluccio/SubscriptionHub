import type { Metadata } from "next";
import { Suspense } from "react";

import { requireUser } from "@/features/auth/session";
import { PaymentsError } from "@/features/payments/components/payments-error";
import { PaymentsSkeleton } from "@/features/payments/components/payments-skeleton";
import { PaymentsView } from "@/features/payments/components/payments-view";
import { PAYMENTS_PATH, parsePaymentFilters } from "@/features/payments/filters";
import { listPaymentsPageData } from "@/features/payments/queries";
import { todayInMadrid } from "@/lib/domain/dates";

export const metadata: Metadata = { title: "Historial de pagos · SubscriptionHub" };

/** Ruta bloqueante: verifica la sesión antes de renderizar (ver dashboard/page.tsx, issue #9). */
export const instant = false;

type SearchParams = Awaited<PageProps<"/payments">["searchParams"]>;

/**
 * Historial general de pagos (RF-04.3) y registro de pagos (RF-04.1). La identidad se
 * verifica en el servidor antes de renderizar nada; los datos se leen en un Server
 * Component con la sesión del usuario (RLS) y se muestran con un estado de carga. Los
 * filtros llegan de la URL y se aplican en el cliente sobre el historial completo.
 */
export default async function PaymentsPage({ searchParams }: PageProps<"/payments">) {
  // Verificación en el servidor también en la página (el layout y el proxy no son la única barrera).
  const user = await requireUser(PAYMENTS_PATH);
  const params = await searchParams;

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Historial de pagos</h1>
        <p className="text-sm text-muted-foreground">
          Los pagos que has registrado de tus suscripciones, con su importe, su fecha y la renovación que abonan.
        </p>
      </header>
      <Suspense fallback={<PaymentsSkeleton />}>
        <PaymentsContent userId={user.id} params={params} />
      </Suspense>
    </div>
  );
}

async function PaymentsContent({ userId, params }: { userId: string; params: SearchParams }) {
  const result = await listPaymentsPageData(userId);
  if (!result.ok) return <PaymentsError message={result.error} />;
  const { payments, activeSubscriptions, subscriptions, categories } = result.data;
  const filters = parsePaymentFilters(params, {
    subscriptionIds: subscriptions.map((subscription) => subscription.id),
    categoryIds: categories.map((category) => category.id),
  });
  return (
    <PaymentsView
      payments={payments}
      activeSubscriptions={activeSubscriptions}
      subscriptions={subscriptions}
      categories={categories}
      initialFilters={filters}
      today={todayInMadrid()}
    />
  );
}
