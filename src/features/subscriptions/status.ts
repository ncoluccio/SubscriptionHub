/**
 * Cambios de estado de una suscripción (RF-03.4, RN-07, RN-09). Módulo puro: sin React,
 * Next ni Supabase. Sin máquina de estados: se puede pasar a cualquier estado distinto del
 * actual. `cancelled_at` existe si y solo si el estado es `cancelled` (check de la BD).
 */
import { isRenewalOverdue, type SubscriptionStatus } from "@/lib/domain/billing";
import type { IsoDate } from "@/lib/domain/dates";

/** Texto de la acción que lleva a cada estado. */
export const STATUS_ACTION_LABELS: Readonly<Record<SubscriptionStatus, string>> = {
  active: "Reactivar",
  paused: "Pausar",
  cancelled: "Cancelar",
};

/** Estados a los que se puede pasar desde el actual (todos los demás), en orden fijo. */
export function getStatusTransitions(current: SubscriptionStatus): SubscriptionStatus[] {
  const order: SubscriptionStatus[] = ["active", "paused", "cancelled"];
  return order.filter((status) => status !== current);
}

/** `true` si el cambio de estado es válido (a un estado distinto del actual). */
export function canChangeStatus(current: SubscriptionStatus, next: SubscriptionStatus): boolean {
  return current !== next;
}

/**
 * Valor de `cancelled_at` tras guardar (RN-09): al cancelar, el instante actual; si ya
 * estaba cancelada, se conserva el original; en cualquier otro estado, `null`.
 */
export function resolveCancelledAt(
  next: SubscriptionStatus,
  current: { status: SubscriptionStatus; cancelledAt: string | null },
  now: Date,
): string | null {
  if (next !== "cancelled") return null;
  if (current.status === "cancelled" && current.cancelledAt) return current.cancelledAt;
  return now.toISOString();
}

/**
 * `true` si al reactivar hay que pedir al usuario que confirme o actualice la próxima
 * renovación porque la almacenada ya ha pasado (decisión 6 de la etapa 5).
 */
export function needsRenewalReview(
  current: SubscriptionStatus,
  next: SubscriptionStatus,
  nextBillingDate: IsoDate,
  today: IsoDate,
): boolean {
  return next === "active" && current !== "active" && isRenewalOverdue(nextBillingDate, today);
}

/** Mensaje de éxito de cada cambio de estado. */
export function statusChangeMessage(name: string, next: SubscriptionStatus): string {
  if (next === "active") return `Suscripción «${name}» reactivada.`;
  if (next === "paused") return `Suscripción «${name}» pausada.`;
  return `Suscripción «${name}» cancelada.`;
}
