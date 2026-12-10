import { describe, expect, it } from "vitest";

import {
  DEMO_ERROR_MESSAGES,
  DEMO_NOTICE,
  DEMO_USER_LABEL,
  getDemoSignInErrorMessage,
  getUserDisplayLabel,
} from "@/features/demo/messages";

describe("getDemoSignInErrorMessage (modo demo, etapa 12)", () => {
  it.each([
    [{ code: "over_request_rate_limit", status: 429 }],
    [{ code: "over_request_rate_limit", status: 400 }],
    [{ code: null, status: 429 }],
    [{ code: "otro_codigo", status: 429 }],
  ])("traduce el límite de tasa de usuarios anónimos (%j)", (error) => {
    expect(getDemoSignInErrorMessage(error)).toBe(DEMO_ERROR_MESSAGES.rateLimited);
  });

  it.each([
    [{ code: "anonymous_provider_disabled", status: 422 }],
    [{ code: "signup_disabled", status: 422 }],
    [{ code: "anonymous_provider_disabled" }],
  ])("indica que la demo no está disponible si los usuarios anónimos están desactivados (%j)", (error) => {
    expect(getDemoSignInErrorMessage(error)).toBe(DEMO_ERROR_MESSAGES.disabled);
  });

  it.each([
    [{ code: null, status: 0 }],
    [{ code: undefined, status: undefined }],
    [{ status: 500 }],
    [{ status: 503, code: "unexpected_failure" }],
    [{}],
    [null],
    [undefined],
  ])("trata los fallos de red y del servicio como no disponible (%j)", (error) => {
    expect(getDemoSignInErrorMessage(error)).toBe(DEMO_ERROR_MESSAGES.unavailable);
  });

  it.each([[{ code: "validation_failed", status: 400 }], [{ status: 403 }], [{ code: "x", status: 422 }]])(
    "usa el mensaje genérico para otros rechazos (%j)",
    (error) => {
      expect(getDemoSignInErrorMessage(error)).toBe(DEMO_ERROR_MESSAGES.unexpected);
    },
  );

  it("nunca devuelve el texto interno del error", () => {
    const error = { code: "validation_failed", status: 400, message: "Anonymous sign-ins are disabled" };
    expect(getDemoSignInErrorMessage(error)).not.toMatch(/Anonymous|disabled/);
  });

  it("todos los mensajes están en español y no están vacíos", () => {
    for (const message of Object.values(DEMO_ERROR_MESSAGES)) {
      expect(message.trim()).not.toBe("");
      expect(message).toMatch(/[áéíóúñ]|demo|datos/i);
    }
  });
});

describe("getUserDisplayLabel (modo demo, etapa 12)", () => {
  it("muestra el email de una cuenta registrada", () => {
    expect(getUserDisplayLabel({ email: "ana@example.test", isAnonymous: false })).toBe("ana@example.test");
  });

  it("recorta los espacios del email", () => {
    expect(getUserDisplayLabel({ email: "  ana@example.test ", isAnonymous: false })).toBe("ana@example.test");
  });

  it("muestra «Usuario demo» para un usuario anónimo sin email", () => {
    expect(getUserDisplayLabel({ email: "", isAnonymous: true })).toBe("Usuario demo");
    expect(DEMO_USER_LABEL).toBe("Usuario demo");
  });

  it("muestra «Usuario demo» para un usuario anónimo aunque tenga email", () => {
    expect(getUserDisplayLabel({ email: "x@example.test", isAnonymous: true })).toBe(DEMO_USER_LABEL);
  });

  it("nunca muestra un nombre vacío", () => {
    expect(getUserDisplayLabel({ email: "   ", isAnonymous: false })).toBe(DEMO_USER_LABEL);
  });
});

describe("DEMO_NOTICE", () => {
  it("avisa de que los datos son de ejemplo y se eliminan en 24 h", () => {
    expect(`${DEMO_NOTICE.title} ${DEMO_NOTICE.message}`).toBe(
      "Estás en modo demo: los datos son de ejemplo y se eliminarán en 24 h.",
    );
    expect(DEMO_NOTICE.createAccount).toBe("Crear una cuenta");
  });
});
