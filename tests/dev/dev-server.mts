/**
 * Servidor de la app para la comprobación del modo dev (lo lanza el `webServer` de
 * playwright.dev.config.ts): `npm run dev -- --port <puerto>`, reenviando su salida a la
 * consola y copiándola al log que indica `DEV_CHECK_SERVER_LOG`, que el teardown revisa
 * (tests/dev/helpers/dev-log.ts). Antes guarda una copia de `next-env.d.ts` (que
 * `next dev` reescribe) para que el teardown la restaure.
 *
 * Se ejecuta directamente con Node (>= 24, eliminación de tipos), sin dependencias. El
 * puerto es obligatorio: lo calcula playwright.dev.config.ts con `resolveDevCheckPort`
 * (tests/helpers/test-env.ts), sin repetir aquí el valor por defecto (issue #17).
 * Playwright termina el árbol de procesos al acabar (grupo de procesos en Linux,
 * `taskkill /T` en Windows).
 */
import { spawn } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

const port = process.argv[2]?.trim();
if (!port) {
  console.error(
    "[servidor dev] uso: node tests/dev/dev-server.mts <puerto>, con DEV_CHECK_SERVER_LOG, DEV_CHECK_NEXT_ENV_BACKUP y DEV_CHECK_DIST_DIR.",
  );
  process.exit(1);
}
const logPath = process.env.DEV_CHECK_SERVER_LOG;
const backupPath = process.env.DEV_CHECK_NEXT_ENV_BACKUP;
if (!logPath || !backupPath || !process.env.DEV_CHECK_DIST_DIR) {
  console.error("[servidor dev] faltan DEV_CHECK_SERVER_LOG, DEV_CHECK_NEXT_ENV_BACKUP o DEV_CHECK_DIST_DIR.");
  process.exit(1);
}

mkdirSync(path.dirname(logPath), { recursive: true });
// El log empieza vacío en cada ejecución: nunca se revisa la salida de una anterior.
writeFileSync(logPath, "");

const nextEnvPath = path.resolve(process.cwd(), "next-env.d.ts");
rmSync(backupPath, { force: true });
if (existsSync(nextEnvPath)) writeFileSync(backupPath, readFileSync(nextEnvPath));

const child = spawn(`npm run dev -- --port ${port}`, {
  shell: true,
  stdio: ["ignore", "pipe", "pipe"],
  env: process.env,
});
const forward = (target: NodeJS.WriteStream) => (chunk: Buffer) => {
  target.write(chunk);
  appendFileSync(logPath, chunk);
};
child.stdout.on("data", forward(process.stdout));
child.stderr.on("data", forward(process.stderr));
child.on("exit", (code) => process.exit(code ?? 1));
