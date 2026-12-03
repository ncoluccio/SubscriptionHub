"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";

import { login } from "../actions";
import { getAuthNotice } from "../errors";
import { FORGOT_PASSWORD_PATH, NEXT_PARAM, REGISTER_PATH, parseSafeRedirectPath } from "../routes";
import { LOGIN_FIELDS, loginSchema } from "../schemas";

import { FormAlert } from "@/components/shared/form-alert";
import { FormField } from "./form-field";
import { SubmitButton } from "./submit-button";
import { useAuthForm } from "./use-auth-form";

const ERROR_NOTICES = new Set(["link-invalid", "session-expired"]);

export function LoginForm() {
  const searchParams = useSearchParams();
  // Solo se conserva un destino interno autorizado (el servidor lo vuelve a validar).
  const next = parseSafeRedirectPath(searchParams.get(NEXT_PARAM));
  const notice = getAuthNotice(searchParams.get("notice"));
  const { state, isPending, hydrated, fieldErrors, formError, onSubmit, onChange } = useAuthForm(
    loginSchema,
    LOGIN_FIELDS,
    login,
  );

  return (
    <form
      method="post"
      noValidate
      onSubmit={onSubmit}
      onChange={onChange}
      className="flex flex-col gap-5"
      aria-label="Iniciar sesión"
    >
      {notice && state === null ? (
        <FormAlert variant={ERROR_NOTICES.has(notice.code) ? "error" : "success"} message={notice.message} />
      ) : null}
      {formError ? <FormAlert variant="error" message={formError} /> : null}
      {next ? <input type="hidden" name={NEXT_PARAM} value={next} /> : null}
      <FormField
        name="email"
        label="Correo electrónico"
        type="email"
        autoComplete="email"
        inputMode="email"
        required
        error={fieldErrors.email}
      />
      <div className="flex flex-col gap-2">
        <FormField
          name="password"
          label="Contraseña"
          type="password"
          autoComplete="current-password"
          required
          error={fieldErrors.password}
        />
        <Link
          href={FORGOT_PASSWORD_PATH}
          className="self-end text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
        >
          ¿Has olvidado tu contraseña?
        </Link>
      </div>
      <SubmitButton pending={isPending} ready={hydrated} pendingLabel="Iniciando sesión…">
        Iniciar sesión
      </SubmitButton>
      <p className="text-center text-sm text-muted-foreground">
        ¿No tienes cuenta?{" "}
        <Link href={REGISTER_PATH} className="font-medium text-foreground underline-offset-4 hover:underline">
          Regístrate
        </Link>
      </p>
    </form>
  );
}
