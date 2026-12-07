"use client";

import Link from "next/link";

import { register } from "../actions";
import { LOGIN_PATH } from "../routes";
import { PASSWORD_MIN_LENGTH, REGISTER_FIELDS, registerSchema } from "../schemas";

import { FormAlert } from "@/components/shared/form-alert";
import { FormField } from "./form-field";
import { SubmitButton } from "./submit-button";
import { useAuthForm } from "./use-auth-form";

export function RegisterForm() {
  const { isPending, hydrated, fieldErrors, formError, successMessage, onSubmit, onChange } = useAuthForm(
    registerSchema,
    REGISTER_FIELDS,
    register,
  );

  if (successMessage) {
    return (
      <div className="flex flex-col gap-5">
        <FormAlert variant="success" message={successMessage} />
        <p className="text-center text-sm text-muted-foreground">
          ¿Ya has confirmado tu correo?{" "}
          <Link href={LOGIN_PATH} className="font-medium text-foreground underline-offset-4 hover:underline">
            Inicia sesión
          </Link>
        </p>
      </div>
    );
  }

  return (
    <form
      method="post"
      noValidate
      onSubmit={onSubmit}
      onChange={onChange}
      className="flex flex-col gap-5"
      aria-label="Crear cuenta"
    >
      {formError ? <FormAlert variant="error" message={formError} /> : null}
      <FormField
        name="email"
        label="Correo electrónico"
        type="email"
        autoComplete="email"
        inputMode="email"
        required
        error={fieldErrors.email}
      />
      <FormField
        name="password"
        label="Contraseña"
        type="password"
        autoComplete="new-password"
        required
        hint={`Al menos ${PASSWORD_MIN_LENGTH} caracteres.`}
        error={fieldErrors.password}
      />
      <FormField
        name="confirmPassword"
        label="Confirmar contraseña"
        type="password"
        autoComplete="new-password"
        required
        error={fieldErrors.confirmPassword}
      />
      <SubmitButton pending={isPending} ready={hydrated} pendingLabel="Creando cuenta…">
        Crear cuenta
      </SubmitButton>
      <p className="text-center text-sm text-muted-foreground">
        ¿Ya tienes cuenta?{" "}
        <Link href={LOGIN_PATH} className="font-medium text-foreground underline-offset-4 hover:underline">
          Inicia sesión
        </Link>
      </p>
    </form>
  );
}
