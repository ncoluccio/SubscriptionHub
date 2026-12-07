/** Estado de carga del listado de suscripciones (se muestra mientras llegan los datos). */
export function SubscriptionsSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true">
      <p role="status" className="sr-only">
        Cargando suscripciones…
      </p>
      <div className="flex justify-end" aria-hidden="true">
        <div className="h-8 w-44 animate-pulse rounded-lg bg-muted" />
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-hidden="true">
        {Array.from({ length: 4 }, (_, index) => (
          <div key={index} className="h-20 animate-pulse rounded-xl bg-muted" />
        ))}
      </div>
      <div className="h-8 w-full animate-pulse rounded-lg bg-muted" aria-hidden="true" />
      <ul className="grid gap-3 md:grid-cols-2" aria-hidden="true">
        {Array.from({ length: 4 }, (_, index) => (
          <li
            key={index}
            className="flex flex-col gap-3 rounded-xl bg-card p-4 text-card-foreground shadow-card ring-1 ring-foreground/10"
          >
            <div className="h-4 w-1/2 animate-pulse rounded bg-muted" />
            <div className="h-3 w-1/3 animate-pulse rounded bg-muted" />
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
