import { SearchX } from "lucide-react";
import Link from "next/link";

import { EmptyState } from "@/components/shared/empty-state";
import { buttonVariants } from "@/components/ui/button";

/**
 * Pago inexistente, con una id mal formada o de otra cuenta: misma respuesta en todos los
 * casos, sin revelar si existe. Por el streaming de Cache Components llega con HTTP 200 y
 * `noindex` (no 404; ARCHITECTURE §11.8 y §12).
 */
export default function PaymentNotFound() {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <h1 className="text-2xl font-semibold tracking-tight">Pago no encontrado</h1>
      <EmptyState
        icon={SearchX}
        title="No se encontró el pago"
        description="No existe o no tienes acceso a él."
        action={
          <Link href="/payments" className={buttonVariants({ variant: "outline" })}>
            Volver al historial de pagos
          </Link>
        }
      />
    </div>
  );
}
