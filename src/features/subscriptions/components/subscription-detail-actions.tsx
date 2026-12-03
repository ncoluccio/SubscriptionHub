"use client";

import { Ban, Pause, Pencil, Play, Receipt, Trash2 } from "lucide-react";
import { useState } from "react";

import { FormAlert } from "@/components/shared/form-alert";
import { Button } from "@/components/ui/button";
import type { SubscriptionStatus } from "@/lib/domain/billing";
import type { IsoDate } from "@/lib/domain/dates";

import { STATUS_ACTION_LABELS, getStatusTransitions } from "../status";
import type { CategoryOption, SubscriptionItem } from "../types";

import { useSubscriptionDialogs } from "./use-subscription-dialogs";

const STATUS_ICONS: Record<SubscriptionStatus, typeof Play> = { active: Play, paused: Pause, cancelled: Ban };

interface SubscriptionDetailActionsProps {
  subscription: SubscriptionItem;
  categories: CategoryOption[];
  /** Hoy en Europe/Madrid calculado en el servidor (diálogo «Registrar pago»). */
  today: IsoDate;
}

/**
 * Acciones del detalle: registrar pago (solo activas), editar, cambiar de estado y
 * eliminar, con los mismos diálogos que el listado. Tras eliminar, el servidor redirige al
 * listado.
 */
export function SubscriptionDetailActions({ subscription, categories, today }: SubscriptionDetailActionsProps) {
  const [message, setMessage] = useState<string | null>(null);
  const dialogs = useSubscriptionDialogs({
    categories,
    onMessage: setMessage,
    onOpen: () => setMessage(null),
    returnToListOnDelete: true,
    today,
  });

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        {subscription.status === "active" ? (
          <Button onClick={() => dialogs.openPayment(subscription)}>
            <Receipt aria-hidden="true" />
            Registrar pago
          </Button>
        ) : null}
        <Button variant="outline" onClick={() => dialogs.openEdit(subscription)}>
          <Pencil aria-hidden="true" />
          Editar
        </Button>
        {getStatusTransitions(subscription.status).map((next) => {
          const Icon = STATUS_ICONS[next];
          return (
            <Button key={next} variant="outline" onClick={() => dialogs.openStatus(subscription, next)}>
              <Icon aria-hidden="true" />
              {STATUS_ACTION_LABELS[next]}
            </Button>
          );
        })}
        <Button variant="destructive" onClick={() => dialogs.openDelete(subscription)}>
          <Trash2 aria-hidden="true" />
          Eliminar
        </Button>
      </div>
      <div aria-live="polite" aria-atomic="true">
        {message ? <FormAlert variant="success" message={message} /> : null}
      </div>
      {dialogs.dialogs}
    </div>
  );
}
