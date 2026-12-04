import { describe, expect, it } from "vitest";

import { GENERIC_ERROR_MESSAGE, NOTIFICATION_MAX_LENGTH, buildNotification } from "@/lib/feedback";

describe("buildNotification", () => {
  it("devuelve el tipo, el texto y un id estable derivado de ambos", () => {
    expect(buildNotification("success", "Categoría «Viajes» creada.")).toEqual({
      kind: "success",
      message: "Categoría «Viajes» creada.",
      id: "success:Categoría «Viajes» creada.",
    });
  });

  it("da el mismo id a la misma notificación (Sonner no la duplica)", () => {
    expect(buildNotification("info", "Hola")?.id).toBe(buildNotification("info", "  Hola ")?.id);
  });

  it("distingue el id de un éxito y de un error con el mismo texto", () => {
    expect(buildNotification("success", "Hecho")?.id).not.toBe(buildNotification("error", "Hecho")?.id);
  });

  it("compacta espacios, tabuladores y saltos de línea", () => {
    expect(buildNotification("warning", "  Pago\n\tpendiente   de  revisar ")?.message).toBe(
      "Pago pendiente de revisar",
    );
  });

  it("recorta los textos más largos que el máximo con «…»", () => {
    const message = buildNotification("info", "a".repeat(NOTIFICATION_MAX_LENGTH + 50))?.message ?? "";
    expect(message).toHaveLength(NOTIFICATION_MAX_LENGTH);
    expect(message.endsWith("…")).toBe(true);
  });

  it("no recorta un texto con la longitud máxima exacta", () => {
    const text = "b".repeat(NOTIFICATION_MAX_LENGTH);
    expect(buildNotification("success", text)?.message).toBe(text);
  });

  it("sustituye un error vacío o solo con espacios por el mensaje genérico", () => {
    for (const message of ["", "   ", null, undefined]) {
      expect(buildNotification("error", message)).toEqual({
        kind: "error",
        message: GENERIC_ERROR_MESSAGE,
        id: `error:${GENERIC_ERROR_MESSAGE}`,
      });
    }
  });

  it("no genera notificación de éxito, aviso o información sin texto", () => {
    expect(buildNotification("success", "")).toBeNull();
    expect(buildNotification("warning", "  ")).toBeNull();
    expect(buildNotification("info", undefined)).toBeNull();
  });

  it("el mensaje genérico está en español y no incluye detalles técnicos", () => {
    expect(GENERIC_ERROR_MESSAGE).toBe("No se pudo completar la operación. Inténtalo nuevamente.");
  });
});
