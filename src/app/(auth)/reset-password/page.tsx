import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { AuthCard, AuthFormSkeleton } from "@/features/auth/components/auth-card";
import { FormAlert } from "@/components/shared/form-alert";
import { ResetPasswordForm } from "@/features/auth/components/reset-password-form";
import { AUTH_ERROR_MESSAGES } from "@/features/auth/errors";
import { FORGOT_PASSWORD_PATH } from "@/features/auth/routes";
import { getCurrentUser } from "@/features/auth/session";

export const metadata: Metadata = { title: "Nueva contraseña · SubscriptionHub" };

/**
 * Solo muestra el formulario si hay una sesión válida verificada en el servidor (la
 * que abre `/auth/confirm` con el enlace de recuperación). Sin ella, el enlace se
 * considera inválido, usado o caducado. Una sesión demo (usuario anónimo, etapa 12) no es
 * una sesión de recuperación: no tiene contraseña que cambiar.
 */
async function ResetPasswordContent() {
  const user = await getCurrentUser();
  if (!user || user.isAnonymous) {
    return (
      <div className="flex flex-col gap-5">
        <FormAlert variant="error" message={AUTH_ERROR_MESSAGES.linkInvalid} />
        <Link
          href={FORGOT_PASSWORD_PATH}
          className="text-center text-sm font-medium underline-offset-4 hover:underline"
        >
          Solicitar un nuevo enlace
        </Link>
      </div>
    );
  }
  return <ResetPasswordForm />;
}

export default function ResetPasswordPage() {
  return (
    <AuthCard title="Elige una nueva contraseña" description="Escribe tu nueva contraseña dos veces para confirmarla.">
      <Suspense fallback={<AuthFormSkeleton />}>
        <ResetPasswordContent />
      </Suspense>
    </AuthCard>
  );
}
