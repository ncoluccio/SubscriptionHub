import { afterEach, describe, expect, it, vi } from "vitest";

import {
  AUTH_ERROR_MESSAGES,
  AUTH_NOTICE_MESSAGES,
  AUTH_SUCCESS_MESSAGES,
  getAuthErrorMessage,
  getAuthNotice,
  getRegisterOutcome,
  getRegisterRateLimitWarning,
  type AuthOperation,
} from "@/features/auth/errors";

import { findDevServerErrors } from "../dev/helpers/dev-log";
import { findServerErrors } from "../e2e/helpers/server-log";

const ALL_OPERATIONS: AuthOperation[] = ["login", "register", "forgotPassword", "resetPassword", "confirm", "logout"];
const ALL_MESSAGES = new Set<string>(Object.values(AUTH_ERROR_MESSAGES));

describe("getAuthErrorMessage", () => {
  describe("login", () => {
    it("traduce las credenciales incorrectas al mensaje genérico", () => {
      expect(getAuthErrorMessage({ code: "invalid_credentials", status: 400 }, "login")).toBe(
        "Email o contraseña incorrectos.",
      );
    });

    it("no distingue un usuario inexistente de una contraseña incorrecta (sin enumeración)", () => {
      expect(getAuthErrorMessage({ code: "user_not_found", status: 400 }, "login")).toBe(
        AUTH_ERROR_MESSAGES.invalidCredentials,
      );
      expect(getAuthErrorMessage({ status: 400 }, "login")).toBe(AUTH_ERROR_MESSAGES.invalidCredentials);
    });

    it("avisa de que hay que confirmar el correo", () => {
      expect(getAuthErrorMessage({ code: "email_not_confirmed", status: 400 }, "login")).toBe(
        AUTH_ERROR_MESSAGES.emailNotConfirmed,
      );
    });

    it("usa el mensaje genérico ante errores del servicio", () => {
      expect(getAuthErrorMessage({ code: "unexpected_failure", status: 500 }, "login")).toBe(
        AUTH_ERROR_MESSAGES.unexpected,
      );
    });
  });

  describe("registro", () => {
    it("traduce otros rechazos (datos inválidos) a un mensaje genérico que no menciona cuentas", () => {
      expect(getAuthErrorMessage({ code: "email_address_invalid", status: 400 }, "register")).toBe(
        AUTH_ERROR_MESSAGES.registerFailed,
      );
      expect(getAuthErrorMessage({ code: "validation_failed", status: 422 }, "register")).toBe(
        AUTH_ERROR_MESSAGES.registerFailed,
      );
      expect(AUTH_ERROR_MESSAGES.registerFailed).not.toMatch(/cuenta/i);
    });

    it("traduce la contraseña débil y el registro desactivado", () => {
      expect(getAuthErrorMessage({ code: "weak_password", status: 422 }, "register")).toBe(
        AUTH_ERROR_MESSAGES.weakPassword,
      );
      expect(getAuthErrorMessage({ code: "signup_disabled", status: 422 }, "register")).toBe(
        AUTH_ERROR_MESSAGES.signupDisabled,
      );
      expect(getAuthErrorMessage({ code: "email_provider_disabled", status: 422 }, "register")).toBe(
        AUTH_ERROR_MESSAGES.signupDisabled,
      );
    });

    it("usa el mensaje genérico ante errores del servicio", () => {
      expect(getAuthErrorMessage({ status: 503 }, "register")).toBe(AUTH_ERROR_MESSAGES.unexpected);
    });
  });

  it.each(["over_request_rate_limit", "over_email_send_rate_limit", "over_sms_send_rate_limit"])(
    "traduce el límite de peticiones %s en cualquier operación",
    (code) => {
      for (const operation of ALL_OPERATIONS) {
        expect(getAuthErrorMessage({ code, status: 429 }, operation)).toBe(AUTH_ERROR_MESSAGES.rateLimited);
      }
    },
  );

  it("traduce un 429 sin código como límite de peticiones", () => {
    expect(getAuthErrorMessage({ status: 429 }, "login")).toBe(AUTH_ERROR_MESSAGES.rateLimited);
  });

  describe("cambio de contraseña", () => {
    it("traduce la contraseña igual a la anterior y la débil", () => {
      expect(getAuthErrorMessage({ code: "same_password", status: 422 }, "resetPassword")).toBe(
        AUTH_ERROR_MESSAGES.samePassword,
      );
      expect(getAuthErrorMessage({ code: "weak_password", status: 422 }, "resetPassword")).toBe(
        AUTH_ERROR_MESSAGES.weakPassword,
      );
    });

    it("trata la sesión de recuperación caducada como enlace inválido", () => {
      expect(getAuthErrorMessage({ code: "session_not_found", status: 403 }, "resetPassword")).toBe(
        AUTH_ERROR_MESSAGES.linkInvalid,
      );
      expect(getAuthErrorMessage({ status: 401 }, "resetPassword")).toBe(AUTH_ERROR_MESSAGES.linkInvalid);
    });

    it("usa el mensaje genérico ante otros errores", () => {
      expect(getAuthErrorMessage({ status: 500 }, "resetPassword")).toBe(AUTH_ERROR_MESSAGES.unexpected);
    });
  });

  describe("confirmación de enlaces", () => {
    it.each(["otp_expired", "flow_state_expired", "flow_state_not_found", "bad_code_verifier", "otp_disabled"])(
      "trata %s como enlace inválido o caducado",
      (code) => {
        expect(getAuthErrorMessage({ code, status: 403 }, "confirm")).toBe(AUTH_ERROR_MESSAGES.linkInvalid);
      },
    );

    it("trata un 404 como enlace inválido y un 500 como error inesperado", () => {
      expect(getAuthErrorMessage({ status: 404 }, "confirm")).toBe(AUTH_ERROR_MESSAGES.linkInvalid);
      expect(getAuthErrorMessage({ status: 500 }, "confirm")).toBe(AUTH_ERROR_MESSAGES.unexpected);
    });
  });

  it("devuelve mensajes fijos para el cierre de sesión y la recuperación", () => {
    expect(getAuthErrorMessage({ status: 500 }, "logout")).toBe(AUTH_ERROR_MESSAGES.logoutFailed);
    expect(getAuthErrorMessage({ status: 500 }, "forgotPassword")).toBe(AUTH_ERROR_MESSAGES.unexpected);
  });

  it("acepta errores nulos o sin datos", () => {
    expect(getAuthErrorMessage(null, "login")).toBe(AUTH_ERROR_MESSAGES.unexpected);
    expect(getAuthErrorMessage(undefined, "register")).toBe(AUTH_ERROR_MESSAGES.unexpected);
    expect(getAuthErrorMessage({ code: null, status: null }, "confirm")).toBe(AUTH_ERROR_MESSAGES.unexpected);
  });

  it("nunca devuelve el texto interno del error ni detalles técnicos", () => {
    const internal = {
      code: "unexpected_failure",
      status: 500,
      message: "database error: relation auth.users at 10.0.0.1",
    };
    for (const operation of ALL_OPERATIONS) {
      const message = getAuthErrorMessage(internal, operation);
      expect(ALL_MESSAGES.has(message)).toBe(true);
      expect(message).not.toContain("database");
    }
  });
});

