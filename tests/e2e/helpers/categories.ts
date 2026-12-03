/**
 * Preparación de datos de los E2E de categorías. Opera con el cliente del PROPIO
 * usuario de prueba (clave publicable + `signInWithPassword`, RLS aplicada), nunca con
 * service_role: sirve para crear suscripciones de prueba (todavía no hay pantalla de
 * suscripciones, etapa 5) y para comprobar en la BD lo que muestra la interfaz.
 */
import { expect, type Locator, type Page } from "@playwright/test";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/types/database";

import { loadTestEnvFile, resolveSupabaseTestEnv } from "../../helpers/test-env";

import type { E2EAccount } from "./auth";

loadTestEnvFile();
const env = resolveSupabaseTestEnv(process.env);

export type UserClient = SupabaseClient<Database>;

/** Cliente de Supabase con la sesión del usuario de prueba. */
export async function signInClient(account: E2EAccount): Promise<UserClient> {
  const client = createClient<Database>(env.supabaseUrl, env.publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { error } = await client.auth.signInWithPassword(account);
  if (error) throw new Error(`No se pudo iniciar sesión en el cliente de datos: ${error.code ?? "error"}`);
  return client;
}

/** Categoría del usuario por nombre exacto (o `null`). */
export async function findCategory(client: UserClient, name: string) {
  const { data, error } = await client.from("categories").select("id, name, color, user_id").eq("name", name);
  if (error) throw new Error(`No se pudo leer la categoría: ${error.message}`);
  return data[0] ?? null;
}

/** Crea una suscripción mensual vinculada a la categoría indicada (fixture). */
export async function addSubscriptionToCategory(client: UserClient, categoryId: string, name = "Suscripción E2E") {
  const { error } = await client.from("subscriptions").insert({
    category_id: categoryId,
    name,
    amount: 9.99,
    billing_cycle: "monthly",
    start_date: "2026-01-31",
    billing_anchor_day: 31,
    next_billing_date: "2026-02-28",
  });
  if (error) throw new Error(`No se pudo crear la suscripción de prueba: ${error.message}`);
}

/** Borra todas las categorías del usuario (para comprobar el estado vacío). */
export async function deleteAllCategories(client: UserClient, userId: string): Promise<void> {
  const { error } = await client.from("categories").delete().eq("user_id", userId);
  if (error) throw new Error(`No se pudieron borrar las categorías: ${error.message}`);
}

/** Lista de categorías de la página. */
export function categoryList(page: Page): Locator {
  return page.getByRole("main").getByRole("list", { name: "Categorías" });
}

/** Tarjeta de una categoría por su nombre exacto. */
export function categoryItem(page: Page, name: string): Locator {
  return categoryList(page)
    .getByRole("listitem")
    .filter({ has: page.getByText(name, { exact: true }) });
}

/** Nombres de las categorías visibles, en el orden de la página. */
export async function visibleCategoryNames(page: Page): Promise<string[]> {
  // Cada tarjeta muestra el nombre en la primera línea y el número de suscripciones debajo.
  const texts = await categoryList(page).getByRole("listitem").allInnerTexts();
  return texts.map((text) => text.split("\n")[0]?.trim() ?? "");
}

/** Abre el menú de acciones de una categoría y elige una acción. */
export async function chooseCategoryAction(page: Page, name: string, action: "Editar" | "Eliminar"): Promise<void> {
  await page.getByRole("button", { name: `Acciones de ${name}`, exact: true }).click();
  await page.getByRole("menuitem", { name: action }).click();
}

/** Espera a que el listado muestre el texto del contador. */
export async function expectCount(page: Page, text: string): Promise<void> {
  await expect(page.getByRole("main").getByText(text, { exact: true })).toBeVisible();
}
