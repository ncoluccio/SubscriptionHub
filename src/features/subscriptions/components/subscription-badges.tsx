import { AlarmClock, CalendarCheck, CalendarClock, CalendarX, CirclePause, CirclePlay, CircleX } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import type { RenewalIndicator, SubscriptionStatus } from "@/lib/domain/billing";

import { RENEWAL_INDICATOR_LABELS, STATUS_LABELS } from "../labels";

const STATUS_STYLES: Record<SubscriptionStatus, string> = {
  active: "bg-success/15 text-success-foreground",
  paused: "bg-warning/15 text-warning-foreground",
  cancelled: "bg-muted text-muted-foreground",
};

const STATUS_ICONS = { active: CirclePlay, paused: CirclePause, cancelled: CircleX } as const;

/** Estado de la suscripción: texto (Activa, Pausada, Cancelada) además de color e icono. */
export function StatusBadge({ status }: { status: SubscriptionStatus }) {
  const Icon = STATUS_ICONS[status];
  return (
    <Badge className={STATUS_STYLES[status]}>
      <Icon aria-hidden="true" />
      {STATUS_LABELS[status]}
    </Badge>
  );
}

const INDICATOR_STYLES: Record<RenewalIndicator, string> = {
  overdue: "border-transparent bg-destructive/15 text-destructive-foreground",
  today: "border-transparent bg-warning/15 text-warning-foreground",
  soon: "border-transparent bg-info/15 text-info-foreground",
  upcoming: "border-border text-muted-foreground",
};

const INDICATOR_ICONS = {
  overdue: CalendarX,
  today: AlarmClock,
  soon: CalendarClock,
  upcoming: CalendarCheck,
} as const;

/** Indicador de la próxima renovación (Vencida, Hoy, Próxima, Futura), con texto además de color. */
export function RenewalBadge({ indicator }: { indicator: RenewalIndicator }) {
  const Icon = INDICATOR_ICONS[indicator];
  return (
    <Badge variant="outline" className={INDICATOR_STYLES[indicator]}>
      <Icon aria-hidden="true" />
      {RENEWAL_INDICATOR_LABELS[indicator]}
    </Badge>
  );
}
