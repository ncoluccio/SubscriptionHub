/** Estado de carga del historial de pagos (se muestra mientras llegan los datos). */
export function PaymentsSkeleton({ label = "Cargando pagos…" }: { label?: string }) {
  return (
    <div className="flex flex-col gap-6" aria-busy="true">
      <p role="status" className="sr-only">
        {label}
      </p>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-hidden="true">
        {Array.from({ length: 4 }, (_, index) => (
          <div key={index} className="h-20 animate-pulse rounded-xl bg-muted" />
        ))}
      </div>
      <div className="h-8 w-full animate-pulse rounded-lg bg-muted" aria-hidden="true" />
      <ul className="flex flex-col gap-3" aria-hidden="true">
        {Array.from({ length: 3 }, (_, index) => (
          <li
            key={index}
            className="flex flex-col gap-3 rounded-xl bg-card p-4 text-card-foreground shadow-card ring-1 ring-foreground/10"
          >
            <div className="h-4 w-1/2 animate-pulse rounded bg-muted" />
            <div className="grid grid-cols-2 gap-2">
              <div className="h-8 animate-pulse rounded bg-muted" />
              <div className="h-8 animate-pulse rounded bg-muted" />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