describe("getRegisterOutcome", () => {
  const NEUTRAL = { ok: true, message: AUTH_SUCCESS_MESSAGES.register };

  it("un registro sin error recibe el mensaje neutro de éxito", () => {
    expect(getRegisterOutcome(null)).toEqual(NEUTRAL);
    expect(getRegisterOutcome(undefined)).toEqual(NEUTRAL);
  });

  it.each([
    { code: "user_already_exists", status: 422 },
    { code: "email_exists", status: 422 },
    { code: "user_already_exists", status: 400 },
  ])("una cuenta ya registrada (%j) recibe exactamente la misma respuesta (sin enumeración)", (error) => {
    expect(getRegisterOutcome(error)).toEqual(NEUTRAL);
  });

  it.each([
    { code: "over_email_send_rate_limit", status: 429 },
    { code: "over_request_rate_limit", status: 429 },
    { code: "over_sms_send_rate_limit", status: 429 },
    { code: null, status: 429 },
    { code: "over_email_send_rate_limit", status: null },
  ])("un límite de envío (%j, p. ej. cuenta pendiente de confirmar) recibe la respuesta neutra", (error) => {
    const warn = vi.fn();
    expect(getRegisterOutcome(error, { warn })).toEqual(NEUTRAL);
  });

  it.each([
    [{ code: "weak_password", status: 422 }, AUTH_ERROR_MESSAGES.weakPassword],
    [{ code: "signup_disabled", status: 422 }, AUTH_ERROR_MESSAGES.signupDisabled],
    [{ code: "email_address_invalid", status: 400 }, AUTH_ERROR_MESSAGES.registerFailed],
    [{ code: "unexpected_failure", status: 500 }, AUTH_ERROR_MESSAGES.unexpected],
    [{ status: 503 }, AUTH_ERROR_MESSAGES.unexpected],
  ])("comunica los errores que no dependen de la existencia de la cuenta (%j)", (error, message) => {
    expect(getRegisterOutcome(error)).toEqual({ ok: false, error: message });
  });
});

