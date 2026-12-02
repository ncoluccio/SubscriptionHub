import { CalendarClock, CreditCard, PiggyBank, Wallet } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { EmptyState } from "@/components/shared/empty-state";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireUser } from "@/features/auth/session";

export const metadata: Metadata = { title: "Dashboard · SubscriptionHub" };

/**
 * Ruta bloqueante, como el layout `(app)`: la página verifica la identidad en el servidor
 * (`requireUser`) antes de renderizar nada privado, así que ni se prerenderiza ni es
 * instantánea. El `instant = false` del layout solo cubre las navegaciones que entran en
 * `(app)` desde fuera; las navegaciones entre páginas hermanas (barra lateral) se validan
 * por separado y necesitan la declaración en cada página (issue #9, ARCHITECTURE §4.5).
 */
export const instant = false;

const SUMMARY_CARDS = [
  { title: "Gasto mensual estimado", icon: Wallet },
  { title: "Gasto anual estimado", icon: PiggyBank },
  { title: "Suscripciones activas", icon: CreditCard },
  { title: "Próximas renovaciones (30 días)", icon: CalendarClock },
] as const;

/**
 * Dashboard provisional (etapa 3): bienvenida con la identidad verificada en el
 * servidor y la estructura visual inicial. Los datos llegan en las etapas 5–7.
 */
export default async function DashboardPage() {
  const user = await requireUser("/dashboard");

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
        <p className="text-sm text-muted-foreground">
          Hola, <span className="font-medium text-foreground">{user.email}</span>. Este es el resumen de tus
          suscripciones.
        </p>
      </header>

      <section aria-labelledby="summary-heading" className="flex flex-col gap-3">
        <h2 id="summary-heading" className="sr-only">
          Resumen
        </h2>
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {SUMMARY_CARDS.map(({ title, icon: Icon }) => (
            <li key={title}>
              <Card size="sm">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Icon aria-hidden="true" className="size-4" />
                    {title}
                  </CardTitle>
                  <CardDescription className="text-2xl font-semibold text-foreground">—</CardDescription>
                </CardHeader>
                <CardContent className="text-xs text-muted-foreground">Sin datos todavía</CardContent>
              </Card>
            </li>
          ))}
        </ul>
      </section>

      <EmptyState
        icon={CreditCard}
        title="Todavía no tienes suscripciones"
        description="Cuando añadas tus suscripciones verás aquí tu gasto mensual y anual, las próximas renovaciones y el gasto por categoría."
        action={
          <Link href="/subscriptions" className={buttonVariants({ variant: "default" })}>
            Ir a Suscripciones
          </Link>
        }
      />
    </div>
  );
}
