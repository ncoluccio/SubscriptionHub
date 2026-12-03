import { existsSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";

import { purgeE2EAccounts } from "../e2e/global-setup";
import { runTeardownSteps } from "../helpers/teardown-steps";

import { DEV_SERVER_LOG_PATH, NEXT_ENV_BACKUP_PATH, findDevServerErrors } from "./helpers/dev-log";

/** Tiempo sin crecer que se exige al log antes de revisarlo, y plazo máximo de espera. */
const QUIET_MS = 2_000;
const MAX_WAIT_MS = 30_000;

/**
 * La validación de Cache Components se ejecuta tras responder a la petición: espera a
 * que el log deje de crecer (sondeo con plazo máximo) para no revisarlo a medias.
 */
async function waitForQuietLog(logPath: string): Promise<void> {
  const deadline = Date.now() + MAX_WAIT_MS;
  let size = statSync(logPath).size;
  let quietSince = Date.now();
  while (Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 250));
    const current = statSync(logPath).size;
    if (current !== size) {
      size = current;
      quietSince = Date.now();
    } else if (Date.now() - quietSince >= QUIET_MS) {
      return;
    }
  }
}

/** Revisa el log de `next dev`: cualquier error o insight de Next.js hace fallar la ejecución. */
async function checkDevServerLog(): Promise<void> {
  if (!existsSync(DEV_SERVER_LOG_PATH)) throw new Error(`[log del servidor dev] no existe ${DEV_SERVER_LOG_PATH}`);
  await waitForQuietLog(DEV_SERVER_LOG_PATH);

  const errors = findDevServerErrors(readFileSync(DEV_SERVER_LOG_PATH, "utf8"));
  console.info(`[log del servidor dev] errores e insights de Next.js: ${errors.length} (${DEV_SERVER_LOG_PATH})`);
  if (errors.length > 0) {
    const sample = errors.slice(0, 20).join("\n");
    throw new Error(`[log del servidor dev] next dev registró ${errors.length} error(es) o insight(s):\n${sample}`);
  }
}

/** Restaura el `next-env.d.ts` previo (ignorado por git) que `next dev` reescribió. */
function restoreNextEnv(): void {
  if (!existsSync(NEXT_ENV_BACKUP_PATH)) return;
  writeFileSync(path.resolve(process.cwd(), "next-env.d.ts"), readFileSync(NEXT_ENV_BACKUP_PATH));
  rmSync(NEXT_ENV_BACKUP_PATH, { force: true });
}

/**
 * Limpieza de las cuentas de la suite, revisión del log de `next dev` y restauración de
 * `next-env.d.ts`: los tres pasos se ejecutan siempre y, si fallan varios, el error final
 * los incluye todos (H10, issue #7).
 */
export default async function globalTeardown(): Promise<void> {
  await runTeardownSteps([
    { name: "limpieza de las cuentas de prueba", run: () => purgeE2EAccounts("fin") },
    { name: "revisión del log del servidor dev", run: checkDevServerLog },
    { name: "restauración de next-env.d.ts", run: restoreNextEnv },
  ]);
}
