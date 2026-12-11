import { describe, expect, it } from "vitest";

import {
  LOGIN_PATH,
  REGISTER_PATH,
  SIGN_OUT_NEXT_PARAM,
  SIGN_OUT_TO_REGISTER,
  getSignOutRedirectPath,
} from "@/features/auth/routes";

describe("getSignOutRedirectPath (etapa 12: «Crear una cuenta» desde el modo demo)", () => {
  it("lleva al registro solo con el valor exacto `register`", () => {
    expect(SIGN_OUT_NEXT_PARAM).toBe("next");
    expect(SIGN_OUT_TO_REGISTER).toBe("register");
    expect(getSignOutRedirectPath("register")).toBe(REGISTER_PATH);
  });

  it("sin destino lleva al login con el aviso de sesión cerrada", () => {
    expect(getSignOutRedirectPath(null)).toBe(`${LOGIN_PATH}?notice=signed-out`);
    expect(getSignOutRedirectPath(undefined)).toBe(`${LOGIN_PATH}?notice=signed-out`);
  });

  it.each([
    "Register",
    " register",
    "/register",
    "https://evil.example/register",
    "//evil.example",
    "/dashboard",
    "",
    "login",
  ])("ignora cualquier otro valor enviado por el cliente (%j)", (value) => {
    expect(getSignOutRedirectPath(value)).toBe(`${LOGIN_PATH}?notice=signed-out`);
  });

  it("ignora valores que no son texto (p. ej. un archivo del formulario)", () => {
    expect(getSignOutRedirectPath(new Blob(["register"]))).toBe(`${LOGIN_PATH}?notice=signed-out`);
    expect(getSignOutRedirectPath(["register"])).toBe(`${LOGIN_PATH}?notice=signed-out`);
  });
});
