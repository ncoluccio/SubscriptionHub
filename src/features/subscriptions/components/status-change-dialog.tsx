"use client";

import { useId, useState, useTransition, type RefObject } from "react";

import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { proposeNextBillingDate, type SubscriptionStatus } from "@/lib/domain/billing";
import { formatDate, todayInMadrid, type IsoDate } from "@/lib/domain/dates";
import { callAction } from "@/lib/call-action";

import { changeSubscriptionStatus, type SubscriptionMutationData } from "../actions";
import { needsRenewalReview } from "../status";
import type { SubscriptionItem } from "../types";

export interface StatusChangeTarget {
  subscription: SubscriptionItem;
  next: SubscriptionStatus;
}

interface StatusChangeDialogProps {
  /** Suscripción y estado de destino (`null` = diálogo cerrado). */
  target: StatusChangeTarget | null;
  onOpenChange: (open: boolean) => void;
  onSuccess?: (result: SubscriptionMutationData) => void;
  finalFocus?: RefObject<HTMLElement | null>;
  /**
   * Solo confirmación (formulario de edición): en lugar de llamar a
   * `changeSubscriptionStatus`, entrega la próxima renovación elegida (la propuesta o la
   * indicada si se mantiene) y quien abre el diálogo guarda los cambios.
   */
  onConfirmChoice?: (nextBillingDate: IsoDate) => void;
}

const TITLES: Record<SubscriptionStatus, string> = {
  active: "Reactivar suscripción",
  paused: "Pausar suscripción",
  cancelled: "Cancelar suscripción",
};

const CONFIRM_LABELS: Record<SubscriptionStatus, { label: string; pending: string }> = {
  active: { label: "Reactivar", pending: "Reactivando…" },
  paused: { label: "Pausar", pending: "Pausando…" },
  cancelled: { label: "Cancelar suscripción", pending: "Cancelando…" },
};

/**
 * Confirmación de un cambio de estado (pausar, cancelar, reactivar). Al reactivar una
 * suscripción cuya próxima renovación almacenada ya ha pasado, pide elegir entre
 * actualizarla a la primera fecha del calendario a partir de hoy o mantenerla (vencida).
 * No se generan pagos.
 */
export function StatusChangeDialog({
  target,
  onOpenChange,
  onSuccess,
  finalFocus,
  onConfirmChoice,
}: StatusChangeDialogProps) {
  const id = useId();
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [lastTarget, setLastTarget] = useState<StatusChangeTarget | null>(null);
  const [keepStoredDate, setKeepStoredDate] = useState(false);
  // "Hoy" (Europe/Madrid) se fija al abrir el diálogo, nunca durante el renderizado en el servidor.
  const [today, setToday] = useState("");

  // Conserva los datos mientras se anima el cierre y reinicia el estado en cada apertura.
  if (target !== null && target !== lastTarget) {
    setLastTarget(target);
    setError(null);
    setKeepStoredDate(false);
    setToday(todayInMadrid());
  }
  const shown = target ?? lastTarget;
  if (!shown || today === "") return null;

  const { subscription, next } = shown;
  const review = needsRenewalReview(subscription.status, next, subscription.nextBillingDate, today);
  const proposed = review ? proposeNextBillingDate(subscription.startDate, subscription.billingCycle, today) : null;
  const resultingDate = proposed && !keepStoredDate ? proposed : subscription.nextBillingDate;

  function confirm() {
    if (!shown || isPending) return;
    if (onConfirmChoice) {
      onConfirmChoice(resultingDate);
      return;
    }
    setError(null);
    startTransition(async () => {
      const response = await callAction(() =>
        changeSubscriptionStatus({
          id: shown.subscription.id,
          status: shown.next,
          nextBillingDate: proposed && !keepStoredDate ? proposed : "",
        }),
      );
      if (response.ok) onSuccess?.(response.data);
      else setError(response.error);
    });
  }

  let description: string;
  if (next === "paused") {
    description = `¿Pausar «${subscription.name}»? Dejará de contar en los totales y no mostrará próxima renovación hasta que la reactives.`;
  } else if (next === "cancelled") {
    description = `¿Cancelar «${subscription.name}»? Se guardará la fecha de cancelación y dejará de contar en los totales. Podrás reactivarla más adelante.`;
  } else if (review) {
    description = `La próxima renovación de «${subscription.name}» (${formatDate(subscription.nextBillingDate)}) ya ha pasado. Elige la fecha con la que se reactiva. No se registra ningún pago.`;
  } else {
    description = `¿Reactivar «${subscription.name}»? Volverá a contar en los totales. Próxima renovación: ${formatDate(subscription.nextBillingDate)}.`;
  }

  return (
    <ConfirmDialog
      open={target !== null}
      onOpenChange={(open) => {
        if (!open) setError(null);
        onOpenChange(open);
      }}
      title={TITLES[next]}
      description={description}
      confirmLabel={CONFIRM_LABELS[next].label}
      pendingLabel={CONFIRM_LABELS[next].pending}
      confirmVariant={next === "cancelled" ? "destructive" : "default"}
      cancelLabel="Volver"
      pending={isPending}
      error={error}
      onConfirm={confirm}
      finalFocus={finalFocus}
    >
      {review && proposed ? (
        <fieldset className="flex flex-col gap-2 text-sm" disabled={isPending}>
          <legend className="mb-2 font-medium">Próxima renovación al reactivar</legend>
          <label className="flex items-start gap-2">
            <input
              type="radio"
              name={`${id}-renewal`}
              checked={!keepStoredDate}
              onChange={() => setKeepStoredDate(false)}
              className="mt-1"
            />
            <span>Actualizar a {formatDate(proposed)} (primera renovación a partir de hoy)</span>
          </label>
          <label className="flex items-start gap-2">
            <input
              type="radio"
              name={`${id}-renewal`}
              checked={keepStoredDate}
              onChange={() => setKeepStoredDate(true)}
              className="mt-1"
            />
            <span>Mantener {formatDate(subscription.nextBillingDate)} (vencida)</span>
          </label>
          <p className="text-muted-foreground">Se reactivará con la renovación del {formatDate(resultingDate)}.</p>
        </fieldset>
      ) : null}
    </ConfirmDialog>
  );
}
