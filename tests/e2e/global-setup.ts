/**
 * globalSetup/globalTeardown de Playwright: borra las cuentas de prueba de la suite
 * (patrón exacto `shub-it-…+…@example.test`, aquí `shub-it-e2e-…`) al inicio y al final,
 * con la misma función y las mismas salvaguardas que la integración: solo en el
 * Supabase LOCAL que usa la CLI (TESTING_GUIDELINES §1.1). Sin configuración de
 * Supabase (smoke contra una URL remota) no hace nada.
 */
import { purgeSuiteTestUsers } from "../integration/helpers/test-users-cleanup";
import { loadTestEnvFile, resolveSupabaseTestEnv } from "../helpers/test-env";

export function purgeE2EAccounts(moment: "inicio" | "fin"): void {
  loadTestEnvFile();
  const configured = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim(),
  );
  if (!configured) {
    console.warn(`[limpieza E2E ${moment}] omitida: sin configuración de Supabase.`);
    return;
  }
  const result = purgeSuiteTestUsers(resolveSupabaseTestEnv(process.env));
  if (result.purged) {
    console.info(`[limpieza E2E ${moment}] cuentas de prueba de la suite borradas (Supabase local): ${result.deleted}`);
  } else {
    console.warn(`[limpieza E2E ${moment}] omitida: ${result.reason}`);
  }
}

export default function globalSetup(): void {
  purgeE2EAccounts("inicio");
}
