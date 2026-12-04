import { cn } from "@/lib/utils";

/**
 * Símbolo de SubscriptionHub (tarjeta sobre un cuadrado índigo). SVG propio, el mismo que
 * `src/app/icon.svg` (favicon); decorativo: el nombre siempre lo acompaña o lo sustituye.
 */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 32 32" className={cn("size-7 shrink-0", className)} focusable="false">
      <rect width="32" height="32" rx="8" className="fill-primary" />
      <rect
        x="6.5"
        y="9"
        width="19"
        height="14"
        rx="3"
        fill="none"
        strokeWidth="2"
        className="stroke-primary-foreground"
      />
      <path d="M6.5 14h19" strokeWidth="2" className="stroke-primary-foreground" />
      <path d="M17 19.5h5" strokeWidth="2" strokeLinecap="round" className="stroke-primary-foreground" />
    </svg>
  );
}

/** Marca completa: símbolo y nombre del producto. */
export function Brand({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2 font-semibold tracking-tight", className)}>
      <BrandMark />
      <span>
        Subscription<span className="text-primary">Hub</span>
      </span>
    </span>
  );
}
