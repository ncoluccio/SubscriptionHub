"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";

import { requestPasswordReset } from "../actions";
import { getAuthNotice } from "../errors";
import { LOGIN_PATH } from "../routes";
import { FORGOT_PASSWORD_FIELDS, forgotPasswordSchema } from "../schemas";

import { FormAlert } from "@/components/shared/form-alert";
import { FormField } from "./form-field";
import { SubmitButton } from "./submit-button";
import { useAuthForm } from "./use-auth-form";

export function ForgotPasswordForm() {
  const searchParams = useSearchParams();
  const notice = getAuthNotice(searchParams.get("notice"));
  const { state, isPending, hydrated, fieldErrors, formError, successMessage, onSubmit, onChange } = useAuthForm(
    forgotPasswordSchema,
    FORGOT_PASSWORD_FIELDS,
    requestPasswordReset,
  );

  return (
    <form
      method="post"
      noValidate
      onSubmit={onSubmit}
      onChange={onChange}
      className="flex flex-col gap-5"
      aria-label="Recuperar contraseña"
    >
      {notice && state === null ? <FormAlert variant="error" message={notice.message} /> : null}
      {formError ? <FormAlert variant="error" message={formError} /> : null}
      {successMessage ? <FormAlert variant="success" message={successMessage} /> : null}
      <FormField
        name="email"
        label="Correo electrónico"
        type="email"
        autoComplete="email"
        inputMode="email"
        required
        error={fieldErrors.email}
      />
      <SubmitButton pending={isPending} ready={hydrated} pendingLabel="Enviando…">
        Enviar enlace de recuperación
      </SubmitButton>
      <p className="text-center text-sm text-muted-foreground">
        <Link href={LOGIN_PATH} className="font-medium text-foreground underline-offset-4 hover:underline">
          Volver a iniciar sesión
        </Link>
      </p>
    </form>
  );
}
