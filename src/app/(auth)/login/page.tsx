import type { Metadata } from "next";
import { Suspense } from "react";

import { AuthCard, AuthFormSkeleton } from "@/features/auth/components/auth-card";
import { LoginForm } from "@/features/auth/components/login-form";
import { DemoButton } from "@/features/demo/components/demo-button";

export const metadata: Metadata = { title: "Iniciar sesión · SubscriptionHub" };

export default function LoginPage() {
  return (
    <AuthCard title="Iniciar sesión" description="Accede con tu correo electrónico y tu contraseña.">
      <div className="flex flex-col gap-5">
        <Suspense fallback={<AuthFormSkeleton />}>
          <LoginForm />
        </Suspense>
        {/* Modo demo (etapa 12): sesión anónima con datos de ejemplo, sin registro. */}
        <DemoButton />
      </div>
    </AuthCard>
  );
}
