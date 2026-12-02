/**
 * Autenticación (etapa 3) contra el Supabase LOCAL de pruebas, con la confirmación de
 * correo ACTIVADA y los correos reales entregados en Mailpit. Sin mocks de Supabase
 * Auth, sin service_role: clave publicable, clientes de usuarios reales y cliente
 * anónimo. Las cuentas siguen el patrón de la suite y las borra el globalSetup.
 */
import { combineChunks, createChunks, createServerClient, stringFromBase64URL, stringToBase64URL } from "@supabase/ssr";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { AUTH_SUCCESS_MESSAGES, getRegisterOutcome, type RegisterOutcome } from "@/features/auth/errors";
import type { Database } from "@/types/database";

import { deleteEmails, extractAuthLink, waitForEmail } from "../helpers/mailpit";

import {
  PG,
  categoryInput,
  confirmTestUserEmail,
  createAnonClient,
  createTestUser,
  deleteAllUserData,
  expectPgError,
  insertCategory,
  mailpitUrl,
  newTestPassword,
  newTestUserEmail,
  readCategory,
  testEnv,
  type TestUser,
} from "./helpers/supabase";

/** Registra (sin confirmar) una cuenta nueva y devuelve sus credenciales. */
async function signUpUnconfirmed(prefix: string) {
  const email = newTestUserEmail(prefix);
  const password = newTestPassword();
  const { data, error } = await createAnonClient().auth.signUp({ email, password });
  if (error || !data.user) throw new Error(`No se pudo registrar ${email}: ${error?.code ?? "sin usuario"}`);
  return { email, password, user: data.user, session: data.session };
}

/** Espera al correo de confirmación de una cuenta y lo borra de Mailpit (limpieza). */
async function discardConfirmationEmail(email: string): Promise<void> {
  const message = await waitForEmail(mailpitUrl, email, { subjectIncludes: "Confirma tu cuenta" });
  await deleteEmails(mailpitUrl, [message.id]);
}

/** Registra y confirma una cuenta (flujo real con Mailpit) y devuelve sus credenciales. */
async function signUpConfirmed(prefix: string) {
  const account = await signUpUnconfirmed(prefix);
  await confirmTestUserEmail(account.email);
  return account;
}

/** Almacén de cookies en memoria que imita las cookies de la petición/respuesta HTTP. */
class CookieJar {
  readonly values = new Map<string, string>();
  writes = 0;

  getAll() {
    return [...this.values].map(([name, value]) => ({ name, value }));
  }

  setAll(cookies: { name: string; value: string; options: { maxAge?: number } }[]) {
    this.writes += 1;
    for (const { name, value, options } of cookies) {
      if (!value || options.maxAge === 0) this.values.delete(name);
      else this.values.set(name, value);
    }
  }

  /** Nombre base de la cookie de sesión de Supabase (`sb-<ref>-auth-token`), sin sufijo de trozo. */
  sessionKey(): string {
    const name = [...this.values.keys()].find((key) => /^sb-.+-auth-token(\.\d+)?$/.test(key));
    if (!name) throw new Error("No hay cookie de sesión de Supabase");
    return name.replace(/\.\d+$/, "");
  }
}

/** Cliente de servidor de @supabase/ssr (como el de la app) sobre un almacén de cookies. */
function createSsrClient(jar: CookieJar) {
  return createServerClient<Database>(testEnv.supabaseUrl, testEnv.publishableKey, {
    cookies: { getAll: () => jar.getAll(), setAll: (cookies) => jar.setAll(cookies) },
  });
}

interface StoredSession {
  access_token: string;
  refresh_token: string;
  expires_at?: number;
  [key: string]: unknown;
}

function isStoredSession(value: unknown): value is StoredSession {
  return (
    typeof value === "object" &&
    value !== null &&
    "access_token" in value &&
    typeof value.access_token === "string" &&
    "refresh_token" in value &&
    typeof value.refresh_token === "string"
  );
}

