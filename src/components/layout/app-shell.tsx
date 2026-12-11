import Link from "next/link";
import type { ReactNode } from "react";

import { Brand, BrandMark } from "./brand";
import { CurrentSection, MainNav } from "./main-nav";
import { MobileNav } from "./mobile-nav";
import { ThemeToggle } from "./theme-toggle";

interface AppShellProps {
  /** Nombre visible del usuario verificado en el servidor: su email o «Usuario demo» (etapa 12). */
  userLabel: string;
  /** Menú de usuario de la cabecera. */
  userMenu: ReactNode;
  /** Acción de cierre de sesión (barra lateral y menú móvil). */
  logout: ReactNode;
  /** Aviso bajo la cabecera (modo demo, etapa 12) o `null`. */
  notice?: ReactNode;
  children: ReactNode;
}

/**
 * Estructura de las páginas autenticadas: barra lateral fija en escritorio (marca,
 * navegación con la sección activa y cierre de sesión), cabecera con la sección actual, el
 * selector de tema, el email (o «Usuario demo») y el menú de usuario, el aviso de modo demo si
 * la sesión es anónima (etapa 12) y menú móvil accesible (panel lateral).
 * La barra lateral no es colapsable: con cuatro secciones y 16 rem de ancho no compensa la
 * complejidad (estado persistente, tooltips, foco); por debajo de `md` se usa el menú móvil.
 */
export function AppShell({ userLabel, userMenu, logout, notice = null, children }: AppShellProps) {
  return (
    <div className="flex min-h-full flex-1">
      <a
        href="#contenido"
        className="sr-only z-50 rounded-md bg-background px-3 py-2 focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Saltar al contenido
      </a>
      <aside className="hidden w-64 shrink-0 border-r border-sidebar-border bg-sidebar text-sidebar-foreground md:block">
        {/* El fondo ocupa todo el alto de la página; el contenido queda fijo al desplazarse. */}
        <div className="sticky top-0 flex h-dvh flex-col">
          <div className="flex h-16 items-center px-5">
            <Link href="/dashboard" className="rounded-md outline-none focus-visible:ring-3 focus-visible:ring-ring">
              <Brand />
            </Link>
          </div>
          <nav aria-label="Navegación principal" className="flex-1 overflow-y-auto px-3 py-4">
            <MainNav />
          </nav>
          <div className="border-t border-sidebar-border p-4">{logout}</div>
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-40 flex h-16 items-center gap-2 border-b bg-background/90 px-4 backdrop-blur supports-backdrop-filter:bg-background/75 sm:px-6 lg:px-8">
          <MobileNav footer={logout} />
          <BrandMark className="size-6 md:hidden" />
          <CurrentSection className="min-w-0" />
          <div className="ml-auto flex min-w-0 items-center gap-1 sm:gap-2">
            <ThemeToggle />
            <span className="hidden max-w-56 truncate text-sm text-muted-foreground lg:inline" title={userLabel}>
              {userLabel}
            </span>
            {userMenu}
          </div>
        </header>
        {notice}
        <main id="contenido" tabIndex={-1} className="flex-1 px-4 py-6 outline-none sm:px-6 lg:px-8 lg:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
