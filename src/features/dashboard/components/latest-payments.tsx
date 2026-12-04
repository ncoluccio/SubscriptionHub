"use client";

import { ChevronRight, Eye, Receipt } from "lucide-react";
import Link from "next/link";

import { Button, buttonVariants } from "@/components/ui/button";
import { PaymentCategoryLabel } from "@/features/payments/components/payment-list";
import { PAYMENTS_PATH } from "@/features/payments/filters";
import { UNCATEGORIZED_COLOR } from "@/features/categories/colors";
import { SubscriptionAvatar } from "@/features/subscriptions/components/subscription-avatar";

import type { LatestPaymentView } from "../model";

import { DashboardSection } from "./dashboard-section";

interface LatestPaymentsProps {
  payments: readonly LatestPaymentView[];
  /** Abre «Registrar pago» con el selector de suscripciones activas. */
  onRegisterPayment: () => void;
}

/**
 * Últimos pagos registrados (los 5 más recientes de todo el historial): suscripción,
 * categoría actual, importe abonado y fecha de pago, con enlace al detalle y al historial.
 */
export function LatestPayments({ payments, onRegisterPayment }: LatestPaymentsProps) {
  return (
    <DashboardSection
      id="dashboard-latest-payments"
      title="Últimos pagos"
      description="Los pagos registrados más recientes, por fecha de pago."
      action={
        <Link
          href={PAYMENTS_PATH}
          className={buttonVariants({ variant: "outline", size: "sm", className: "min-h-8" })}
          aria-label="Ver todos los pagos"
        >
          Ver todos
          <ChevronRight aria-hidden="true" />
        </Link>
      }
    >
      {payments.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed px-4 py-6 text-center">
          <Receipt aria-hidden="true" className="size-6 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">Todavía no has registrado pagos.</p>
          <Button type="button" variant="outline" size="sm" className="min-h-8" onClick={onRegisterPayment}>
            Registrar el primer pago
          </Button>
        </div>
      ) : (
        <ul aria-label="Últimos pagos" className="flex flex-col divide-y divide-border/60">
          {payments.map((payment) => (
            <li
              key={payment.id}
              aria-label={`${payment.subscriptionName}: ${payment.amount} el ${payment.date}`}
              className="flex items-center gap-3 py-2.5"
            >
              <SubscriptionAvatar
                name={payment.subscriptionName}
                color={payment.category?.color ?? UNCATEGORIZED_COLOR}
                className="size-9"
              />
              <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-3 gap-y-1">
                <div className="flex min-w-0 flex-col gap-0.5">
                  <Link
                    href={payment.subscriptionHref}
                    className="truncate font-medium underline-offset-4 hover:underline focus-visible:underline"
                    title={payment.subscriptionName}
                  >
                    {payment.subscriptionName}
                  </Link>
                  <span className="text-xs text-muted-foreground">
                    <PaymentCategoryLabel category={payment.category} />
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <div className="flex flex-col items-end gap-0.5 text-right">
                    <span className="font-semibold tabular-nums">{payment.amount}</span>
                    <time dateTime={payment.dateIso} className="text-xs text-muted-foreground">
                      {payment.date}
                    </time>
                  </div>
                  <Link
                    href={payment.href}
                    aria-label={payment.detailLabel}
                    className={buttonVariants({ variant: "ghost", size: "icon", className: "size-9" })}
                  >
                    <Eye aria-hidden="true" />
                  </Link>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </DashboardSection>
  );
}
