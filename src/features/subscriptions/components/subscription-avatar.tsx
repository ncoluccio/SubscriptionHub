import { cn } from "@/lib/utils";

import { subscriptionInitials } from "../labels";

interface SubscriptionAvatarProps {
  name: string;
  /** Color de la categoría (o el gris de «Sin categoría»). */
  color: string;
  className?: string;
}

/**
 * Icono de una suscripción: sus iniciales sobre un fondo suave del color de su categoría,
 * con el borde en ese color. Sin logotipos ni servicios externos. Decorativo
 * (`aria-hidden`): el nombre y la categoría siempre aparecen en texto al lado, así que la
 * información nunca depende solo del color.
 */
export function SubscriptionAvatar({ name, color, className }: SubscriptionAvatarProps) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex size-10 shrink-0 items-center justify-center rounded-lg border-2 text-sm font-semibold text-foreground select-none",
        className,
      )}
      style={{ borderColor: color, backgroundColor: `color-mix(in srgb, ${color} 16%, transparent)` }}
    >
      {subscriptionInitials(name)}
    </span>
  );
}
