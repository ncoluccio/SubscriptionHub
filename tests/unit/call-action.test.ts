import { notFound, redirect } from "next/navigation";
import { describe, expect, it } from "vitest";

import { callAction } from "@/lib/call-action";
import { GENERIC_ERROR_MESSAGE } from "@/lib/feedback";

describe("callAction", () => {
  it("devuelve tal cual la respuesta correcta de la acción", async () => {
    const response = { ok: true as const, data: { message: "Hecho." } };
    await expect(callAction(async () => response)).resolves.toBe(response);
  });

  it("devuelve tal cual un error controlado de la acción (con sus errores por campo)", async () => {
    const response = { ok: false as const, error: "Revisa los campos.", fieldErrors: { name: "Obligatorio" } };
    await expect(callAction(async () => response)).resolves.toBe(response);
  });

  it("convierte un fallo de red en el mensaje genérico, sin el texto interno", async () => {
    const result = await callAction(async () => {
      throw new TypeError("Failed to fetch");
    });
    expect(result).toEqual({ ok: false, error: GENERIC_ERROR_MESSAGE });
  });

  it("convierte cualquier valor rechazado en el mensaje genérico", async () => {
    await expect(callAction(() => Promise.reject("x"))).resolves.toEqual({ ok: false, error: GENERIC_ERROR_MESSAGE });
  });

  it("vuelve a lanzar redirect() de Next", async () => {
    await expect(
      callAction(async () => {
        redirect("/subscriptions");
      }),
    ).rejects.toMatchObject({ digest: expect.stringContaining("NEXT_REDIRECT") });
  });

  it("vuelve a lanzar notFound() de Next", async () => {
    await expect(
      callAction(async () => {
        notFound();
      }),
    ).rejects.toMatchObject({ digest: expect.stringContaining("404") });
  });
});
