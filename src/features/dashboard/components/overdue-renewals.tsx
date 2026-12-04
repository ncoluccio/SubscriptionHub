"use client";

import { CircleCheck, Receipt } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { ColorSwatch } from "@/features/categories/components/color-swatch";
import { SubscriptionAvatar } from "@/features/subscriptions/components/subscription-avatar";

import type { OverdueRenewalView } from "../model";

import { DashboardSection } from "./dashboard-section";

interface OverdueRenewalsProps {
  items: readonly OverdueRenewalView[];
  /** Abre «Registrar pago» de la suscripción indicada. */
  onRegisterPayment: (subscriptionId: string) => void;
}

/**
 * Renovaciones vencidas: activas cuya renovación pendiente es anterior a hoy, de la más
 * antigua a la más reciente, con la acción «Registrar pago» (diálogo de la etapa 6). El
 * importe es el del periodo pendiente registrado, no una deuda acumulada.
 */
export function OverdueRenewals({ items, onRegisterPayment }: OverdueRenewalsProps) {
  if (items.length === 0) {
    return (
      <section
        aria-labelledby="dashboard-overdue-heading"
        className="flex items-center gap-2 rounded-xl bg-card px-4 py-3 text-sm text-card-foreground shadow-card ring-1 ring-foreground/10"
      >
        <CircleCheck aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
        <h2 id="dashboard-overdue-heading" className="font-normal text-muted-foreground">
          Sin renovaciones vencidas: tus suscripciones activas están al día.
        </h2>
      </section>
    );
  }

  return (
    <DashboardSection
      id="dashboard-overdue"
      title={`Renovaciones vencidas (${items.length})`}
      description="Suscripciones activas cuya renovación pendiente ya ha pasado y no tiene pago registrado. El importe es el del periodo pendiente, no una deuda acumulada."
      className="ring-destructive/40"
    >
      <ul aria-label="Renovaciones vencidas" className="flex flex-col divide-y divide-border/60">
        {items.map((item) => (
          <li key={item.id} aria-label={item.name} className="flex items-center gap-3 py-2.5">
            <SubscriptionAvatar name={item.name} color={item.categoryColor} className="size-9" />
            <div className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
              <div className="flex min-w-0 flex-col gap-0.5">
                <Link
                  href={item.href}
                  className="truncate font-medium underline-offset-4 hover:underline focus-visible:underline"
                  title={item.name}
                >
                  {item.name}
                </Link>
                <span className="flex min-w-0 flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                  <span className="inline-flex min-w-0 items-center gap-1.5">
                    <ColorSwatch color={item.categoryColor} className="size-3" />
                    <span className="truncate">{item.categoryName}</span>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    Vencida el <time dateTime={item.dateIso}>{item.date}</time> ({item.daysText})
                  </span>
                </span>
              </div>
              <div className="flex items-center gap-3">
                <span className="font-semibold tabular-nums" title="Importe del periodo pendiente">
                  {item.amountPerPeriod}
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="min-h-8"
                  aria-label={`Registrar pago de ${item.name}`}
                  onClick={() => onRegisterPayment(item.id)}
                >
                  <Receipt aria-hidden="true" />
                  Registrar pago
                </Button>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </DashboardSection>
  );
}
