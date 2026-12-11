"use server";

import { redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server";
import { getSiteUrl } from "@/lib/site-url";

import { AUTH_ERROR_MESSAGES, AUTH_SUCCESS_MESSAGES, getAuthErrorMessage, getRegisterOutcome } from "./errors";
import {
  AUTH_CONFIRM_PATH,
  DEFAULT_AUTHENTICATED_PATH,
  LOGIN_PATH,
  NEXT_PARAM,
  RESET_PASSWORD_PATH,
  getSafeRedirectPath,
} from "./routes";
import {
  FORGOT_PASSWORD_FIELDS,
  LOGIN_FIELDS,
  REGISTER_FIELDS,
  RESET_PASSWORD_FIELDS,
  type FieldErrors,
  type ForgotPasswordField,
  type LoginField,
  type RegisterField,
  type ResetPasswordField,
  forgotPasswordSchema,
  formDataToObject,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  validateInput,
} from "./schemas";

/**
 * Resultado de las Server Actions de autenticación (`{ ok, data } | { ok, error }`).
 * Los mensajes son siempre textos fijos en español: nunca se devuelve el mensaje
 * interno de Supabase. Las contraseñas nunca se devuelven al cliente.
 */
export type AuthActionResult<TField extends string> =
  { ok: true; data: { message: string } } | { ok: false; error: string; fieldErrors?: FieldErrors<TField> };

/** Estado de un formulario de autenticación (`null` antes del primer envío). */
export type AuthFormState<TField extends string> = AuthActionResult<TField> | null;

const INVALID_FORM = "Revisa los campos marcados.";

function confirmUrl(next: string): string {
  const url = new URL(AUTH_CONFIRM_PATH, getSiteUrl());
  url.searchParams.set(NEXT_PARAM, next);
  return url.toString();
}

/** Inicia sesión con email y contraseña y redirige al destino interno autorizado. */
export async function login(
  _previous: AuthFormState<LoginField>,
  formData: FormData,
): Promise<AuthActionResult<LoginField>> {
  const validation = validateInput(loginSchema, LOGIN_FIELDS, formDataToObject(formData));
  if (!validation.success) return { ok: false, error: INVALID_FORM, fieldErrors: validation.fieldErrors };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(validation.data);
  if (error) return { ok: false, error: getAuthErrorMessage(error, "login") };

  redirect(getSafeRedirectPath(formData.get(NEXT_PARAM)));
}

/**
 * Registra una cuenta con Supabase Auth (la contraseña solo la guarda Auth, cifrada).
 * Con la confirmación de correo activada no hay sesión hasta abrir el enlace. La
 * respuesta visible es la misma si el email es nuevo, ya está confirmado o pendiente
 * de confirmar, o si Supabase limita los envíos (429): ver `getRegisterOutcome`.
 */
export async function register(
  _previous: AuthFormState<RegisterField>,
  formData: FormData,
): Promise<AuthActionResult<RegisterField>> {
  const validation = validateInput(registerSchema, REGISTER_FIELDS, formDataToObject(formData));
  if (!validation.success) return { ok: false, error: INVALID_FORM, fieldErrors: validation.fieldErrors };

  const { email, password } = validation.data;
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { emailRedirectTo: confirmUrl(DEFAULT_AUTHENTICATED_PATH) },
  });
  const outcome = getRegisterOutcome(error);
  if (!outcome.ok) return { ok: false, error: outcome.error };

  // Entorno sin confirmación de correo: Supabase devuelve ya la sesión (solo para un
  // email nuevo, así que la redirección tampoco revela cuentas existentes allí).
  if (data.session) redirect(DEFAULT_AUTHENTICATED_PATH);

  return { ok: true, data: { message: outcome.message } };
}

/**
 * Solicita el correo de recuperación nativo de Supabase. Siempre responde igual
 * (exista o no la cuenta) para no revelar qué emails están registrados.
 */
export async function requestPasswordReset(
  _previous: AuthFormState<ForgotPasswordField>,
  formData: FormData,
): Promise<AuthActionResult<ForgotPasswordField>> {
  const validation = validateInput(forgotPasswordSchema, FORGOT_PASSWORD_FIELDS, formDataToObject(formData));
  if (!validation.success) return { ok: false, error: INVALID_FORM, fieldErrors: validation.fieldErrors };

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(validation.data.email, {
    redirectTo: confirmUrl(RESET_PASSWORD_PATH),
  });
  // Los límites de envío (429) y los rechazos (4xx) se responden igual que el éxito:
  // distinguirlos permitiría averiguar si la cuenta existe. Solo un fallo del servicio
  // (5xx o red) se comunica como error genérico.
  if (error && (error.status === undefined || error.status >= 500)) {
    return { ok: false, error: getAuthErrorMessage(error, "forgotPassword") };
  }
  return { ok: true, data: { message: AUTH_SUCCESS_MESSAGES.forgotPassword } };
}

/**
 * Cambia la contraseña con la sesión de recuperación (abierta por `/auth/confirm`).
 * Después cierra esa sesión y lleva al login con un aviso de éxito.
 */
export async function updatePassword(
  _previous: AuthFormState<ResetPasswordField>,
  formData: FormData,
): Promise<AuthActionResult<ResetPasswordField>> {
  const validation = validateInput(resetPasswordSchema, RESET_PASSWORD_FIELDS, formDataToObject(formData));
  if (!validation.success) return { ok: false, error: INVALID_FORM, fieldErrors: validation.fieldErrors };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  // Una sesión demo (usuario anónimo, etapa 12) no es una sesión de recuperación.
  if (!user || user.is_anonymous) return { ok: false, error: AUTH_ERROR_MESSAGES.linkInvalid };

  const { error } = await supabase.auth.updateUser({ password: validation.data.password });
  if (error) return { ok: false, error: getAuthErrorMessage(error, "resetPassword") };

  await supabase.auth.signOut({ scope: "local" });
  redirect(`${LOGIN_PATH}?notice=password-updated`);
}
