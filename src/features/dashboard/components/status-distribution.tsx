import type { StatusShareView } from "../model";

import { DashboardSection } from "./dashboard-section";

const BAR_STYLES: Readonly<Record<StatusShareView["status"], string>> = {
  active: "bg-success",
  paused: "bg-warning",
  cancelled: "bg-muted-foreground",
};

interface StatusDistributionProps {
  items: readonly StatusShareView[];
  totalText: string;
}

/**
 * Distribución por estado (RF-05.3): número y porcentaje de activas, pausadas y canceladas
 * sobre el total de suscripciones, con barras sencillas y el valor en texto. Sin
 * suscripciones, los porcentajes son 0 (sin dividir entre 0).
 */
export function StatusDistribution({ items, totalText }: StatusDistributionProps) {
  return (
    <DashboardSection
      id="dashboard-status"
      title="Suscripciones por estado"
      description={`Total: ${totalText}. Solo las activas suman al gasto estimado.`}
    >
      <ul aria-label="Suscripciones por estado" className="flex flex-col gap-3">
        {items.map((item) => (
          <li
            key={item.status}
            aria-label={`${item.label}: ${item.count} (${item.percent})`}
            className="flex flex-col gap-1"
          >
            <div className="flex items-baseline justify-between gap-2 text-sm">
              <span>{item.label}</span>
              <span className="tabular-nums">
                <span className="font-semibold">{item.count}</span>{" "}
                <span className="text-xs text-muted-foreground">({item.percent})</span>
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-muted" aria-hidden="true">
              <div className={`h-full rounded-full ${BAR_STYLES[item.status]}`} style={{ width: item.barWidth }} />
            </div>
          </li>
        ))}
      </ul>
    </DashboardSection>
  );
}
