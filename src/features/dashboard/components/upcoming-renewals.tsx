import { cn } from "@/lib/utils";
import { CalendarCheck2, ChevronRight } from "lucide-react";
import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import { ColorSwatch } from "@/features/categories/components/color-swatch";
import { SubscriptionAvatar } from "@/features/subscriptions/components/subscription-avatar";

import { UPCOMING_RENEWALS_HREF } from "../labels";
import type { UpcomingRenewalView } from "../model";

import { DashboardSection } from "./dashboard-section";

const GROUP_STYLES: Readonly<Record<UpcomingRenewalView["indicator"], string>> = {
  today: "bg-primary text-primary-foreground",
  soon: "bg-secondary text-secondary-foreground ring-1 ring-foreground/20",
  upcoming: "bg-muted text-muted-foreground",
};

interface UpcomingRenewalsProps {
  items: readonly UpcomingRenewalView[];
  total: number;
  totalText: string;
}

/**
 * Próximas renovaciones (RF-05.4): activas con la renovación pendiente entre hoy y hoy + 30,
 * por fecha ascendente (máximo 5, con el total). El grupo («Renueva hoy», «Próximos 7 días»,
 * «Próximos 30 días») se indica con texto, no solo con color. Nunca modifica fechas.
 */
export function UpcomingRenewals({ items, total, totalText }: UpcomingRenewalsProps) {
  return (
    <DashboardSection
      id="dashboard-upcoming"
      title="Próximas renovaciones"
      description={`Suscripciones activas que se renuevan en los próximos 30 días: ${totalText}.`}
      action={
        <Link
          href={UPCOMING_RENEWALS_HREF}
          className={buttonVariants({ variant: "outline", size: "sm", className: "min-h-8" })}
          aria-label="Ver todas las suscripciones activas por próxima renovación"
        >
          Ver todas
          <ChevronRight aria-hidden="true" />
        </Link>
      }
    >
      {items.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed px-4 py-6 text-center">
          <CalendarCheck2 aria-hidden="true" className="size-6 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">No tienes renovaciones en los próximos 30 días.</p>
        </div>
      ) : (
        <>
          <ul aria-label="Próximas renovaciones" className="flex flex-col divide-y divide-border/60">
            {items.map((item) => (
              <li key={item.id} aria-label={item.name} className="flex items-center gap-3 py-2.5">
                <SubscriptionAvatar name={item.name} color={item.categoryColor} className="size-9" />
                <div className="flex min-w-0 flex-1 flex-col gap-1 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <Link
                      href={item.href}
                      className="truncate font-medium underline-offset-4 hover:underline focus-visible:underline"
                      title={item.name}
                    >
                      {item.name}
                    </Link>
                    <span className="flex min-w-0 flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5 text-[0.7rem] font-medium",
                          GROUP_STYLES[item.indicator],
                        )}
                      >
                        {item.group}
                      </span>
                      <span className="inline-flex min-w-0 items-center gap-1.5">
                        <ColorSwatch color={item.categoryColor} className="size-3" />
                        <span className="truncate">{item.categoryName}</span>
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{item.cycle}</span>
                    </span>
                  </div>
                  <div className="flex flex-col gap-0.5 sm:items-end sm:text-right">
                    <span className="font-semibold tabular-nums">{item.amount}</span>
                    <span className="text-xs text-muted-foreground">
                      <time dateTime={item.dateIso}>{item.date}</time> · {item.daysText}
                    </span>
                  </div>
                </div>
              </li>
            ))}
          </ul>
          {total > items.length ? (
            <p className="text-xs text-muted-foreground">
              Se muestran {items.length} de {total} renovaciones.
            </p>
          ) : null}
        </>
      )}
    </DashboardSection>
  );
}
