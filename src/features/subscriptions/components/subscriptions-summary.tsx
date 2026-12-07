import { CalendarRange, CreditCard, PiggyBank, Wallet } from "lucide-react";

import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { SubscriptionsSummary as Summary } from "@/lib/domain/billing";
import { formatEUR } from "@/lib/domain/money";

/**
 * Totales generales de TODAS las suscripciones del usuario (no del resultado filtrado):
 * número total y de activas, y gasto mensual y anual equivalente de las activas (RN-02 a
 * RN-04: suma de costes anuales enteros y una única división entre 12 al final).
 */
export function SubscriptionsSummary({ summary }: { summary: Summary }) {
  const items = [
    { title: "Suscripciones", value: String(summary.total), icon: CreditCard },
    { title: "Activas", value: String(summary.active), icon: CalendarRange },
    { title: "Gasto mensual equivalente", value: formatEUR(summary.monthlyCents), icon: Wallet },
    { title: "Gasto anual equivalente", value: formatEUR(summary.annualCents), icon: PiggyBank },
  ];
  return (
    <section aria-labelledby="subscriptions-summary-heading" className="flex flex-col gap-2">
      <h2 id="subscriptions-summary-heading" className="text-sm font-medium text-muted-foreground">
        Totales generales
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
        El gasto incluye solo las suscripciones activas. El mensual equivalente es el gasto anual dividido entre 12.
      </p>
    </section>
  );
}