describe("getAuthNotice", () => {
  it.each(Object.entries(AUTH_NOTICE_MESSAGES))("reconoce el código %s", (code, message) => {
    expect(getAuthNotice(code)).toEqual({ code, message });
  });

  it.each(["<script>alert(1)</script>", "toString", "__proto__", "", null, 1])(
    "ignora códigos desconocidos (%j) sin reflejar su texto",
    (code) => {
      expect(getAuthNotice(code)).toBeNull();
    },
  );
});

// Regresión H9 (issue #7): un 429 neutralizado deja rastro en el log del servidor, solo
// con el `code` de Supabase y sin datos personales.
describe("getRegisterOutcome: aviso de límite en el servidor (H9)", () => {
  const EMAIL = "persona.real@example.com";
  const PASSWORD = "contraseña-secreta-123";

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each([
    [{ code: "over_email_send_rate_limit", status: 429 }, "over_email_send_rate_limit"],
    [{ code: "over_request_rate_limit", status: 429 }, "over_request_rate_limit"],
    [{ code: "over_email_send_rate_limit", status: null }, "over_email_send_rate_limit"],
    [{ code: null, status: 429 }, "desconocido"],
  ])("registra un único aviso con el código para %j", (error, code) => {
    const warn = vi.fn();

    getRegisterOutcome(error, { warn });

    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith(getRegisterRateLimitWarning(code));
    expect(String(warn.mock.calls[0]?.[0])).toContain(`Código: ${code}`);
  });

  it("por defecto escribe el aviso con console.warn", () => {
    const spy = vi.spyOn(console, "warn").mockImplementation(() => undefined);

    expect(getRegisterOutcome({ code: "over_email_send_rate_limit", status: 429 })).toEqual({
      ok: true,
      message: AUTH_SUCCESS_MESSAGES.register,
    });

    expect(spy).toHaveBeenCalledWith(getRegisterRateLimitWarning("over_email_send_rate_limit"));
  });

  it.each([
    null,
    undefined,
    { code: "user_already_exists", status: 422 },
    { code: "weak_password", status: 422 },
    { code: "unexpected_failure", status: 500 },
  ])("no avisa si no hay límite (%j)", (error) => {
    const warn = vi.fn();

    getRegisterOutcome(error, { warn });

    expect(warn).not.toHaveBeenCalled();
  });

  it("el aviso no contiene datos personales ni el mensaje interno de Supabase", () => {
    const warn = vi.fn();
    const error = {
      code: "over_email_send_rate_limit",
      status: 429,
      message: `email rate limit exceeded for ${EMAIL} (${PASSWORD})`,
      email: EMAIL,
    };

    getRegisterOutcome(error, { warn });

    const message = String(warn.mock.calls[0]?.[0]);
    expect(message).not.toContain(EMAIL);
    expect(message).not.toContain(PASSWORD);
    expect(message).not.toContain("@");
    expect(message).not.toContain("exceeded");
  });

  it.each([
    "over_email_send_rate_limit persona.real@example.com",
    "<script>alert(1)</script>",
    "Error: algo",
    "x".repeat(65),
  ])("un código con un formato inesperado (%j) no se copia al log", (code) => {
    const message = getRegisterRateLimitWarning(code);

    expect(message).toContain("Código: desconocido");
    expect(message).not.toContain(code);
  });

  it("un código vacío se registra como desconocido", () => {
    expect(getRegisterRateLimitWarning("")).toContain("Código: desconocido");
  });

  it("el texto no se confunde con un error en la revisión del log del servidor E2E", () => {
    const message = getRegisterRateLimitWarning("over_email_send_rate_limit");

    expect(message).not.toMatch(/Error|⨯/);
    expect(findServerErrors(message)).toEqual([]);
    expect(findDevServerErrors(message)).toEqual([]);
  });
});
