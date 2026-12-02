import { describe, expect, it } from "vitest";

import {
  AUTH_MESSAGES,
  FORGOT_PASSWORD_FIELDS,
  LOGIN_FIELDS,
  PASSWORD_MAX_LENGTH,
  REGISTER_FIELDS,
  RESET_PASSWORD_FIELDS,
  forgotPasswordSchema,
  formDataToObject,
  loginSchema,
  normalizeEmail,
  registerSchema,
  resetPasswordSchema,
  validateInput,
} from "@/features/auth/schemas";

const VALID_PASSWORD = "contraseña-segura";

describe("normalizeEmail", () => {
  it("quita los espacios alrededor y pasa a minúsculas", () => {
    expect(normalizeEmail("  Ana.Garcia@Example.TEST \t")).toBe("ana.garcia@example.test");
  });
});

describe("loginSchema", () => {
  it("acepta credenciales válidas y normaliza el email", () => {
    const result = validateInput(loginSchema, LOGIN_FIELDS, { email: " ANA@example.test ", password: "x" });
    expect(result).toEqual({ success: true, data: { email: "ana@example.test", password: "x" } });
  });

  it("exige el email y la contraseña", () => {
    const result = validateInput(loginSchema, LOGIN_FIELDS, { email: "", password: "" });
    expect(result).toEqual({
      success: false,
      fieldErrors: { email: AUTH_MESSAGES.emailRequired, password: AUTH_MESSAGES.passwordRequired },
    });
  });

  it("trata un email de solo espacios como vacío", () => {
    const result = validateInput(loginSchema, LOGIN_FIELDS, { email: "   ", password: "x" });
    expect(result.success).toBe(false);
    if (!result.success) expect(result.fieldErrors.email).toBe(AUTH_MESSAGES.emailRequired);
  });

  it.each(["ana", "ana@", "@example.test", "ana@example", "ana example@test.com", "ana@@example.test"])(
    "rechaza el email inválido %j",
    (email) => {
      const result = validateInput(loginSchema, LOGIN_FIELDS, { email, password: "x" });
      expect(result.success).toBe(false);
      if (!result.success) expect(result.fieldErrors.email).toBe(AUTH_MESSAGES.emailInvalid);
    },
  );

  it("rechaza un email de más de 254 caracteres", () => {
    const email = `${"a".repeat(250)}@example.test`;
    const result = validateInput(loginSchema, LOGIN_FIELDS, { email, password: "x" });
    expect(result.success).toBe(false);
    if (!result.success) expect(result.fieldErrors.email).toBe(AUTH_MESSAGES.emailTooLong);
  });

  it("no valida la longitud mínima de la contraseña en el login (no revela la política)", () => {
    expect(validateInput(loginSchema, LOGIN_FIELDS, { email: "a@b.es", password: "1" }).success).toBe(true);
  });

  it("trata los valores ausentes o no textuales como vacíos", () => {
    const result = validateInput(loginSchema, LOGIN_FIELDS, { email: 42, password: undefined });
    expect(result).toEqual({
      success: false,
      fieldErrors: { email: AUTH_MESSAGES.emailRequired, password: AUTH_MESSAGES.passwordRequired },
    });
  });

  it("ignora los campos que no pertenecen al formulario", () => {
    const result = validateInput(loginSchema, LOGIN_FIELDS, {
      email: "a@b.es",
      password: "x",
      user_id: "otro-usuario",
    });
    expect(result).toEqual({ success: true, data: { email: "a@b.es", password: "x" } });
  });
});

