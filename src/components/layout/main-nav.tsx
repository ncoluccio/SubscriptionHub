"use client";

import { CreditCard, LayoutDashboard, ReceiptText, Tags, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "@/lib/utils";

interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
}

/** Secciones de la aplicación autenticada. */
export const NAV_ITEMS: readonly NavItem[] = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/subscriptions", label: "Suscripciones", icon: CreditCard },
  { href: "/categories", label: "Categorías", icon: Tags },
  { href: "/payments", label: "Historial de pagos", icon: ReceiptText },
];

function isActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** Navegación principal (barra lateral y menú móvil); marca la sección actual con `aria-current`. */
export function MainNav({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();

  return (
    <ul className="flex flex-col gap-1">
      {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
        const active = isActive(pathname, href);
        return (
          <li key={href}>
            <Link
              href={href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={cn(
                "relative flex min-h-10 items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground transition-colors outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring",
                active &&
                  "bg-sidebar-accent text-sidebar-accent-foreground before:absolute before:inset-y-2 before:left-0 before:w-1 before:rounded-full before:bg-primary hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
              )}
            >
              <Icon aria-hidden="true" className={cn("size-4 shrink-0", active && "text-primary")} />
              {label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * Nombre de la sección actual para la cabecera (no es un encabezado: el `h1` está en cada
 * página). Las rutas de detalle muestran su sección (p. ej. `/subscriptions/…`).
 */
export function CurrentSection({ className }: { className?: string }) {
  const pathname = usePathname();
  const current = NAV_ITEMS.find(({ href }) => isActive(pathname, href));
  if (!current) return null;
  return <span className={cn("truncate text-sm font-semibold", className)}>{current.label}</span>;
}
