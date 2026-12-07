import { Eye } from "lucide-react";
import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import { ColorSwatch } from "@/features/categories/components/color-swatch";
import { UNCATEGORIZED_COLOR } from "@/features/categories/colors";
import { formatDate } from "@/lib/domain/dates";
import { formatEUR } from "@/lib/domain/money";
import { SubscriptionAvatar } from "@/features/subscriptions/components/subscription-avatar";

import { paymentDetailLabel, paymentPath } from "../filters";
import type { PaymentCategory, PaymentItem } from "../types";

/** Nombre que se muestra para una suscripción sin categoría. */
export const PAYMENT_UNCATEGORIZED_LABEL = "Sin categoría";

/** Categoría actual de la suscripción con su color. El color nunca va solo: siempre con el nombre. */
export function PaymentCategoryLabel({ category }: { category: PaymentCategory | null }) {
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5">
      <ColorSwatch color={category?.color ?? UNCATEGORIZED_COLOR} className="size-3" />
      <span className="truncate">{category?.name ?? PAYMENT_UNCATEGORIZED_LABEL}</span>
    </span>
  );
}

export { paymentDetailLabel };

interface PaymentListProps {
  payments: readonly PaymentItem[];
  /** Nombre accesible de la lista. */
  label?: string;
}

/**
 * Lista de pagos del historial (general y de una suscripción): suscripción, categoría
 * actual, importe histórico, fecha de pago, renovación abonada, observaciones y enlace al
 * detalle. Sin estado: se puede usar desde Server y Client Components.
 */
export function PaymentList({ payments, label = "Pagos" }: PaymentListProps) {
  return (
    <ul aria-label={label} className="flex flex-col gap-3">
      {payments.map((payment) => {
        const headingId = `payment-${payment.id}-heading`;
        return (
          <li
            key={payment.id}
            aria-labelledby={headingId}
            className="flex min-w-0 gap-3 rounded-xl bg-card p-4 text-card-foreground shadow-card ring-1 ring-foreground/10"
          >
            <SubscriptionAvatar
              name={payment.subscription.name}
              color={payment.subscription.category?.color ?? UNCATEGORIZED_COLOR}
            />
            <div className="flex min-w-0 flex-1 flex-col gap-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex min-w-0 flex-col gap-1">
                  <h3 id={headingId} className="truncate font-medium" title={payment.subscription.name}>
                    {payment.subscription.name}
                  </h3>
                  <div className="text-xs text-muted-foreground">
                    <PaymentCategoryLabel category={payment.subscription.category} />
                  </div>
                </div>
                <p className="text-base font-semibold tabular-nums">{formatEUR(payment.amountCents)}</p>
              </div>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:max-w-xl sm:flex-1">
                  <div className="flex min-w-0 flex-col">
                    <dt className="text-xs text-muted-foreground">Fecha de pago</dt>
                    <dd>
                      <time dateTime={payment.paymentDate}>{formatDate(payment.paymentDate)}</time>
                    </dd>
                  </div>
                  <div className="flex min-w-0 flex-col">
                    <dt className="text-xs text-muted-foreground">Renovación abonada</dt>
                    <dd>
                      <time dateTime={payment.billingPeriod}>{formatDate(payment.billingPeriod)}</time>
                    </dd>
                  </div>
                  {payment.notes ? (
                    <div className="col-span-2 flex min-w-0 flex-col">
                      <dt className="text-xs text-muted-foreground">Observaciones</dt>
                      <dd className="break-words whitespace-pre-line">{payment.notes}</dd>
                    </div>
                  ) : null}
                </dl>
                <Link
                  href={paymentPath(payment.id)}
                  aria-label={paymentDetailLabel(payment)}
                  className={buttonVariants({ variant: "outline", size: "sm", className: "self-start sm:self-auto" })}
                >
                  <Eye aria-hidden="true" />
                  Ver detalle
                </Link>
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
