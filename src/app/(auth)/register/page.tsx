import type { Metadata } from "next";

import { AuthCard } from "@/features/auth/components/auth-card";
import { RegisterForm } from "@/features/auth/components/register-form";
import { DemoButton } from "@/features/demo/components/demo-button";

export const metadata: Metadata = { title: "Crear cuenta · SubscriptionHub" };

export default function RegisterPage() {
  return (
    <AuthCard
      title="Crear cuenta"
      description="Regístrate con tu correo electrónico para empezar a gestionar tus suscripciones."
    >
      <div className="flex flex-col gap-5">
        <RegisterForm />
        {/* Modo demo (etapa 12): sesión anónima con datos de ejemplo, sin registro. */}
        <DemoButton />
      </div>
    </AuthCard>
  );
}
