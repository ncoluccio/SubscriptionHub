import Link from "next/link";

import { ColorSwatch } from "@/features/categories/components/color-swatch";
import { UNCATEGORIZED_COLOR } from "@/features/categories/colors";
import { annualCostCents, getRenewalIndicator, monthlyFromAnnualCents } from "@/lib/domain/billing";
import { formatDate, type IsoDate } from "@/lib/domain/dates";
import { formatEUR } from "@/lib/domain/money";

import { subscriptionPath } from "../filters";
import { BILLING_CYCLE_LABELS, BILLING_CYCLE_UNITS, NO_RENEWAL_TEXT, UNCATEGORIZED_LABEL } from "../labels";
import type { SubscriptionItem } from "../types";

import { SubscriptionAvatar } from "./subscription-avatar";
import { RenewalBadge, StatusBadge } from "./subscription-badges";
import { SubscriptionActionsMenu } from "./subscription-actions-menu";
import type { SubscriptionDialogs } from "./use-subscription-dialogs";

/** Categoría con su color (o «Sin categoría» en gris). El color nunca va solo: siempre con el nombre. */
export function CategoryLabel({ category }: { category: SubscriptionItem["category"] }) {
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5">
      <ColorSwatch color={category?.color ?? UNCATEGORIZED_COLOR} className="size-3" />
      <span className="truncate">{category?.name ?? UNCATEGORIZED_LABEL}</span>
    </span>
  );
}

/**
 * Próxima renovación: la fecha almacenada con su indicador si está activa; «—» si está
 * pausada o cancelada (RN-07). No se avanza al mostrarla: una vencida se marca como tal.
 */
export function RenewalValue({ subscription, today }: { subscription: SubscriptionItem; today: IsoDate }) {
  const indicator = getRenewalIndicator(subscription.nextBillingDate, subscription.status, today);
  if (!indicator) {
    return (
      <span>
        <span aria-hidden="true">{NO_RENEWAL_TEXT}</span>
        <span className="sr-only">Sin próxima renovación</span>
      </span>
    );
  }
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <time dateTime={subscription.nextBillingDate}>{formatDate(subscription.nextBillingDate)}</time>
      <RenewalBadge indicator={indicator} />
    </span>
  );
}

/** Importe por periodo («12,99 € / mes»). */
export function formatAmountPerCycle(subscription: Pick<SubscriptionItem, "amountCents" | "billingCycle">): string {
  return `${formatEUR(subscription.amountCents)} / ${BILLING_CYCLE_UNITS[subscription.billingCycle]}`;
}

/** Equivalente mensual (coste anual / 12, redondeado half-up solo al mostrar, RN-04). */
export function formatMonthlyEquivalent(subscription: Pick<SubscriptionItem, "amountCents" | "billingCycle">): string {
  return formatEUR(monthlyFromAnnualCents(annualCostCents(subscription.amountCents, subscription.billingCycle)));
}

interface SubscriptionCardProps {
  subscription: SubscriptionItem;
  today: IsoDate;
  dialogs: SubscriptionDialogs;
}

/** Tarjeta del listado: nombre (enlace al detalle), estado, datos principales y acciones. */
export function SubscriptionCard({ subscription, today, dialogs }: SubscriptionCardProps) {
  const headingId = `subscription-${subscription.id}-name`;
  return (
    <li
      aria-labelledby={headingId}
      className="flex min-w-0 flex-col gap-3 rounded-xl bg-card p-4 text-card-foreground shadow-card ring-1 ring-foreground/10"
    >
      <div className="flex items-start gap-3">
        <SubscriptionAvatar name={subscription.name} color={subscription.category?.color ?? UNCATEGORIZED_COLOR} />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h3 id={headingId} className="truncate font-medium" title={subscription.name}>
            <Link href={subscriptionPath(subscription.id)} className="hover:underline focus-visible:underline">
              {subscription.name}
            </Link>
          </h3>
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <StatusBadge status={subscription.status} />
            <CategoryLabel category={subscription.category} />
          </div>
        </div>
        <SubscriptionActionsMenu subscription={subscription} dialogs={dialogs} />
      </div>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
        <div className="flex min-w-0 flex-col">
          <dt className="text-xs text-muted-foreground">Importe</dt>
          <dd className="font-medium tabular-nums">{formatAmountPerCycle(subscription)}</dd>
        </div>
        <div className="flex min-w-0 flex-col">
          <dt className="text-xs text-muted-foreground">Periodicidad</dt>
          <dd>{BILLING_CYCLE_LABELS[subscription.billingCycle]}</dd>
        </div>
        <div className="flex min-w-0 flex-col">
          <dt className="text-xs text-muted-foreground">Equivalente mensual</dt>
          <dd className="tabular-nums">{formatMonthlyEquivalent(subscription)}</dd>
        </div>
        <div className="flex min-w-0 flex-col">
          <dt className="text-xs text-muted-foreground">Próxima renovación</dt>
          <dd>
            <RenewalValue subscription={subscription} today={today} />
          </dd>
        </div>
      </dl>
    </li>
  );
}
