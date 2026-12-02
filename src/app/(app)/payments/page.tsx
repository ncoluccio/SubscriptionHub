import type { Metadata } from "next";

import { PlaceholderPage } from "@/components/shared/placeholder-page";
import { requireUser } from "@/features/auth/session";

export const metadata: Metadata = { title: "Historial de pagos · SubscriptionHub" };

export default async function PaymentsPage() {
  // Verificación en el servidor también en la página (el layout y el proxy no son la única barrera).
  await requireUser("/payments");

  return (
    <PlaceholderPage
      title="Historial de pagos"
      stage={6}
      description="Aquí podrás consultar y registrar los pagos de tus suscripciones."
    />
  );
}