async function readSessionCookie(jar: CookieJar): Promise<StoredSession> {
  const key = jar.sessionKey();
  const raw = await combineChunks(key, (name) => jar.values.get(name) ?? null);
  if (!raw?.startsWith("base64-")) throw new Error("Formato de cookie de sesión inesperado");
  const parsed: unknown = JSON.parse(stringFromBase64URL(raw.slice("base64-".length)));
  if (!isStoredSession(parsed)) throw new Error("La cookie no contiene una sesión");
  return parsed;
}

function writeSessionCookie(jar: CookieJar, session: StoredSession): void {
  const key = jar.sessionKey();
  for (const name of [...jar.values.keys()]) if (name === key || name.startsWith(`${key}.`)) jar.values.delete(name);
  for (const chunk of createChunks(key, `base64-${stringToBase64URL(JSON.stringify(session))}`)) {
    jar.values.set(chunk.name, chunk.value);
  }
}

describe("registro", () => {
  it("crea la cuenta sin sesión y envía un correo de confirmación con el enlace token_hash", async () => {
    const { email, user, session } = await signUpUnconfirmed("auth-reg");

    expect(user.email).toBe(email);
    expect(user.email_confirmed_at ?? null).toBeNull();
    expect(session).toBeNull();

    const message = await waitForEmail(mailpitUrl, email, { subjectIncludes: "Confirma tu cuenta" });
    const link = extractAuthLink(message.html);
    expect(new URL(link.url).pathname).toBe("/auth/confirm");
    expect(link.type).toBe("email");
    expect(link.tokenHash.length).toBeGreaterThan(10);
    await deleteEmails(mailpitUrl, [message.id]);
  });

  it("normaliza el email a minúsculas en Supabase Auth", async () => {
    const email = newTestUserEmail("auth-case");
    const { data, error } = await createAnonClient().auth.signUp({
      email: email.toUpperCase(),
      password: newTestPassword(),
    });
    expect(error).toBeNull();
    expect(data.user?.email).toBe(email);
    await discardConfirmationEmail(email);
  });

  it("rechaza en Supabase Auth una contraseña de menos de 8 caracteres", async () => {
    const { error } = await createAnonClient().auth.signUp({
      email: newTestUserEmail("auth-weak"),
      password: "1234567",
    });
    expect(error?.code).toBe("weak_password");
  });

  it("un usuario no confirmado no puede iniciar sesión", async () => {
    const { email, password } = await signUpUnconfirmed("auth-unconf");

    const { data, error } = await createAnonClient().auth.signInWithPassword({ email, password });
    expect(error?.code).toBe("email_not_confirmed");
    expect(data.session).toBeNull();
    await discardConfirmationEmail(email);
  });

  it("tras confirmar el correo con el enlace real, el usuario puede iniciar sesión", async () => {
    const { email, password } = await signUpUnconfirmed("auth-confirm");
    const message = await waitForEmail(mailpitUrl, email, { subjectIncludes: "Confirma tu cuenta" });
    const { tokenHash } = extractAuthLink(message.html);

    const confirmation = await createAnonClient().auth.verifyOtp({ type: "email", token_hash: tokenHash });
    expect(confirmation.error).toBeNull();
    expect(confirmation.data.user?.email_confirmed_at).toBeTruthy();
    expect(confirmation.data.session?.access_token).toBeTruthy();

    const login = await createAnonClient().auth.signInWithPassword({ email, password });
    expect(login.error).toBeNull();
    expect(login.data.user?.email).toBe(email);

    // El mismo enlace no se puede reutilizar.
    const reuse = await createAnonClient().auth.verifyOtp({ type: "email", token_hash: tokenHash });
    expect(reuse.error).not.toBeNull();
    expect(reuse.data.session).toBeNull();
    await deleteEmails(mailpitUrl, [message.id]);
  });

  // H1 (etapa 3, iteración 1): con la confirmación activada, Supabase Auth NO devuelve un
  // usuario ofuscado para un email ya confirmado, sino `user_already_exists` (422). La
  // Server Action decide la respuesta visible con `getRegisterOutcome`: aquí se comprueba
  // con los errores reales de Supabase que esa respuesta es idéntica a la de un email nuevo.
  describe("sin enumeración de cuentas", () => {
    it("un email ya confirmado recibe de Supabase `user_already_exists` y en la app la misma respuesta que uno nuevo", async () => {
      const freshEmail = newTestUserEmail("auth-reg-fresh");
      const fresh = await createAnonClient().auth.signUp({ email: freshEmail, password: newTestPassword() });
      const freshOutcome = getRegisterOutcome(fresh.error);
      expect(freshOutcome).toEqual({ ok: true, message: AUTH_SUCCESS_MESSAGES.register });
      await discardConfirmationEmail(freshEmail);

      const existing = await signUpConfirmed("auth-reg-dup");
      const { data, error } = await createAnonClient().auth.signUp({
        email: existing.email,
        password: newTestPassword(),
      });

      expect(error?.code).toBe("user_already_exists");
      expect(error?.status).toBe(422);
      expect(data.session).toBeNull();
      expect(getRegisterOutcome(error)).toEqual(freshOutcome);
      expect(getRegisterOutcome(error)).toEqual({ ok: true, message: AUTH_SUCCESS_MESSAGES.register });

      // Y la contraseña de la cuenta existente no cambia.
      const login = await createAnonClient().auth.signInWithPassword(existing);
      expect(login.error).toBeNull();
    });

    it("repetir el registro de una cuenta pendiente de confirmar recibe la misma respuesta (también si hay 429)", async () => {
      const pending = await signUpUnconfirmed("auth-reg-pending");
      const outcomes: RegisterOutcome[] = [];
      // Dos repeticiones inmediatas: dentro de `max_frequency` Supabase responde 429
      // (`over_email_send_rate_limit`); fuera, reenvía el correo sin error.
      for (let attempt = 0; attempt < 2; attempt += 1) {
        const { data, error } = await createAnonClient().auth.signUp({
          email: pending.email,
          password: pending.password,
        });
        expect(data.session).toBeNull();
        if (error) expect([429, 422]).toContain(error.status);
        outcomes.push(getRegisterOutcome(error));
      }

      for (const outcome of outcomes) {
        expect(outcome).toEqual({ ok: true, message: AUTH_SUCCESS_MESSAGES.register });
      }
      await discardConfirmationEmail(pending.email);
    });
  });

  it("rechaza un enlace de confirmación inventado", async () => {
    const { data, error } = await createAnonClient().auth.verifyOtp({ type: "email", token_hash: "0".repeat(56) });
    expect(error).not.toBeNull();
    expect(data.session).toBeNull();
  });
});

