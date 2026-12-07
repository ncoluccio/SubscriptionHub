"use client";

import { Loader2 } from "lucide-react";
import type { ReactNode, RefObject } from "react";

import { FormAlert } from "@/components/shared/form-alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: ReactNode;
  /** Texto del botón que confirma la acción (p. ej. "Eliminar"). */
  confirmLabel: string;
  /** Texto del botón mientras la acción está en curso (p. ej. "Eliminando…"). */
  pendingLabel: string;
  pending: boolean;
  /** Error de la última confirmación (se anuncia con `role="alert"`). */
  error?: string | null;
  /** Texto del botón que cierra sin hacer nada (por defecto "Cancelar", o "Cerrar" si no se puede confirmar). */
  cancelLabel?: string;
  /** Estilo del botón de confirmación: destructivo (por defecto) o principal. */
  confirmVariant?: "destructive" | "default";
  /** `false` si la acción no está permitida: solo se ofrece cerrar el diálogo. */
  canConfirm?: boolean;
  onConfirm: () => void;
  /** Elemento que recibe el foco al cerrarse (por defecto, el que lo tenía al abrirse). */
  finalFocus?: RefObject<HTMLElement | null>;
  children?: ReactNode;
}

/**
 * Diálogo de confirmación reutilizable para acciones destructivas (eliminar categorías,
 * suscripciones o pagos). Accesible (`alertdialog` con título y descripción), el foco
 * inicial va al botón de cancelar, se cierra con Escape y devuelve el foco. Mientras la
 * acción está en curso no se puede cerrar ni confirmar otra vez (sin envíos duplicados).
 */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  pendingLabel,
  pending,
  error,
  canConfirm = true,
  cancelLabel,
  confirmVariant = "destructive",
  onConfirm,
  finalFocus,
  children,
}: ConfirmDialogProps) {
  return (
    <AlertDialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (pending && !nextOpen) return;
        onOpenChange(nextOpen);
      }}
    >
      <AlertDialogContent finalFocus={finalFocus}>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        {children}
        {error ? <FormAlert variant="error" message={error} /> : null}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>
            {cancelLabel ?? (canConfirm ? "Cancelar" : "Cerrar")}
          </AlertDialogCancel>
          {canConfirm ? (
            <AlertDialogAction variant={confirmVariant} disabled={pending} onClick={onConfirm}>
              {pending ? (
                <>
                  <Loader2 aria-hidden="true" className="animate-spin" />
                  <span>{pendingLabel}</span>
                </>
              ) : (
                confirmLabel
              )}
            </AlertDialogAction>
          ) : null}
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
