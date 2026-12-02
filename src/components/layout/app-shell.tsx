import { WalletCards } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { MainNav } from "./main-nav";
import { MobileNav } from "./mobile-nav";

interface AppShellProps {
  /** Email del usuario autenticado (ya verificado en el servidor). */
  email: string;
  /** Menú de usuario de la cabecera. */
  userMenu: ReactNode;
  /** Acción de cierre de sesión (barra lateral y menú móvil). */
  logout: ReactNode;
  children: ReactNode;
}

/**
 * Estructura reutilizable de las páginas autenticadas: barra lateral (escritorio),
 * cabecera con la app, el email y el menú de usuario, y menú móvil accesible.
 */
export function AppShell({ email, userMenu, logout, children }: AppShellProps) {
  return (
    <div className="flex min-h-full flex-1">
      <a
        href="#contenido"
        className="sr-only z-50 rounded-md bg-background px-3 py-2 focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Saltar al contenido
      </a>
      <aside className="hidden w-64 shrink-0 flex-col border-r bg-sidebar text-sidebar-foreground md:flex">
        <div className="flex h-14 items-center border-b px-5">
          <Link href="/dashboard" className="flex items-center gap-2 font-semibold tracking-tight">
            <WalletCards aria-hidden="true" className="size-5 text-primary" />
            SubscriptionHub
          </Link>
        </div>
        <nav aria-label="Navegación principal" className="flex-1 px-3 py-4">
          <MainNav />
        </nav>
        <div className="border-t p-4">{logout}</div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-40 flex h-14 items-center gap-2 border-b bg-background/95 px-4 backdrop-blur supports-backdrop-filter:bg-background/80 sm:px-6">
          <MobileNav footer={logout} />
          <span className="font-semibold tracking-tight md:hidden">SubscriptionHub</span>
          <div className="ml-auto flex min-w-0 items-center gap-2">
            <span className="hidden truncate text-sm text-muted-foreground sm:inline">{email}</span>
            {userMenu}
          </div>
        </header>
        <main id="contenido" tabIndex={-1} className="flex-1 px-4 py-6 outline-none sm:px-6 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}