describe("inicio de sesión", () => {
  let account: { email: string; password: string };

  beforeAll(async () => {
    account = await signUpConfirmed("auth-login");
  });

  it("con credenciales válidas devuelve una sesión del usuario", async () => {
    const client = createAnonClient();
    const { data, error } = await client.auth.signInWithPassword(account);

    expect(error).toBeNull();
    expect(data.session?.access_token).toBeTruthy();
    expect(data.session?.refresh_token).toBeTruthy();
    expect(data.user?.email).toBe(account.email);
  });

  it("rechaza una contraseña incorrecta con el mismo código que un email inexistente (sin enumeración)", async () => {
    const wrongPassword = await createAnonClient().auth.signInWithPassword({
      email: account.email,
      password: `${account.password}x`,
    });
    const unknownEmail = await createAnonClient().auth.signInWithPassword({
      email: newTestUserEmail("auth-nobody"),
      password: account.password,
    });

    expect(wrongPassword.error?.code).toBe("invalid_credentials");
    expect(unknownEmail.error?.code).toBe("invalid_credentials");
    expect(wrongPassword.error?.status).toBe(unknownEmail.error?.status);
    expect(wrongPassword.data.session).toBeNull();
  });

  it("la identidad se verifica en el servidor de Auth (getUser) y en el token firmado (getClaims)", async () => {
    const client = createAnonClient();
    const { data: signIn } = await client.auth.signInWithPassword(account);
    const userId = signIn.user?.id;

    const { data: fromServer, error: userError } = await client.auth.getUser();
    expect(userError).toBeNull();
    expect(fromServer.user?.id).toBe(userId);
    expect(fromServer.user?.email).toBe(account.email);

    const { data: claims, error: claimsError } = await client.auth.getClaims();
    expect(claimsError).toBeNull();
    expect(claims?.claims.sub).toBe(userId);
    expect(claims?.claims.role).toBe("authenticated");
  });

  it("rechaza un access token manipulado", async () => {
    const client = createAnonClient();
    const { data } = await client.auth.signInWithPassword(account);
    const token = data.session?.access_token ?? "";
    const tampered = `${token.slice(0, -4)}AAAA`;

    const { data: user, error } = await createAnonClient().auth.getUser(tampered);
    expect(error).not.toBeNull();
    expect(user.user).toBeNull();
  });
});

