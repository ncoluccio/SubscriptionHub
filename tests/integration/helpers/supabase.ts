/**
 * Infraestructura de los tests de integración contra el Supabase LOCAL de pruebas.
 *
 * - Solo se usa la clave publicable: clientes anónimos y clientes de usuarios reales
 *   (signUp + confirmación con el enlace real de Mailpit + signInWithPassword). Nunca
 *   service_role ni clientes administrativos.
 * - Cada usuario tiene un email único por ejecución, así los tests no dependen de
 *   datos previos (ni del seed) ni del orden de ejecución. El email sigue el patrón
 *   exclusivo de la suite (`shub-it-…@example.test`) para que el globalSetup pueda
 *   borrar las cuentas al terminar (solo en Supabase local, ver test-users-cleanup.ts).
 * - Desde la etapa 6 los pagos solo se registran con la función
 *   `register_subscription_payment` (RPC, D17) y no se pueden borrar (D18): `insertPayment`
 *   usa la RPC y `deleteAllUserData` borra lo que el usuario puede borrar; los pagos y sus
 *   suscripciones (y categorías) los elimina en cascada el borrado de la cuenta del
 *   globalSetup.
 */
import { randomUUID } from "node:crypto";

import { createClient, type PostgrestError, type SupabaseClient } from "@supabase/supabase-js";
import { expect } from "vitest";

import { compareIsoDates, todayInMadrid } from "@/lib/domain/dates";
import type { Database, Tables, TablesInsert } from "@/types/database";

import { deleteEmails, extractAuthLink, resolveMailpitUrl, waitForEmail } from "../../helpers/mailpit";
import { resolveSupabaseTestEnv } from "../../helpers/test-env";

import { buildTestUserEmail } from "./test-users-cleanup";

export type TypedClient = SupabaseClient<Database>;
export type TableName = "categories" | "subscriptions" | "payments";

/**
 * Esquema "sin tipos" para enviar a propósito valores que el tipo generado no admite
 * (estados o periodicidades inexistentes). Solo se usa para comprobar que la base de
 * datos los rechaza; opera con la sesión real del usuario.
 */
type LooseTable = {
  Row: Record<string, unknown>;
  Insert: Record<string, unknown>;
  Update: Record<string, unknown>;
  Relationships: [];
};
type LooseDatabase = {
  public: {
    Tables: { categories: LooseTable; subscriptions: LooseTable; payments: LooseTable };
    Views: Record<never, never>;
    Functions: Record<never, never>;
    Enums: Record<never, never>;
    CompositeTypes: Record<never, never>;
  };
};
export type LooseClient = SupabaseClient<LooseDatabase>;

const env = resolveSupabaseTestEnv(process.env);
export const mailpitUrl = resolveMailpitUrl(process.env);
export const testEnv = env;

const authOptions = { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } as const;

/** Cliente sin sesión (rol `anon`). */
export function createAnonClient(): TypedClient {
  return createClient<Database>(env.supabaseUrl, env.publishableKey, { auth: authOptions });
}

export interface TestUser {
  id: string;
  email: string;
  /** Cliente tipado con la sesión del usuario (rol `authenticated`). */
  client: TypedClient;
  /** Mismo usuario y misma sesión, sin tipos estrictos (solo para enviar valores inválidos). */
  loose: LooseClient;
  /** Contraseña aleatoria de la cuenta (para volver a iniciar sesión; nunca se imprime). */
  password: string;
}

/** Email único de la suite para un usuario de prueba (patrón que limpia el globalSetup). */
export function newTestUserEmail(prefix: string): string {
  return buildTestUserEmail(prefix, `${Date.now()}-${randomUUID().slice(0, 8)}`);
}

/** Contraseña aleatoria de un usuario de prueba (nunca se imprime). */
export function newTestPassword(): string {
  return `pw-${randomUUID()}`;
}

/**
 * Confirma la cuenta por el flujo real (etapa 3, confirmación de correo activada):
 * lee en Mailpit el correo de confirmación que envía Supabase Auth, extrae el
 * `token_hash` del enlace y lo verifica con `verifyOtp`, como hace `/auth/confirm`.
 */
export async function confirmTestUserEmail(email: string): Promise<void> {
  const message = await waitForEmail(mailpitUrl, email, { subjectIncludes: "Confirma tu cuenta" });
  const link = extractAuthLink(message.html);
  const { error } = await createAnonClient().auth.verifyOtp({ type: "email", token_hash: link.tokenHash });
  if (error) throw new Error(`No se pudo confirmar ${email}: ${error.code ?? error.status ?? "error"}`);
  await deleteEmails(mailpitUrl, [message.id]);
}

/**
 * Registra un usuario nuevo (email único de la suite), confirma su correo con el
 * enlace real de Mailpit e inicia sesión con él.
 */
