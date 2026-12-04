import { DashboardHeader } from "./dashboard-header";

interface DashboardSkeletonProps {
  greeting: string | null;
  todayLabel: string;
  todayIso: string;
}

function Block({ className }: { className: string }) {
  return <div className={`animate-pulse rounded-xl bg-muted ${className}`} />;
}

/**
 * Estado de carga del dashboard: el mismo encabezado y bloques con las dimensiones de los
 * indicadores, los gráficos y los listados, para que la página no salte al llegar los datos.
 */
export function DashboardSkeleton({ greeting, todayLabel, todayIso }: DashboardSkeletonProps) {
  return (
    <div className="flex flex-col gap-6" aria-busy="true">
      <DashboardHeader
        greeting={greeting}
        todayLabel={todayLabel}
        todayIso={todayIso}
        action={<div aria-hidden="true" className="h-9 w-32 animate-pulse rounded-lg bg-muted" />}
      />
      <p role="status" className="sr-only">
        Cargando el dashboard…
      </p>
      <div aria-hidden="true" className="flex flex-col gap-6">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }, (_, index) => (
            <Block key={index} className="h-32" />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">
          {Array.from({ length: 5 }, (_, index) => (
            <Block key={index} className="h-32" />
          ))}
        </div>
        <Block className="h-12" />
        <div className="grid gap-4 xl:grid-cols-2">
          <Block className="h-96" />
          <Block className="h-96" />
        </div>
        <div className="grid gap-4 xl:grid-cols-2">
          <Block className="h-80" />
          <Block className="h-80" />
        </div>
      </div>
    </div>
  );
}
