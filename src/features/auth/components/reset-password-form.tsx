"use client";

import { updatePassword } from "../actions";
import { PASSWORD_MIN_LENGTH, RESET_PASSWORD_FIELDS, resetPasswordSchema } from "../schemas";

import { FormAlert } from "@/components/shared/form-alert";
import { FormField } from "./form-field";
import { SubmitButton } from "./submit-button";
import { useAuthForm } from "./use-auth-form";

export function ResetPasswordForm() {
  const { isPending, hydrated, fieldErrors, formError, onSubmit, onChange } = useAuthForm(
    resetPasswordSchema,
    RESET_PASSWORD_FIELDS,
    updatePassword,
  );

  return (
    <form
      method="post"
      noValidate
      onSubmit={onSubmit}
      onChange={onChange}
      className="flex flex-col gap-5"
      aria-label="Cambiar contraseña"
    >
      {formError ? <FormAlert variant="error" message={formError} /> : null}
      <FormField
        name="password"
        label="Nueva contraseña"
        type="password"
        autoComplete="new-password"
        required
        hint={`Al menos ${PASSWORD_MIN_LENGTH} caracteres.`}
        error={fieldErrors.password}
      />
      <FormField
        name="confirmPassword"
        label="Confirmar nueva contraseña"
        type="password"
        autoComplete="new-password"
        required
        error={fieldErrors.confirmPassword}
      />
      <SubmitButton pending={isPending} ready={hydrated} pendingLabel="Guardando…">
        Guardar nueva contraseña
      </SubmitButton>
    </form>
  );
}
