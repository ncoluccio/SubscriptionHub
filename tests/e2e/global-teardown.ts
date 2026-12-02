import { existsSync, readFileSync } from "node:fs";

import { loadTestEnvFile } from "../helpers/test-env";

import { purgeE2EAccounts } from "./global-setup";
import { findExpectedWarnings, findServerErrors, getServerLogPath } from "./helpers/server-log";

/**
 * Revisa el log de `next start` de esta ejecución: cualquier error del servidor
 * durante los E2E hace fallar la suite (criterio "sin errores internos").
 */
function checkServerLog(): void {
  loadTestEnvFile();
  const logPath = getServerLogPath(process.env.E2E_BASE_URL?.trim() || "http://localhost:3000");
  if (!logPath) {
    console.info("[log del servidor E2E] omitido: destino remoto.");
    return;
  }
  if (!existsSync(logPath)) throw new Error(`[log del servidor E2E] no existe ${logPath}`);

  const log = readFileSync(logPath, "utf8");
  const errors = findServerErrors(log);
  const warnings = findExpectedWarnings(log);
  console.info(
    `[log del servidor E2E] errores: ${errors.length}; avisos esperados (cookies manipuladas): ${warnings.length} (${logPath})`,
  );
  if (errors.length > 0) {
    const sample = errors.slice(0, 10).join("\n");
    throw new Error(`[log del servidor E2E] el servidor registró ${errors.length} error(es):\n${sample}`);
  }
}

export default function globalTeardown(): void {
  try {
    purgeE2EAccounts("fin");
  } finally {
    checkServerLog();
  }
}
