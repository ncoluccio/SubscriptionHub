"use client";

import { Menu } from "lucide-react";
import { useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";

import { BrandMark } from "./brand";
import { MainNav } from "./main-nav";

/**
 * Menú de navegación para móvil: panel lateral modal (diálogo accesible con foco
 * atrapado, cierre con Escape y botón "Cerrar"); se cierra al elegir una sección.
 */
export function MobileNav({ footer }: { footer?: ReactNode }) {
  const [open, setOpen] = useState(false);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger
        render={<Button variant="ghost" size="icon" className="md:hidden" aria-label="Abrir menú de navegación" />}
      >
        <Menu aria-hidden="true" className="size-5" />
      </SheetTrigger>
      <SheetContent side="left" className="w-72">
        <SheetHeader>
          <SheetTitle className="flex items-center gap-2">
            <BrandMark className="size-6" />
            SubscriptionHub
          </SheetTitle>
          <SheetDescription>Navegación principal</SheetDescription>
        </SheetHeader>
        <nav aria-label="Navegación principal (móvil)" className="px-3">
          <MainNav onNavigate={() => setOpen(false)} />
        </nav>
        {footer ? <div className="mt-auto border-t p-4">{footer}</div> : null}
      </SheetContent>
    </Sheet>
  );
}
