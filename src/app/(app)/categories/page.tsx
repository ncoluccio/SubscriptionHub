import type { Metadata } from "next";

import { PlaceholderPage } from "@/components/shared/placeholder-page";
import { requireUser } from "@/features/auth/session";

export const metadata: Metadata = { title: "Categorías · SubscriptionHub" };

/** Ruta bloqueante: verifica la sesión antes de renderizar (ver dashboard/page.tsx, issue #9). */
export const instant = false;

export default async function CategoriesPage() {
  // Verificación en el servidor también en la página (el layout y el proxy no son la única barrera).
  await requireUser("/categories");

  return (
    <PlaceholderPage
      title="Categorías"
      stage={4}
      description="Aquí podrás organizar tus suscripciones con categorías y colores."
    />
  );
}
