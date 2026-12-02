import { describe, expect, it } from "vitest";

import { DEFAULT_MAILPIT_URL, MailpitConfigError, extractAuthLink, resolveMailpitUrl } from "../helpers/mailpit";

describe("resolveMailpitUrl", () => {
  it("usa el Mailpit del Supabase local por defecto", () => {
    expect(resolveMailpitUrl({})).toBe(DEFAULT_MAILPIT_URL);
    expect(resolveMailpitUrl({ MAILPIT_URL: "  " })).toBe(DEFAULT_MAILPIT_URL);
  });

  it.each(["http://127.0.0.1:54324", "http://localhost:54324/", "http://[::1]:54324"])(
    "acepta un Mailpit en loopback (%s)",
    (value) => {
      expect(resolveMailpitUrl({ MAILPIT_URL: value })).toBe(new URL(value).origin);
    },
  );

  it.each(["https://mail.example.com", "http://10.0.0.5:54324", "ftp://127.0.0.1", "no-es-una-url"])(
    "rechaza un destino que no es el Mailpit local (%s)",
    (value) => {
      expect(() => resolveMailpitUrl({ MAILPIT_URL: value })).toThrow(MailpitConfigError);
    },
  );
});

describe("extractAuthLink", () => {
  it("extrae el enlace de /auth/confirm decodificando las entidades HTML", () => {
    const html =
      '<p><a href="https://otra.example">otro</a> <a href="http://localhost:3000/auth/confirm?token_hash=abc123&amp;type=recovery&amp;next=/reset-password">Restablecer</a></p>';
    expect(extractAuthLink(html)).toEqual({
      url: "http://localhost:3000/auth/confirm?token_hash=abc123&type=recovery&next=/reset-password",
      tokenHash: "abc123",
      type: "recovery",
    });
  });

  it("falla si el correo no contiene un enlace de confirmación válido", () => {
    expect(() => extractAuthLink('<a href="http://localhost:3000/auth/confirm?type=email">x</a>')).toThrow();
    expect(() => extractAuthLink('<a href="nada">x</a><a href="http://localhost:3000/login">y</a>')).toThrow();
  });
});
