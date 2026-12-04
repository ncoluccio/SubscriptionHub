import { Compass } from "lucide-react";
import Link from "next/link";

import { Brand } from "@/components/layout/brand";
import { buttonVariants } from "@/components/ui/button";

/**
 * 404 global (rutas inexistentes, con o sin sesión): identidad de la app, explicación y una
 * salida segura. «Ir al inicio» lleva a `/`, que redirige al dashboard o a `/login` según la
 * sesión. Next añade `noindex` y responde HTTP 404. No muestra la ruta pedida ni datos.
 */
export default function NotFound() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-8 px-4 py-16 text-center">
      <Link href="/" className="rounded-md text-lg outline-none focus-visible:ring-3 focus-visible:ring-ring">
        <Brand />
      </Link>
      <div className="flex max-w-md flex-col items-center gap-3">
        <span className="flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary">
          <Compass aria-hidden="true" className="size-6" />
        </span>
        <h1 className="text-2xl font-semibold tracking-tight">404 · Página no encontrada</h1>
        <p className="text-sm text-muted-foreground">
          La dirección no existe o ha cambiado. Comprueba el enlace o vuelve al inicio.
        </p>
      </div>
      <Link href="/" className={buttonVariants()}>
        Ir al inicio
      </Link>
    </main>
  );
}
