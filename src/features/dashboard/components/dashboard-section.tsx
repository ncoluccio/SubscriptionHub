import { cn } from "cn";
import type { ReactNode } from "react";

interface DashboardSectionProps {
  /** Prefijo de los ids (encabezado accesible de la región). */
  id: string;
  title: string;
  description?: string;
  /** Acción del encabezado (p. ej. «Ver todas»). */
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}

/** Tarjeta de una sección del dashboard: región con encabezado `h2`, descripción y acción. */
export function DashboardSection({ id, title, description, action, children, className }: DashboardSectionProps) {
  const headingId = `${id}-heading`;
  return (
    <section
      aria-labelledby={headingId}
      className={cn(
        "flex min-w-0 flex-col gap-4 rounded-xl bg-card p-4 text-card-foreground shadow-card ring-1 ring-foreground/10",
        className,
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 flex-col gap-1">
          <h2 id={headingId} className="text-base font-semibold">
            {title}
          </h2>
          {description ? <p className="text-xs text-muted-foreground">{description}</p> : null}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}
