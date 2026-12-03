"use client";

import { Ban, Eye, History, MoreHorizontal, Pause, Pencil, Play, Receipt, Trash2 } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { SubscriptionStatus } from "@/lib/domain/billing";

import { subscriptionPath } from "../filters";
import { STATUS_ACTION_LABELS, getStatusTransitions } from "../status";
import type { SubscriptionItem } from "../types";

import type { SubscriptionDialogs } from "./use-subscription-dialogs";

const STATUS_ICONS: Record<SubscriptionStatus, typeof Play> = { active: Play, paused: Pause, cancelled: Ban };

interface SubscriptionActionsMenuProps {
  subscription: SubscriptionItem;
  dialogs: SubscriptionDialogs;
}

/**
 * Menú de acciones de una suscripción del listado: ver, historial de pagos, registrar pago
 * (solo activas), editar, cambiar estado y eliminar.
 */
export function SubscriptionActionsMenu({ subscription, dialogs }: SubscriptionActionsMenuProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<Button variant="ghost" size="icon" aria-label={`Acciones de ${subscription.name}`} />}
      >
        <MoreHorizontal aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuItem render={<Link href={subscriptionPath(subscription.id)} />}>
          <Eye aria-hidden="true" />
          Ver detalle
        </DropdownMenuItem>
        <DropdownMenuItem render={<Link href={`${subscriptionPath(subscription.id)}#historial`} />}>
          <History aria-hidden="true" />
          Ver historial
        </DropdownMenuItem>
        {subscription.status === "active" ? (
          <DropdownMenuItem onClick={() => dialogs.openPayment(subscription)}>
            <Receipt aria-hidden="true" />
            Registrar pago
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuItem onClick={() => dialogs.openEdit(subscription)}>
          <Pencil aria-hidden="true" />
          Editar
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        {getStatusTransitions(subscription.status).map((next) => {
          const Icon = STATUS_ICONS[next];
          return (
            <DropdownMenuItem key={next} onClick={() => dialogs.openStatus(subscription, next)}>
              <Icon aria-hidden="true" />
              {STATUS_ACTION_LABELS[next]}
            </DropdownMenuItem>
          );
        })}
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" onClick={() => dialogs.openDelete(subscription)}>
          <Trash2 aria-hidden="true" />
          Eliminar
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
