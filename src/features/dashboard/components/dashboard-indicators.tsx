import {
  CalendarCheck,
  CalendarClock,
  CalendarRange,
  CircleAlert,
  CirclePause,
  CircleX,
  CreditCard,
  PiggyBank,
  Wallet,
  type LucideIcon,
} from "lucide-react";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

import type { DashboardIndicatorsView } from "../model";

interface Indicator {
  title: string;
  value: string;
  /** Significado del indicador (estimado o registrado). */
  help: string;
  icon: LucideIcon;
  /** «Estimado» (precios actuales de las activas) o «Registrado» (pagos reales). */
  kind?: "Estimado" | "Registrado";
}

/** «Estimado» y «Registrado» se distinguen por el texto y, además, por el color. */
const KIND_STYLES: Readonly<Record<NonNullable<Indicator["kind"]>, string>> = {
  Estimado: "bg-secondary text-secondary-foreground",
  Registrado: "bg-success/15 text-success-foreground",
};

function IndicatorCard({ title, value, help, icon: Icon, kind }: Indicator) {
  return (
    <li aria-label={`${title}: ${value}`} className="min-w-0">
      <Card size="sm" className="h-full">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-xs text-muted-foreground">
            <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
              <Icon aria-hidden="true" className="size-4" />
            </span>
            <span className="min-w-0">{title}</span>
            {kind ? (
              <span
                className={`ml-auto shrink-0 rounded-full px-2 py-0.5 text-[0.7rem] font-medium ${KIND_STYLES[kind]}`}
              >
                {kind}
              </span>
            ) : null}
          </CardTitle>
          <CardDescription className="text-2xl font-semibold text-foreground tabular-nums">{value}</CardDescription>
        </CardHeader>
        <CardContent className="text-xs text-muted-foreground">{help}</CardContent>
      </Card>
    </li>
  );
}

/**
 * Indicadores principales (4 tarjetas) y complementarios. Los textos distinguen el gasto
 * ESTIMADO (precios actuales de las suscripciones activas, RN-02 a RN-04) del REGISTRADO
 * (importe histórico de los pagos, por fecha de pago en Europe/Madrid).
 */
export function DashboardIndicators({ indicators }: { indicators: DashboardIndicatorsView }) {
  const main: Indicator[] = [
    {
      title: "Gasto mensual estimado",
      value: indicators.monthlyEstimated,
      help: "Coste anual de las suscripciones activas dividido entre 12, con sus precios actuales.",
      icon: Wallet,
      kind: "Estimado",
    },
    {
      title: "Gasto anual estimado",
      value: indicators.annualEstimated,
      help: "Suma de los costes anuales de las suscripciones activas.",
      icon: PiggyBank,
      kind: "Estimado",
    },
    {
      title: "Pagado este mes",
      value: indicators.paidThisMonth,
      help: `${indicators.paymentsThisMonth} este mes, de cualquier suscripción, con su importe real.`,
      icon: CalendarCheck,
      kind: "Registrado",
    },
    {
      title: "Suscripciones activas",
      value: indicators.activeCount,
      help: indicators.activeOfTotal,
      icon: CreditCard,
    },
  ];
  const secondary: Indicator[] = [
    {
      title: "Pagado este año",
      value: indicators.paidThisYear,
      help: "Pagos registrados con fecha de pago en el año en curso.",
      icon: CalendarRange,
      kind: "Registrado",
    },
    {
      title: "Próximas renovaciones (30 días)",
      value: indicators.upcomingAmount,
      help: `${indicators.upcomingCount} de hoy a 30 días: importe actual de cada suscripción activa.`,
      icon: CalendarClock,
      kind: "Estimado",
    },
    {
      title: "Renovaciones vencidas",
      value: indicators.overdueCount,
      help: "Suscripciones activas con la renovación pendiente anterior a hoy.",
      icon: CircleAlert,
    },
    {
      title: "Pausadas",
      value: indicators.pausedCount,
      help: "No suman al gasto estimado.",
      icon: CirclePause,
    },
    {
      title: "Canceladas",
      value: indicators.cancelledCount,
      help: "No suman al gasto estimado; sus pagos se conservan.",
      icon: CircleX,
    },
  ];

  return (
    <>
      <section aria-labelledby="dashboard-indicators-heading" className="flex flex-col gap-3">
        <h2 id="dashboard-indicators-heading" className="sr-only">
          Indicadores principales
        </h2>
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {main.map((indicator) => (
            <IndicatorCard key={indicator.title} {...indicator} />
          ))}
        </ul>
      </section>
      <section aria-labelledby="dashboard-secondary-heading" className="flex flex-col gap-2">
        <h2 id="dashboard-secondary-heading" className="text-sm font-medium text-muted-foreground">
          Otros indicadores
        </h2>
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">
          {secondary.map((indicator) => (
            <IndicatorCard key={indicator.title} {...indicator} />
          ))}
        </ul>
        <p className="text-xs text-muted-foreground">
          <strong className="font-medium text-foreground">Estimado</strong>: calculado con los precios actuales de tus
          suscripciones activas. <strong className="font-medium text-foreground">Registrado</strong>: suma de los pagos
          que has anotado, con su importe real y su fecha de pago.
        </p>
      </section>
    </>
  );
}
