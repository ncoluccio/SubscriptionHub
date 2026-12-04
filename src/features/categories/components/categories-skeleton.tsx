/** Estado de carga del listado de categorías (se muestra mientras llegan los datos). */
export function CategoriesSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true">
      <p role="status" className="sr-only">
        Cargando categorías…
      </p>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between" aria-hidden="true">
        <div className="h-8 w-full animate-pulse rounded-lg bg-muted sm:max-w-xs" />
        <div className="h-8 w-36 animate-pulse rounded-lg bg-muted" />
      </div>
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" aria-hidden="true">
        {Array.from({ length: 6 }, (_, index) => (
          <li
            key={index}
            className="flex items-center gap-3 rounded-xl bg-card p-3 text-card-foreground shadow-card ring-1 ring-foreground/10"
          >
            <div className="size-8 animate-pulse rounded-full bg-muted" />
            <div className="flex flex-1 flex-col gap-1.5">
              <div className="h-4 w-2/3 animate-pulse rounded bg-muted" />
              <div className="h-3 w-1/3 animate-pulse rounded bg-muted" />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
