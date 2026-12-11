"use client";

import { Loader2 } from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface SubmitButtonProps {
  pending: boolean;
  /** `false` hasta que el formulario está hidratado (botón desactivado). */
  ready?: boolean;
  children: ReactNode;
  pendingLabel: string;
}

/**
 * Botón de envío que se desactiva y anuncia la carga mientras hay un envío en curso.
 *
 * Hasta que React hidrata el formulario (`ready = false`) el botón también está desactivado:
 * así un envío nativo del navegador no se adelanta a la validación en el cliente ni a
 * `onSubmit` (ARCHITECTURE §4.8). Pero en ese caso conserva su aspecto normal
 * (`disabled:opacity-100`, sin el atenuado): si se atenuara, al hidratar pasaría de atenuado a
 * normal con la transición de opacidad del botón, y una auditoría de accesibilidad lanzada en
 * ese instante mediría un contraste insuficiente (mismo problema que «Probar demo» en la CI
 * del PR #46). Solo un envío en curso (`pending`) muestra el botón atenuado.
 */
export function SubmitButton({ pending, ready = true, children, pendingLabel }: SubmitButtonProps) {
  return (
    <Button
      type="submit"
      size="lg"
      className={cn("w-full", !ready && !pending && "disabled:opacity-100")}
      disabled={pending || !ready}
    >
      {pending ? (
        <>
          <Loader2 aria-hidden="true" className="animate-spin" />
          <span>{pendingLabel}</span>
        </>
      ) : (
        children
      )}
    </Button>
  );
}