describe("sesión: renovación y cierre", () => {
  let account: { email: string; password: string };

  beforeAll(async () => {
    account = await signUpConfirmed("auth-session");
  });

  it("renueva la sesión con el refresh token y el nuevo access token es válido", async () => {
    const client = createAnonClient();
    const { data: signIn } = await client.auth.signInWithPassword(account);
    const original = signIn.session;
    if (!original) throw new Error("sin sesión");

    const { data, error } = await client.auth.refreshSession({ refresh_token: original.refresh_token });
    expect(error).toBeNull();
    expect(data.session?.refresh_token).not.toBe(original.refresh_token);
    expect(data.session?.access_token).toBeTruthy();

    const { data: user } = await createAnonClient().auth.getUser(data.session?.access_token);
    expect(user.user?.id).toBe(signIn.user?.id);
  });

  it("@supabase/ssr renueva en el servidor una sesión con el access token caducado y reescribe las cookies", async () => {
    const jar = new CookieJar();
    const login = await createSsrClient(jar).auth.signInWithPassword(account);
    expect(login.error).toBeNull();
    const stored = await readSessionCookie(jar);

    // Simula una cookie cuyo access token ya ha caducado (el refresh token sigue siendo válido).
    writeSessionCookie(jar, { ...stored, expires_at: Math.floor(Date.now() / 1000) - 60 });
    jar.writes = 0;

    const { data, error } = await createSsrClient(jar).auth.getUser();
    expect(error).toBeNull();
    expect(data.user?.email).toBe(account.email);
    expect(jar.writes).toBeGreaterThan(0);

    const renewed = await readSessionCookie(jar);
    expect(renewed.refresh_token).not.toBe(stored.refresh_token);
    expect(renewed.access_token).not.toBe(stored.access_token);
  });

  it("una sesión caducada que no se puede renovar no autentica y sus cookies se borran", async () => {
    const jar = new CookieJar();
    await createSsrClient(jar).auth.signInWithPassword(account);
    const stored = await readSessionCookie(jar);
    writeSessionCookie(jar, {
      ...stored,
      refresh_token: "refresh-token-invalido",
      expires_at: Math.floor(Date.now() / 1000) - 60,
    });

    const { data } = await createSsrClient(jar).auth.getUser();
    expect(data.user).toBeNull();
    expect(() => jar.sessionKey()).toThrow();
  });

  it("rechaza renovar con un refresh token inventado", async () => {
    const { data, error } = await createAnonClient().auth.refreshSession({ refresh_token: "no-es-un-refresh-token" });
    expect(error).not.toBeNull();
    expect(data.session).toBeNull();
  });

  it("el cierre de sesión revoca la sesión: ni el access token ni el refresh token siguen sirviendo", async () => {
    const jar = new CookieJar();
    const client = createSsrClient(jar);
    const { data: signIn } = await client.auth.signInWithPassword(account);
    const session = signIn.session;
    if (!session) throw new Error("sin sesión");

    const { error } = await client.auth.signOut({ scope: "local" });
    expect(error).toBeNull();
    expect(() => jar.sessionKey()).toThrow();

    const { data: user, error: userError } = await createAnonClient().auth.getUser(session.access_token);
    expect(userError).not.toBeNull();
    expect(user.user).toBeNull();

    const refresh = await createAnonClient().auth.refreshSession({ refresh_token: session.refresh_token });
    expect(refresh.error).not.toBeNull();
    expect(refresh.data.session).toBeNull();
  });
});