export async function createTestUser(prefix: string): Promise<TestUser> {
  const email = newTestUserEmail(prefix);
  const password = newTestPassword();

  const signUp = await createAnonClient().auth.signUp({ email, password });
  if (signUp.error) throw new Error(`No se pudo registrar ${email}: ${signUp.error.message}`);
  await confirmTestUserEmail(email);

  const client = createAnonClient();
  const signIn = await client.auth.signInWithPassword({ email, password });
  if (signIn.error || !signIn.data.session) {
    throw new Error(`No se pudo iniciar sesión con ${email}: ${signIn.error?.message ?? "sin sesión"}`);
  }
  const accessToken = signIn.data.session.access_token;
  const loose = createClient<LooseDatabase>(env.supabaseUrl, env.publishableKey, {
    accessToken: async () => accessToken,
  });

  return { id: signIn.data.user.id, email, client, loose, password };
}

/** Lista PostgREST `(a,b,c)` para el filtro `in`. */
function inList(ids: readonly string[]): string {
  return `(${ids.join(",")})`;
}

/**
 * Borra con el propio usuario lo que puede borrar: las suscripciones SIN pagos y las
 * categorías que no usa ninguna suscripción restante. Desde la etapa 6 los pagos no se
 * pueden borrar (D18) y una suscripción con pagos tampoco (D3): esos datos los borra en
 * cascada la limpieza de cuentas del globalSetup al terminar la suite.
 */
export async function deleteDeletableUserData(user: TestUser): Promise<void> {
  const paid = await user.client.from("payments").select("subscription_id").eq("user_id", user.id);
  if (paid.error) throw new Error(`Limpieza: no se pudieron leer los pagos: ${paid.error.message}`);
  const keepSubscriptions = [...new Set(paid.data.map((row) => row.subscription_id))];
  let subscriptions = user.client.from("subscriptions").delete().eq("user_id", user.id);
  if (keepSubscriptions.length > 0) subscriptions = subscriptions.not("id", "in", inList(keepSubscriptions));
  const removedSubscriptions = await subscriptions;
  if (removedSubscriptions.error) {
    throw new Error(`Limpieza de subscriptions fallida: ${removedSubscriptions.error.message}`);
  }

  const used = await user.client
    .from("subscriptions")
    .select("category_id")
    .eq("user_id", user.id)
    .not("category_id", "is", null);
  if (used.error) throw new Error(`Limpieza: no se pudieron leer las categorías en uso: ${used.error.message}`);
  const keepCategories = [...new Set(used.data.flatMap((row) => (row.category_id === null ? [] : [row.category_id])))];
  let categories = user.client.from("categories").delete().eq("user_id", user.id);
  if (keepCategories.length > 0) categories = categories.not("id", "in", inList(keepCategories));
  const removedCategories = await categories;
  if (removedCategories.error) throw new Error(`Limpieza de categories fallida: ${removedCategories.error.message}`);
}

/**
 * Limpieza al terminar un test o una suite: borra lo que el usuario puede borrar
 * (`deleteDeletableUserData`) y cierra la sesión.
 */
export async function deleteAllUserData(user: TestUser): Promise<void> {
  await deleteDeletableUserData(user);
  await user.client.auth.signOut();
}

/** Comprueba que la operación falló con el código de PostgreSQL indicado. */
export function expectPgError(error: PostgrestError | null, code: string): void {
  expect(error, `se esperaba el error ${code}`).not.toBeNull();
  expect(error?.code).toBe(code);
}

/** Códigos de PostgreSQL que se comprueban en los tests. */
export const PG = {
  /** Violación de RLS (WITH CHECK) o falta de privilegios sobre la tabla. */
  insufficientPrivilege: "42501",
  checkViolation: "23514",
  uniqueViolation: "23505",
  foreignKeyViolation: "23503",
  invalidTextRepresentation: "22P02",
} as const;

let sequence = 0;
/** Nombre único dentro de una ejecución. */
export function unique(label: string): string {
  sequence += 1;
  return `${label} ${sequence}-${randomUUID().slice(0, 6)}`;
}

export function categoryInput(overrides: Partial<TablesInsert<"categories">> = {}): TablesInsert<"categories"> {
  return { name: unique("Categoría"), color: "#3b82f6", ...overrides };
}

/** Suscripción mensual válida con ancla 31 (próxima renovación 28/02/2026). */
export function subscriptionInput(
  overrides: Partial<TablesInsert<"subscriptions">> = {},
): TablesInsert<"subscriptions"> {
  return {
    name: unique("Suscripción"),
    amount: 9.99,
    billing_cycle: "monthly",
    start_date: "2026-01-31",
    billing_anchor_day: 31,
    next_billing_date: "2026-02-28",
    ...overrides,
  };
}

/**
 * Fila de pago para intentar escribir DIRECTAMENTE en `payments` (desde la etapa 6 se
 * rechaza siempre con 42501: los pagos se registran con `register_subscription_payment`).
 */
