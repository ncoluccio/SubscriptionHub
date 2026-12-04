"use client";

import { Ban, Loader2 } from "lucide-react";
import { useState, useTransition, type RefObject } from "react";

import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { Button } from "@/components/ui/button";
import { callAction } from "@/lib/call-action";

import { changeSubscriptionStatus, deleteSubscription, type SubscriptionMutationData } from "../actions";
import type { SubscriptionItem } from "../types";

interface DeleteSubscriptionDialogProps {
  /** Suscripción que se quiere eliminar (`null` = diálogo cerrado). */
  subscription: SubscriptionItem | null;
  onOpenChange: (open: boolean) => void;
  /** `deleted` si se eliminó; `cancelled` si se canceló en su lugar (tenía pagos). */
  onSuccess: (result: SubscriptionMutationData, outcome: "deleted" | "cancelled") => void;
  /** Desde el detalle: tras eliminar, el servidor redirige al listado. */
  returnToList?: boolean;
  finalFocus?: RefObject<HTMLElement | null>;
}

function formatPaymentCount(count: number): string {
  return count === 1 ? "1 pago registrado" : `${count} pagos registrados`;
}

/**
 * Confirmación de borrado con el nombre y sus consecuencias (RF-03.5). Una suscripción con
 * pagos no se puede eliminar (D3): se explica y se ofrece cancelarla directamente. Si se
 * registra un pago entre la carga y la confirmación, el servidor (o la FK de la BD) lo
 * rechaza y se muestra lo mismo.
 */
export function DeleteSubscriptionDialog({
  subscription,
  onOpenChange,
  onSuccess,
  returnToList = false,
  finalFocus,
}: DeleteSubscriptionDialogProps) {
  const [error, setError] = useState<string | null>(null);
  const [blockedByPayments, setBlockedByPayments] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [lastSubscription, setLastSubscription] = useState(subscription);

  // Conserva los datos mientras se anima el cierre y reinicia el estado en cada apertura.
  if (subscription !== null && subscription !== lastSubscription) {
    setLastSubscription(subscription);
    setError(null);
    setBlockedByPayments(false);
  }
  const shown = subscription ?? lastSubscription;
  if (!shown) return null;

  const hasPayments = shown.paymentCount > 0 || blockedByPayments;
  const canCancelInstead = hasPayments && shown.status !== "cancelled";

  function confirm() {
    if (!shown || isPending) return;
    setError(null);
    startTransition(async () => {
      // Desde el detalle, la acción redirige al listado: `callAction` vuelve a lanzar el redirect.
      const response = await callAction(() => deleteSubscription({ id: shown.id, returnToList }));
      // Con `returnToList`, el servidor redirige al listado y no hay respuesta que tratar.
      if (!response) return;
      if (response.ok) {
        onSuccess(response.data, "deleted");
        return;
      }
      if (response.reason === "has-payments") setBlockedByPayments(true);
      else setError(response.error);
    });
  }

  function cancelInstead() {
    if (!shown || isPending) return;
    setError(null);
    startTransition(async () => {
      const response = await callAction(() =>
        changeSubscriptionStatus({ id: shown.id, status: "cancelled", nextBillingDate: "" }),
      );
      if (response.ok) onSuccess(response.data, "cancelled");
      else setError(response.error);
    });
  }

  return (
    <ConfirmDialog
      open={subscription !== null}
      onOpenChange={(open) => {
        if (!open) setError(null);
        onOpenChange(open);
      }}
      title="Eliminar suscripción"
      description={
        hasPayments ? (
          <>
            No se puede eliminar «{shown.name}» porque tiene{" "}
            {shown.paymentCount > 0 ? formatPaymentCount(shown.paymentCount) : "pagos registrados"}: su historial no se
            pierde por accidente.
            {canCancelInstead ? " Puedes cancelarla para que deje de contar en los totales." : ""}
          </>
        ) : (
          <>
            ¿Seguro que quieres eliminar «{shown.name}»? Se borrará de forma permanente y dejará de contar en los
            totales. Esta acción no se puede deshacer.
          </>
        )
      }
      confirmLabel="Eliminar"
      pendingLabel="Eliminando…"
      pending={isPending}
      error={error}
      canConfirm={!hasPayments}
      onConfirm={confirm}
      finalFocus={finalFocus}
    >
      {canCancelInstead ? (
        <Button type="button" variant="outline" disabled={isPending} onClick={cancelInstead} className="self-start">
          {isPending ? <Loader2 aria-hidden="true" className="animate-spin" /> : <Ban aria-hidden="true" />}
          Cancelar la suscripción
        </Button>
      ) : null}
    </ConfirmDialog>
  );
}
