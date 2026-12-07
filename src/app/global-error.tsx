"use client";

import "./globals.css";

/**
 * Último recurso si falla el propio layout raíz: sustituye a todo el documento, así que
 * declara `<html>` y `<body>` y no depende del proveedor de tema (se muestra en claro). Sin
 * la traza ni el texto del error. «Reintentar» vuelve a renderizar la aplicación.
 */
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="es">
      <body className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-background px-4 text-center font-sans text-foreground">
        <title>Error · SubscriptionHub</title>
        <h1 className="text-2xl font-semibold tracking-tight">Algo no ha ido bien</h1>
        <p role="alert" className="max-w-md text-sm text-muted-foreground">
          SubscriptionHub no se pudo cargar. Inténtalo de nuevo en unos instantes.
        </p>
        <button
          type="button"
          onClick={() => reset()}
          className="h-9 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring"
        >
          Reintentar
        </button>
      </body>
    </html>
  );
}