export function paymentInput(
  subscriptionId: string,
  overrides: Partial<TablesInsert<"payments">> = {},
): TablesInsert<"payments"> {
  return {
    subscription_id: subscriptionId,
    amount: 9.99,
    payment_date: "2026-01-31",
    billing_period: "2026-01-31",
    ...overrides,
  };
}

/** Crea una categoría válida como el usuario y la devuelve (lanza si no puede). */
export async function insertCategory(user: TestUser, overrides: Partial<TablesInsert<"categories">> = {}) {
  const { data, error } = await user.client.from("categories").insert(categoryInput(overrides)).select().single();
  if (error) throw new Error(`No se pudo crear la categoría: ${error.message}`);
  return data;
}

export async function insertSubscription(user: TestUser, overrides: Partial<TablesInsert<"subscriptions">> = {}) {
  const { data, error } = await user.client
    .from("subscriptions")
    .insert(subscriptionInput(overrides))
    .select()
    .single();
  if (error) throw new Error(`No se pudo crear la suscripción: ${error.message}`);
  return data;
}

export interface RegisterPaymentArgs {
  subscriptionId: string;
  billingPeriod: string;
  amount: number;
  paymentDate: string;
  notes?: string;
}

/** Llama a la RPC `register_subscription_payment` con el cliente indicado (resultado tal cual). */
export function callRegisterPayment(client: TypedClient, args: RegisterPaymentArgs) {
  return client
    .rpc("register_subscription_payment", {
      p_subscription_id: args.subscriptionId,
      p_billing_period: args.billingPeriod,
      p_amount: args.amount,
      p_payment_date: args.paymentDate,
      p_notes: args.notes,
    })
    .single();
}

/** Comprueba que la RPC falló con el código estable indicado (SQLSTATE P0001 + mensaje). */
export function expectRpcError(error: PostgrestError | null, code: string): void {
  expect(error, `se esperaba el error ${code}`).not.toBeNull();
  expect(error?.code).toBe("P0001");
  expect(error?.message).toBe(code);
}

export interface PaymentOverrides {
  amount?: number;
  payment_date?: string;
  /** Por defecto, la renovación pendiente almacenada (la única que acepta la RPC). */
  billing_period?: string;
  notes?: string;
}

/**
 * Registra un pago como el usuario con la RPC (la única vía desde la etapa 6) y devuelve
 * la fila guardada. Por defecto abona la renovación pendiente de la suscripción, con su
 * importe actual y como fecha de pago la de la renovación (u hoy en Madrid si es futura).
 * La suscripción debe estar activa.
 */
export async function insertPayment(
  user: TestUser,
  subscriptionId: string,
  overrides: PaymentOverrides = {},
): Promise<Tables<"payments">> {
  const subscription = await readSubscription(user.client, subscriptionId);
  if (!subscription) throw new Error(`No se pudo leer la suscripción ${subscriptionId} para registrar el pago`);
  const billingPeriod = overrides.billing_period ?? subscription.next_billing_date;
  const today = todayInMadrid();
  const { data, error } = await callRegisterPayment(user.client, {
    subscriptionId,
    billingPeriod,
    amount: overrides.amount ?? subscription.amount,
    paymentDate: overrides.payment_date ?? (compareIsoDates(billingPeriod, today) > 0 ? today : billingPeriod),
    notes: overrides.notes,
  });
  if (error) throw new Error(`No se pudo registrar el pago: ${error.message}`);
  const payment = await readPayment(user.client, data.payment_id);
  if (!payment) throw new Error(`No se pudo releer el pago ${data.payment_id}`);
  return payment;
}

/** Relee una fila por id con el cliente indicado; `null` si ese cliente no la ve. */
export async function readById(client: TypedClient, table: TableName, id: string) {
  const { data, error } = await client.from(table).select("*").eq("id", id);
  if (error) throw new Error(`No se pudo releer ${table}/${id}: ${error.message}`);
  return data.length === 0 ? null : data[0];
}

/** Número de filas propias del usuario en la tabla (leído con su propio cliente). */
export async function countOwn(user: TestUser, table: TableName): Promise<number> {
  const { count, error } = await user.client
    .from(table)
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id);
  if (error || count === null) throw new Error(`No se pudo contar ${table}: ${error?.message ?? "sin count"}`);
  return count;
}

export async function readCategory(client: TypedClient, id: string) {
  const { data, error } = await client.from("categories").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error(`No se pudo releer la categoría ${id}: ${error.message}`);
  return data;
}

export async function readSubscription(client: TypedClient, id: string) {
  const { data, error } = await client.from("subscriptions").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error(`No se pudo releer la suscripción ${id}: ${error.message}`);
  return data;
}

export async function readPayment(client: TypedClient, id: string) {
  const { data, error } = await client.from("payments").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error(`No se pudo releer el pago ${id}: ${error.message}`);
  return data;
}
