import { ArrowLeft, ExternalLink } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import { requireUser } from "@/features/auth/session";
import { StatusBadge } from "@/features/subscriptions/components/subscription-badges";
import {
  CategoryLabel,
  RenewalValue,
  formatAmountPerCycle,
  formatMonthlyEquivalent,
} from "@/features/subscriptions/components/subscription-card";
import { SubscriptionDetailActions } from "@/features/subscriptions/components/subscription-detail-actions";
import { SubscriptionsError } from "@/features/subscriptions/components/subscriptions-error";
import { SUBSCRIPTIONS_PATH, subscriptionPath } from "@/features/subscriptions/filters";
import { BILLING_CYCLE_LABELS } from "@/features/subscriptions/labels";
import { getSubscriptionDetail } from "@/features/subscriptions/queries";
import { annualCostCents } from "@/lib/domain/billing";
import { formatDate, todayInMadrid } from "@/lib/domain/dates";
import { formatEUR } from "@/lib/domain/money";

export const metadata: Metadata = { title: "Detalle de suscripción · SubscriptionHub" };

/** Ruta bloqueante: verifica la sesión antes de renderizar (ver dashboard/page.tsx, issue #9). */
export const instant = false;

/**
 * Detalle de una suscripción propia (RF-03.6) con sus acciones. Una id inexistente, mal
 * formada o de otro usuario (RLS la oculta) responde igual con `notFound()`: «Suscripción
 * no encontrada», sin revelar si existe. Con Cache Components la respuesta ya ha empezado
 * a enviarse, así que el estado HTTP es 200 con `noindex` (ARCHITECTURE §11.8).
 * El historial de pagos llega en la etapa 6.
 */
export default async function SubscriptionDetailPage({ params }: PageProps<"/subscriptions/[id]">) {
  const { id } = await params;
  // Verificación en el servidor también en la página (el layout y el proxy no son la única barrera).
  const user = await requireUser(subscriptionPath(id));
  const result = await getSubscriptionDetail(user.id, id);
  if (!result.ok) {
    return (
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
        <h1 className="text-2xl font-semibold tracking-tight">Suscripción</h1>
        <SubscriptionsError message={result.error} />
      </div>
    );
  }
  if (!result.data) notFound();

  const { subscription, categories } = result.data;
  const today = todayInMadrid();

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <Link
        href={SUBSCRIPTIONS_PATH}
        className="inline-flex items-center gap-1.5 self-start text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft aria-hidden="true" className="size-4" />
        Volver a suscripciones
      </Link>
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold tracking-tight break-words">{subscription.name}</h1>
        <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <StatusBadge status={subscription.status} />
          <CategoryLabel category={subscription.category} />
        </div>
      </header>

      <SubscriptionDetailActions subscription={subscription} categories={categories} />

      <section aria-labelledby="subscription-data-heading" className="rounded-xl p-4 ring-1 ring-foreground/10">
        <h2 id="subscription-data-heading" className="mb-3 font-medium">
          Datos de la suscripción
        </h2>
        <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
          <Item label="Importe">{formatAmountPerCycle(subscription)}</Item>
          <Item label="Periodicidad">{BILLING_CYCLE_LABELS[subscription.billingCycle]}</Item>
          <Item label="Equivalente mensual">{formatMonthlyEquivalent(subscription)}</Item>
          <Item label="Coste anual">
            {formatEUR(annualCostCents(subscription.amountCents, subscription.billingCycle))}
          </Item>
          <Item label="Fecha de inicio">{formatDate(subscription.startDate)}</Item>
          <Item label="Día de facturación">{`Día ${subscription.billingAnchorDay} de cada periodo`}</Item>
          <Item label="Próxima renovación">
            <RenewalValue subscription={subscription} today={today} />
          </Item>
          {subscription.cancelledAt ? (
            <Item label="Cancelada el">{formatDate(todayInMadrid(new Date(subscription.cancelledAt)))}</Item>
          ) : null}
          <Item label="Sitio web">
            {subscription.websiteUrl ? (
              <a
                href={subscription.websiteUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex max-w-full items-center gap-1 break-all underline underline-offset-3"
              >
                {subscription.websiteUrl}
                <ExternalLink aria-hidden="true" className="size-3.5 shrink-0" />
                <span className="sr-only">(se abre en una pestaña nueva)</span>
              </a>
            ) : (
              "—"
            )}
          </Item>
          <Item label="Descripción" wide>
            <span className="whitespace-pre-line">{subscription.description ?? "—"}</span>
          </Item>
        </dl>
      </section>

      <section aria-labelledby="subscription-payments-heading" className="rounded-xl p-4 ring-1 ring-foreground/10">
        <h2 id="subscription-payments-heading" className="mb-1 font-medium">
          Pagos
        </h2>
        <p className="text-sm text-muted-foreground">
          {subscription.paymentCount === 0
            ? "No hay pagos registrados."
            : subscription.paymentCount === 1
              ? "1 pago registrado."
              : `${subscription.paymentCount} pagos registrados.`}{" "}
          El historial de pagos se mostrará aquí próximamente.
        </p>
      </section>
    </div>
  );
}

function Item({ label, wide = false, children }: { label: string; wide?: boolean; children: ReactNode }) {
  return (
    <div className={wide ? "flex min-w-0 flex-col gap-0.5 sm:col-span-2" : "flex min-w-0 flex-col gap-0.5"}>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="min-w-0">{children}</dd>
    </div>
  );
}