describe("recuperación de contraseña", () => {
  it("envía el correo nativo de recuperación y permite fijar una contraseña nueva con el enlace", async () => {
    const account = await signUpConfirmed("auth-recover");
    const newPassword = newTestPassword();

    const request = await createAnonClient().auth.resetPasswordForEmail(account.email);
    expect(request.error).toBeNull();

    const message = await waitForEmail(mailpitUrl, account.email, { subjectIncludes: "Restablece tu contraseña" });
    const link = extractAuthLink(message.html);
    expect(link.type).toBe("recovery");
    expect(new URL(link.url).pathname).toBe("/auth/confirm");

    const recoveryClient = createAnonClient();
    const verified = await recoveryClient.auth.verifyOtp({ type: "recovery", token_hash: link.tokenHash });
    expect(verified.error).toBeNull();
    expect(verified.data.session).not.toBeNull();

    const update = await recoveryClient.auth.updateUser({ password: newPassword });
    expect(update.error).toBeNull();

    const oldLogin = await createAnonClient().auth.signInWithPassword(account);
    expect(oldLogin.error?.code).toBe("invalid_credentials");
    const newLogin = await createAnonClient().auth.signInWithPassword({ email: account.email, password: newPassword });
    expect(newLogin.error).toBeNull();

    // El enlace ya usado no vuelve a abrir una sesión de recuperación.
    const reuse = await createAnonClient().auth.verifyOtp({ type: "recovery", token_hash: link.tokenHash });
    expect(reuse.error).not.toBeNull();
    expect(reuse.data.session).toBeNull();
    await deleteEmails(mailpitUrl, [message.id]);
  });

  it("responde igual para un email no registrado y no envía ningún correo", async () => {
    const email = newTestUserEmail("auth-nobody-reset");
    const { error } = await createAnonClient().auth.resetPasswordForEmail(email);
    expect(error).toBeNull();
    await expect(
      waitForEmail(mailpitUrl, email, { subjectIncludes: "Restablece", timeoutMs: 1_500 }),
    ).rejects.toThrow();
  });

  it("rechaza un enlace de recuperación inventado", async () => {
    const { data, error } = await createAnonClient().auth.verifyOtp({ type: "recovery", token_hash: "f".repeat(56) });
    expect(error).not.toBeNull();
    expect(data.session).toBeNull();
  });
});

describe("acceso a datos tras autenticarse", () => {
  let ana: TestUser;
  let bruno: TestUser;

  beforeAll(async () => {
    ana = await createTestUser("auth-data-ana");
    bruno = await createTestUser("auth-data-bruno");
  });

  afterAll(async () => {
    await deleteAllUserData(ana);
    await deleteAllUserData(bruno);
  });

  it("el usuario autenticado lee y crea sus propios datos", async () => {
    const category = await insertCategory(ana);
    expect(category.user_id).toBe(ana.id);
    expect(await readCategory(ana.client, category.id)).toMatchObject({ id: category.id, user_id: ana.id });
  });

  it("no puede acceder a los datos de otro usuario", async () => {
    const category = await insertCategory(ana);

    expect(await readCategory(bruno.client, category.id)).toBeNull();
    const { data } = await bruno.client.from("categories").update({ name: "Robada" }).eq("id", category.id).select();
    expect(data).toEqual([]);
    expect(await readCategory(ana.client, category.id)).toMatchObject({ name: category.name });
  });

  it("sin autenticación se rechazan las operaciones privadas", async () => {
    const anon = createAnonClient();
    const select = await anon.from("categories").select("id");
    expectPgError(select.error, PG.insufficientPrivilege);
    const insert = await anon.from("categories").insert(categoryInput());
    expectPgError(insert.error, PG.insufficientPrivilege);
  });

  it("tras cerrar la sesión el mismo cliente ya no accede a los datos", async () => {
    const user = await createTestUser("auth-data-logout");
    await insertCategory(user);
    await deleteAllUserData(user); // borra sus datos y cierra la sesión (signOut)

    const { error } = await user.client.from("categories").select("id");
    expectPgError(error, PG.insufficientPrivilege);
  });
});
