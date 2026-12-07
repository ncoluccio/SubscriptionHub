"use client";

import { RotateCcw, TriangleAlert } from "lucide-react";
import Link from "next/link";

import { Button, buttonVariants } from "@/components/ui/button";

/**
 * Error inesperado al renderizar una página privada (no los errores de datos previstos, que
 * cada página muestra en su propio estado de error). Mensaje genérico, sin la traza, el texto
 * del error ni detalles de Supabase; «Reintentar» vuelve a renderizar el segmento y el enlace
 * al dashboard es una salida segura. La barra lateral y la cabecera siguen disponibles.
 */
export default function AppError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto flex w-full max-w-xl flex-col items-center gap-4 py-12 text-center">
      <span className="flex size-12 items-center justify-center rounded-full bg-destructive/10 text-destructive">
        <TriangleAlert aria-hidden="true" className="size-6" />
      </span>
      <h1 className="text-2xl font-semibold tracking-tight">Algo no ha ido bien</h1>
      <p role="alert" className="text-sm text-muted-foreground">
        No se pudo cargar esta página. Inténtalo de nuevo; si el problema continúa, vuelve más tarde.
      </p>
      <div className="flex flex-wrap justify-center gap-2">
        <Button type="button" onClick={() => reset()}>
          <RotateCcw aria-hidden="true" />
          Reintentar
        </Button>
        <Link href="/dashboard" className={buttonVariants({ variant: "outline" })}>
          Ir al dashboard
        </Link>
      </div>
    </div>
  );
}
