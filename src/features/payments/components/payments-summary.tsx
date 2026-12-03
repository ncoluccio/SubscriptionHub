import { CalendarDays, CalendarRange, Hash, Wallet } from "lucide-react";

import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { PaymentsSummary as Summary } from "@/lib/domain/payments";
import { formatEUR } from "@/lib/domain/money";

/**
 * «Gasto real registrado»: totales de TODOS los pagos del usuario (no del resultado
 * filtrado), por fecha de pago en Europe/Madrid. Son importes efectivamente pagados, no el
 * gasto recurrente estimado de las suscripciones activas.
 */
export function PaymentsSummary({ summary }: { summary: Summary }) {
  const items = [
    { title: "Pagado este mes", value: formatEUR(summary.monthCents), icon: CalendarDays },
    { title: "Pagado este año", value: formatEUR(summary.yearCents), icon: CalendarRange },
    { title: "Total histórico", value: formatEUR(summary.totalCents), icon: Wallet },
    { title: "Pagos registrados", value: String(summary.count), icon: Hash },
  ];
  return (
    <section aria-labelledby="payments-summary-heading" className="flex flex-col gap-2">
      <h2 id="payments-summary-heading" className="text-sm font-medium text-muted-foreground">
        Gasto real registrado
      </h2>
      <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {items.map(({ title, value, icon: Icon }) => (
          <li key={title} aria-label={`${title}: ${value}`}>
            <Card size="sm" className="h-full">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Icon aria-hidden="true" className="size-4 shrink-0" />
                  {title}
                </CardTitle>
                <CardDescription className="text-lg font-semibold text-foreground tabular-nums">
                  {value}
                </CardDescription>
              </CardHeader>
            </Card>
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted-foreground">
        Suma de los pagos efectivamente registrados (con su importe histórico), según la fecha de pago. No es el gasto
        recurrente estimado de tus suscripciones activas.
      </p>
    </section>
  );
}
