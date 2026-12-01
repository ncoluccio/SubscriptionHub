/**
 * `globalSetup` de `npm run test:integration`: borra las cuentas de prueba de la
 * suite al inicio (huérfanas de ejecuciones interrumpidas) y al final (teardown).
 * Solo actúa contra el Supabase LOCAL; ver `helpers/test-users-cleanup.ts`.
 */
import { loadTestEnvFile, resolveSupabaseTestEnv } from "../helpers/test-env";

import { purgeSuiteTestUsers } from "./helpers/test-users-cleanup";

function purge(moment: "inicio" | "fin"): void {
  loadTestEnvFile();
  const result = purgeSuiteTestUsers(resolveSupabaseTestEnv(process.env));
  if (result.purged) {
    console.info(`[limpieza ${moment}] cuentas de prueba de la suite borradas (Supabase local): ${result.deleted}`);
  } else {
    console.warn(`[limpieza ${moment}] omitida: ${result.reason}`);
  }
}

export function setup(): void {
  purge("inicio");
}

export function teardown(): void {
  purge("fin");
}
