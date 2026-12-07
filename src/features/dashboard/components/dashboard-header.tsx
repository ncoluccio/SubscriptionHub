import type { ReactNode } from "react";

interface DashboardHeaderProps {
  /** Parte local del email (o `null`): «Hola, ana». No se inventan nombres. */
  greeting: string | null;
  /** Hoy en Europe/Madrid, en formato largo en español. */
  todayLabel: string;
  todayIso: string;
  /** Botón «+ Suscripción» (o su marcador mientras carga). */
  action: ReactNode;
}

/** Encabezado del dashboard: título, bienvenida, fecha de hoy y acción principal. */
export function DashboardHeader({ greeting, todayLabel, todayIso, action }: DashboardHeaderProps) {
  return (
    <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="flex min-w-0 flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
        <p className="text-sm break-words text-muted-foreground">
          {greeting ? (
            <>
              Hola, <span className="font-medium break-all text-foreground">{greeting}</span>.
            </>
          ) : (
            "Hola."
          )}{" "}
          Hoy es <time dateTime={todayIso}>{todayLabel}</time>.
        </p>
      </div>
      <div className="shrink-0">{action}</div>
    </header>
  );
}
