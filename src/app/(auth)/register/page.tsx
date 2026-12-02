import type { Metadata } from "next";

import { AuthCard } from "@/features/auth/components/auth-card";
import { RegisterForm } from "@/features/auth/components/register-form";

export const metadata: Metadata = { title: "Crear cuenta · SubscriptionHub" };

export default function RegisterPage() {
  return (
    <AuthCard
      title="Crear cuenta"
      description="Regístrate con tu correo electrónico para empezar a gestionar tus suscripciones."
    >
      <RegisterForm />
    </AuthCard>
  );
}