describe("registerSchema", () => {
  const valid = { email: "Nuevo@Example.test", password: VALID_PASSWORD, confirmPassword: VALID_PASSWORD };

  it("acepta un registro válido con el email normalizado", () => {
    expect(validateInput(registerSchema, REGISTER_FIELDS, valid)).toEqual({
      success: true,
      data: { email: "nuevo@example.test", password: VALID_PASSWORD, confirmPassword: VALID_PASSWORD },
    });
  });

  it("exige todos los campos", () => {
    expect(validateInput(registerSchema, REGISTER_FIELDS, {})).toEqual({
      success: false,
      fieldErrors: {
        email: AUTH_MESSAGES.emailRequired,
        password: AUTH_MESSAGES.passwordRequired,
        confirmPassword: AUTH_MESSAGES.confirmPasswordRequired,
      },
    });
  });

  it("rechaza una contraseña de menos de 8 caracteres", () => {
    const result = validateInput(registerSchema, REGISTER_FIELDS, {
      ...valid,
      password: "1234567",
      confirmPassword: "1234567",
    });
    expect(result.success).toBe(false);
    if (!result.success) expect(result.fieldErrors.password).toBe(AUTH_MESSAGES.passwordTooShort);
  });

  it("acepta una contraseña de exactamente 8 caracteres", () => {
    expect(
      validateInput(registerSchema, REGISTER_FIELDS, { ...valid, password: "12345678", confirmPassword: "12345678" })
        .success,
    ).toBe(true);
  });

  it(`rechaza una contraseña de más de ${PASSWORD_MAX_LENGTH} caracteres`, () => {
    const long = "a".repeat(PASSWORD_MAX_LENGTH + 1);
    const result = validateInput(registerSchema, REGISTER_FIELDS, { ...valid, password: long, confirmPassword: long });
    expect(result.success).toBe(false);
    if (!result.success) expect(result.fieldErrors.password).toBe(AUTH_MESSAGES.passwordTooLong);
  });

  it("no recorta los espacios de la contraseña", () => {
    const result = validateInput(registerSchema, REGISTER_FIELDS, {
      ...valid,
      password: "  1234  ",
      confirmPassword: "  1234  ",
    });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.password).toBe("  1234  ");
  });

  it("rechaza una confirmación que no coincide", () => {
    const result = validateInput(registerSchema, REGISTER_FIELDS, { ...valid, confirmPassword: `${VALID_PASSWORD}x` });
    expect(result).toEqual({ success: false, fieldErrors: { confirmPassword: AUTH_MESSAGES.passwordsDoNotMatch } });
  });

  it("rechaza un email inválido", () => {
    const result = validateInput(registerSchema, REGISTER_FIELDS, { ...valid, email: "no-es-un-email" });
    expect(result.success).toBe(false);
    if (!result.success) expect(result.fieldErrors.email).toBe(AUTH_MESSAGES.emailInvalid);
  });
});

describe("forgotPasswordSchema", () => {
  it("acepta un email válido y lo normaliza", () => {
    expect(validateInput(forgotPasswordSchema, FORGOT_PASSWORD_FIELDS, { email: " A@B.ES " })).toEqual({
      success: true,
      data: { email: "a@b.es" },
    });
  });

  it("exige el email", () => {
    expect(validateInput(forgotPasswordSchema, FORGOT_PASSWORD_FIELDS, { email: "" })).toEqual({
      success: false,
      fieldErrors: { email: AUTH_MESSAGES.emailRequired },
    });
  });

  it("rechaza un email inválido", () => {
    expect(validateInput(forgotPasswordSchema, FORGOT_PASSWORD_FIELDS, { email: "ana@" })).toEqual({
      success: false,
      fieldErrors: { email: AUTH_MESSAGES.emailInvalid },
    });
  });
});

describe("resetPasswordSchema", () => {
  it("acepta una contraseña nueva válida y confirmada", () => {
    expect(
      validateInput(resetPasswordSchema, RESET_PASSWORD_FIELDS, {
        password: VALID_PASSWORD,
        confirmPassword: VALID_PASSWORD,
      }),
    ).toEqual({ success: true, data: { password: VALID_PASSWORD, confirmPassword: VALID_PASSWORD } });
  });

  it("exige ambos campos", () => {
    expect(validateInput(resetPasswordSchema, RESET_PASSWORD_FIELDS, {})).toEqual({
      success: false,
      fieldErrors: { password: AUTH_MESSAGES.passwordRequired, confirmPassword: AUTH_MESSAGES.confirmPasswordRequired },
    });
  });

  it("rechaza una contraseña corta", () => {
    const result = validateInput(resetPasswordSchema, RESET_PASSWORD_FIELDS, {
      password: "corta",
      confirmPassword: "corta",
    });
    expect(result.success).toBe(false);
    if (!result.success) expect(result.fieldErrors.password).toBe(AUTH_MESSAGES.passwordTooShort);
  });

  it("rechaza una confirmación distinta", () => {
    expect(
      validateInput(resetPasswordSchema, RESET_PASSWORD_FIELDS, {
        password: VALID_PASSWORD,
        confirmPassword: "otra-cosa-123",
      }),
    ).toEqual({ success: false, fieldErrors: { confirmPassword: AUTH_MESSAGES.passwordsDoNotMatch } });
  });
});

describe("formDataToObject", () => {
  it("devuelve los valores de texto, conserva el primero de un campo repetido y descarta archivos", () => {
    const formData = new FormData();
    formData.append("email", "a@b.es");
    formData.append("email", "otro@b.es");
    formData.append("avatar", new Blob(["x"]), "a.txt");
    expect(formDataToObject(formData)).toEqual({ email: "a@b.es" });
  });
});
