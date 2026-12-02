"use client";

import { Loader2 } from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";

interface SubmitButtonProps {
  pending: boolean;
  /** `false` hasta que el formulario está hidratado (botón desactivado). */
  ready?: boolean;
  children: ReactNode;
  pendingLabel: string;
}

/** Botón de envío que se desactiva y anuncia la carga mientras hay un envío en curso. */
export function SubmitButton({ pending, ready = true, children, pendingLabel }: SubmitButtonProps) {
  return (
    <Button type="submit" size="lg" className="w-full" disabled={pending || !ready}>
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
