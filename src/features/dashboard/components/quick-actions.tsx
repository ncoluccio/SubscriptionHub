"use client";

import { CreditCard, Plus, Receipt, Tags, Wallet } from "lucide-react";
import Link from "next/link";

import { Button, buttonVariants } from "@/components/ui/button";

import { DashboardSection } from "./dashboard-section";

interface QuickActionsProps {
  onCreateSubscription: () => void;
  onRegisterPayment: () => void;
}

const LINKS = [
  { href: "/subscriptions", label: "Ver suscripciones", icon: CreditCard },
  { href: "/categories", label: "Ver categorías", icon: Tags },
  { href: "/payments", label: "Ver historial de pagos", icon: Wallet },
] as const;

/**
 * Acciones rápidas: reutilizan los diálogos existentes («Nueva suscripción» de la etapa 5 y
 * «Registrar pago» de la etapa 6, con el selector de activas) y enlazan a las secciones.
 */
export function QuickActions({ onCreateSubscription, onRegisterPayment }: QuickActionsProps) {
  return (
    <DashboardSection id="dashboard-quick-actions" title="Acciones rápidas">
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <Button type="button" className="min-h-10 justify-start" onClick={onCreateSubscription}>
          <Plus aria-hidden="true" />
          Nueva suscripción
        </Button>
        <Button type="button" variant="outline" className="min-h-10 justify-start" onClick={onRegisterPayment}>
          <Receipt aria-hidden="true" />
          Registrar pago
        </Button>
        {LINKS.map(({ href, label, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            className={buttonVariants({ variant: "ghost", className: "min-h-10 justify-start" })}
          >
            <Icon aria-hidden="true" />
            {label}
          </Link>
        ))}
      </div>
    </DashboardSection>
  );
}
