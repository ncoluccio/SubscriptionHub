/**
 * Utilidades de los E2E de autenticación. Las cuentas se crean con la clave
 * publicable (signUp) y se confirman con el enlace real del correo en Mailpit, igual
 * que haría un usuario; nunca service_role. Los emails siguen el patrón exclusivo de
 * la suite (`shub-it-e2e-…+…@example.test`) para que el globalSetup/globalTeardown de
 * Playwright los borre del Supabase local.
 */
import { randomUUID } from "node:crypto";

import { expect, type Locator, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

import { buildTestUserEmail } from "../../integration/helpers/test-users-cleanup";
import { deleteEmails, extractAuthLink, rebaseAuthLink, resolveMailpitUrl, waitForEmail } from "../../helpers/mailpit";
import { loadTestEnvFile, resolveSupabaseTestEnv } from "../../helpers/test-env";

loadTestEnvFile();
const env = resolveSupabaseTestEnv(process.env);
export const mailpitUrl = resolveMailpitUrl(process.env);

export const CONFIRMATION_SUBJECT = "Confirma tu cuenta";
export const RECOVERY_SUBJECT = "Restablece tu contraseña";

export interface E2EAccount {
  email: string;
  password: string;
}

/** Email único de la suite para un E2E. */
export function e2eEmail(label: string): string {
  return buildTestUserEmail(`e2e-${label}`, `${Date.now()}-${randomUUID().slice(0, 8)}`);
}

/** Contraseña aleatoria (≥ 8 caracteres) que nunca se imprime. */
export function e2ePassword(): string {
  return `pw-${randomUUID()}`;
}

function anonClient() {
  return createClient(env.supabaseUrl, env.publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

/** Lee en Mailpit el último correo del tipo indicado, devuelve su enlace y lo borra. */
export async function takeAuthEmailLink(email: string, subject: string): Promise<string> {
  const message = await waitForEmail(mailpitUrl, email, { subjectIncludes: subject });
  await deleteEmails(mailpitUrl, [message.id]);
  return extractAuthLink(message.html).url;
}

/** Crea una cuenta confirmada (registro + enlace real de confirmación) para preparar un E2E. */
export async function createConfirmedAccount(label: string): Promise<E2EAccount> {
  const account = { email: e2eEmail(label), password: e2ePassword() };
  const { error } = await anonClient().auth.signUp(account);
  if (error) throw new Error(`No se pudo registrar la cuenta de E2E: ${error.code ?? error.status ?? "error"}`);

  const message = await waitForEmail(mailpitUrl, account.email, { subjectIncludes: CONFIRMATION_SUBJECT });
  const { tokenHash } = extractAuthLink(message.html);
  const confirmation = await anonClient().auth.verifyOtp({ type: "email", token_hash: tokenHash });
  if (confirmation.error) throw new Error("No se pudo confirmar la cuenta de E2E");
  await deleteEmails(mailpitUrl, [message.id]);
  return account;
}

/** Rellena y envía el formulario de login. */
export async function submitLogin(page: Page, account: E2EAccount): Promise<void> {
  await page.getByLabel("Correo electrónico").filter({ visible: true }).fill(account.email);
  await fillSecret(page.getByLabel("Contraseña", { exact: true }).filter({ visible: true }), account.password);
  await page.getByRole("button", { name: "Iniciar sesión" }).click();
}

/**
 * Plazo de la navegación que sigue a un inicio de sesión (Server Action de login +
 * Supabase Auth + render en el servidor de la página de destino), H1 etapa 4. Medido en
 * local: p50 0,35 s y máximo < 1 s con 2 workers; con 4 workers, hasta 6–7 s por
 * saturación de la máquina. 20 s (unas 3 veces el peor caso medido) evita fallos por
 * carga sin ocultar un login que no termina (`tests/e2e/helpers/workers.ts`).
 */
export const AUTH_NAVIGATION_TIMEOUT = 20_000;

/** Inicia sesión desde `/login` y espera a llegar al dashboard. */
export async function loginAs(page: Page, account: E2EAccount): Promise<void> {
  await page.goto("/login");
  await submitLogin(page, account);
  await expect(page).toHaveURL(/\/dashboard$/, { timeout: AUTH_NAVIGATION_TIMEOUT });
  await expect(page.getByRole("heading", { level: 1, name: "Dashboard" })).toBeVisible();
}

/** `true` si la página tiene desbordamiento horizontal (responsive roto). */
export async function hasHorizontalOverflow(page: Page): Promise<boolean> {
  return page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
}

/**
 * Escribe una contraseña sin que su valor aparezca en el informe de Playwright: `fill`
 * y `keyboard.type` incluyen el texto en el título del paso, `evaluate` no. Usa el
 * setter nativo y emite `input` (lo que haría el navegador al teclear).
 */
export async function fillSecret(field: Locator, value: string): Promise<void> {
  await field.evaluate((element, secret) => {
    if (!(element instanceof HTMLInputElement)) throw new Error("El campo no es un <input>");
    const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
    setValue?.call(element, secret);
    element.dispatchEvent(new Event("input", { bubbles: true }));
    element.dispatchEvent(new Event("change", { bubbles: true }));
  }, value);
}

/** Servidor de la suite (mismo valor por defecto que `playwright.config.ts`). */
const E2E_BASE_URL = process.env.E2E_BASE_URL?.trim() || "http://localhost:3000";

/**
 * Abre un enlace de correo (con `token_hash`) sin que la URL aparezca en el informe de
 * Playwright (`page.goto` la incluye en el título del paso) y espera a que
 * `/auth/confirm` redirija. El enlace se abre contra el servidor de la suite
 * (`rebaseAuthLink`), no contra la Site URL de Supabase (puerto 3000 en local).
 */
export async function openEmailLink(page: Page, link: string): Promise<void> {
  await page.evaluate((url) => window.location.assign(url), rebaseAuthLink(link, E2E_BASE_URL));
  await page.waitForURL((url) => url.pathname !== "/auth/confirm");
}
