"use client";

import { useState, type ReactNode, type RefObject } from "react";

import { RegisterPaymentDialog } from "@/features/payments/components/register-payment-dialog";
import type { SubscriptionStatus } from "@/lib/domain/billing";
import type { IsoDate } from "@/lib/domain/dates";

import type { SubscriptionMutationData } from "../actions";
import { rememberLatest, resolveLatest, type LatestSubscriptions } from "../latest";
import type { CategoryOption, SubscriptionItem } from "../types";

import { DeleteSubscriptionDialog } from "./delete-subscription-dialog";
import { StatusChangeDialog, type StatusChangeTarget } from "./status-change-dialog";
import { SubscriptionFormDialog } from "./subscription-form-dialog";

interface UseSubscriptionDialogsOptions {
  categories: readonly CategoryOption[];
  /** Mensaje de éxito de la operación, con la respuesta real de la Server Action (toast). */
  onMessage: (message: string) => void;
  /** Desde el detalle: tras eliminar, el servidor redirige al listado. */
  returnToListOnDelete?: boolean;
  /** Elemento que recibe el foco tras eliminar (la tarjeta desaparece). */
  afterDeleteFocus?: RefObject<HTMLElement | null>;
  /** Hoy en Europe/Madrid calculado en el servidor (diálogo «Registrar pago», H6 etapa 6). */
  today: IsoDate;
}

export interface SubscriptionDialogs {
  openCreate: () => void;
  openEdit: (subscription: SubscriptionItem) => void;
  openStatus: (subscription: SubscriptionItem, next: SubscriptionStatus) => void;
  openDelete: (subscription: SubscriptionItem) => void;
  /** «Registrar pago» de una suscripción activa (etapa 6). */
  openPayment: (subscription: SubscriptionItem) => void;
  /** Diálogos (formulario, cambio de estado, eliminación, pago) que hay que renderizar. */
  dialogs: ReactNode;
}

/**
 * Estado y diálogos compartidos por el listado y el detalle: crear/editar (formulario),
 * pausar/cancelar/reactivar, eliminar y, desde la etapa 6, «Registrar pago» (diálogo del
 * módulo de pagos, ARCHITECTURE §12.7). Tras cada operación, la Server Action revalida la
 * ruta y el servidor envía la página actualizada en la misma respuesta.
 */
export function useSubscriptionDialogs({
  categories,
  onMessage,
  returnToListOnDelete = false,
  afterDeleteFocus,
  today,
}: UseSubscriptionDialogsOptions): SubscriptionDialogs {
  const [formOpen, setFormOpen] = useState(false);
  // Suscripción que se edita (undefined = crear). Se conserva al cerrar para la animación.
  const [editing, setEditing] = useState<SubscriptionItem | undefined>(undefined);
  const [statusTarget, setStatusTarget] = useState<StatusChangeTarget | null>(null);
  const [deleting, setDeleting] = useState<SubscriptionItem | null>(null);
  const [focusAfterDelete, setFocusAfterDelete] = useState(false);
  // Suscripción cuyo pago se registra (se conserva al cerrar para la animación).
  const [paying, setPaying] = useState<SubscriptionItem | null>(null);
  const [paymentOpen, setPaymentOpen] = useState(false);
  // Última versión devuelta por las acciones (H1 etapa 10): los diálogos se abren con ella
  // mientras la página revalidada no traiga una igual o posterior (ver ../latest.ts).
  const [latest, setLatest] = useState<LatestSubscriptions>(() => new Map());

  function remember(item: SubscriptionItem | undefined) {
    if (item) setLatest((known) => rememberLatest(known, item));
  }

  function onSuccess(result: SubscriptionMutationData) {
    remember(result.latest);
    onMessage(result.message);
    setFormOpen(false);
    setStatusTarget(null);
  }

  return {
    openCreate() {
      setFocusAfterDelete(false);
      setEditing(undefined);
      setFormOpen(true);
    },
    openEdit(subscription) {
      setFocusAfterDelete(false);
      setEditing(resolveLatest(latest, subscription));
      setFormOpen(true);
    },
    openStatus(subscription, next) {
      setFocusAfterDelete(false);
      setStatusTarget({ subscription: resolveLatest(latest, subscription), next });
    },
    openDelete(subscription) {
      setFocusAfterDelete(false);
      setDeleting(resolveLatest(latest, subscription));
    },
    openPayment(subscription) {
      setFocusAfterDelete(false);
      setPaying(resolveLatest(latest, subscription));
      setPaymentOpen(true);
    },
    dialogs: (
      <>
        <SubscriptionFormDialog
          open={formOpen}
          onOpenChange={setFormOpen}
          subscription={editing}
          categories={categories}
          onSuccess={onSuccess}
        />
        <StatusChangeDialog
          target={statusTarget}
          onOpenChange={(open) => {
            if (!open) setStatusTarget(null);
          }}
          onSuccess={onSuccess}
        />
        <DeleteSubscriptionDialog
          subscription={deleting}
          returnToList={returnToListOnDelete}
          onOpenChange={(open) => {
            if (!open) setDeleting(null);
          }}
          onSuccess={(result, outcome) => {
            remember(result.latest);
            onMessage(result.message);
            // Eliminada: la tarjeta desaparece y el foco va al elemento indicado.
            setFocusAfterDelete(outcome === "deleted");
            setDeleting(null);
          }}
          finalFocus={focusAfterDelete ? afterDeleteFocus : undefined}
        />
        {paying ? (
          <RegisterPaymentDialog
            open={paymentOpen}
            onOpenChange={setPaymentOpen}
            subscriptions={[paying]}
            subscriptionId={paying.id}
            today={today}
            onSuccess={(result) => {
              remember(result.subscription);
              onMessage(result.message);
              setPaymentOpen(false);
            }}
          />
        ) : null}
      </>
    ),
  };
}
