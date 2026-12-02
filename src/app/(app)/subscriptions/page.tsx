import type { Metadata } from "next";

import { PlaceholderPage } from "@/components/shared/placeholder-page";
import { requireUser } from "@/features/auth/session";

export const metadata: Metadata = { title: "Suscripciones · SubscriptionHub" };

/** Ruta bloqueante: verifica la sesión antes de renderizar (ver dashboard/page.tsx, issue #9). */
export const instant = false;

export default async function SubscriptionsPage() {
  // Verificación en el servidor también en la página (el layout y el proxy no son la única barrera).
  await requireUser("/subscriptions");

  return (
    <PlaceholderPage
      title="Suscripciones"
      stage={5}
      description="Aquí podrás registrar tus suscripciones, cambiar su estado y buscarlas o filtrarlas."
    />
  );
}
