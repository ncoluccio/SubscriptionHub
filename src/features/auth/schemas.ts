/**
 * Esquemas Zod de autenticación (RF-01), compartidos por el cliente (validación en
 * línea) y el servidor (Server Actions). Módulo puro: sin React, Next ni Supabase.
 */
import { z } from "@/lib/zod";

/** Longitud mínima de la contraseña (RF-01.1; también `auth.minimum_password_length`). */
export const PASSWORD_MIN_LENGTH = 8;
/** Supabase Auth cifra con bcrypt, que solo usa los primeros 72 bytes: se rechazan las más largas. */
export const PASSWORD_MAX_LENGTH = 72;
/** Longitud máxima de una dirección de correo (RFC 5321). */
export const EMAIL_MAX_LENGTH = 254;

export const AUTH_MESSAGES = {
  emailRequired: "Introduce tu correo electrónico.",
  emailInvalid: "Introduce un correo electrónico válido.",
  emailTooLong: `El correo electrónico no puede superar los ${EMAIL_MAX_LENGTH} caracteres.`,
  passwordRequired: "Introduce tu contraseña.",
  passwordTooShort: `La contraseña debe tener al menos ${PASSWORD_MIN_LENGTH} caracteres.`,
  passwordTooLong: `La contraseña no puede superar los ${PASSWORD_MAX_LENGTH} caracteres.`,
  confirmPasswordRequired: "Repite la contraseña.",
  passwordsDoNotMatch: "Las contraseñas no coinciden.",
} as const;

/** Normaliza un email: sin espacios alrededor y en minúsculas (Supabase Auth los guarda así). */
export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

/** Convierte cualquier valor de formulario en texto (los ausentes o no textuales, en ""). */
function asText(value: unknown): string {
  return typeof value === "string" ? value : "";
}

export const emailSchema = z
  .preprocess(asText, z.string())
  .transform(normalizeEmail)
  .pipe(
    z
      .string()
      .min(1, AUTH_MESSAGES.emailRequired)
      .max(EMAIL_MAX_LENGTH, AUTH_MESSAGES.emailTooLong)
      .pipe(z.email(AUTH_MESSAGES.emailInvalid)),
  );

/** Contraseña nueva (registro y cambio): obligatoria, 8–72 caracteres. No se recorta. */
export const newPasswordSchema = z
  .preprocess(asText, z.string())
  .pipe(
    z
      .string()
      .min(1, AUTH_MESSAGES.passwordRequired)
      .min(PASSWORD_MIN_LENGTH, AUTH_MESSAGES.passwordTooShort)
      .max(PASSWORD_MAX_LENGTH, AUTH_MESSAGES.passwordTooLong),
  );

/** Contraseña del login: solo obligatoria (no se revela la política ni se valida su longitud). */
const loginPasswordSchema = z
  .preprocess(asText, z.string())
  .pipe(z.string().min(1, AUTH_MESSAGES.passwordRequired).max(PASSWORD_MAX_LENGTH, AUTH_MESSAGES.passwordTooLong));

const confirmPasswordSchema = z
  .preprocess(asText, z.string())
  .pipe(z.string().min(1, AUTH_MESSAGES.confirmPasswordRequired));

export const loginSchema = z.object({
  email: emailSchema,
  password: loginPasswordSchema,
});

/** Comprueba que la confirmación coincide (error asociado al campo `confirmPassword`). */
function passwordsMatch(data: { password: string; confirmPassword: string }, ctx: z.RefinementCtx): void {
  if (data.confirmPassword.length > 0 && data.password !== data.confirmPassword) {
    ctx.addIssue({ code: "custom", path: ["confirmPassword"], message: AUTH_MESSAGES.passwordsDoNotMatch });
  }
}

export const registerSchema = z
  .object({
    email: emailSchema,
    password: newPasswordSchema,
    confirmPassword: confirmPasswordSchema,
  })
  .superRefine(passwordsMatch);

export const forgotPasswordSchema = z.object({
  email: emailSchema,
});

export const resetPasswordSchema = z
  .object({
    password: newPasswordSchema,
    confirmPassword: confirmPasswordSchema,
  })
  .superRefine(passwordsMatch);

export type LoginInput = z.infer<typeof loginSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;

// Validación común de formularios (src/lib/validation.ts), reexportada por compatibilidad.
export { validateInput, type FieldErrors, type ValidationResult } from "@/lib/validation";

export const LOGIN_FIELDS = ["email", "password"] as const;
export const REGISTER_FIELDS = ["email", "password", "confirmPassword"] as const;
export const FORGOT_PASSWORD_FIELDS = ["email"] as const;
export const RESET_PASSWORD_FIELDS = ["password", "confirmPassword"] as const;

export type LoginField = (typeof LOGIN_FIELDS)[number];
export type RegisterField = (typeof REGISTER_FIELDS)[number];
export type ForgotPasswordField = (typeof FORGOT_PASSWORD_FIELDS)[number];
export type ResetPasswordField = (typeof RESET_PASSWORD_FIELDS)[number];

/** Convierte un `FormData` en un objeto con sus valores de texto (los archivos se descartan). */
export function formDataToObject(formData: FormData): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [key, value] of formData.entries()) {
    if (typeof value === "string" && !(key in result)) result[key] = value;
  }
  return result;
}
