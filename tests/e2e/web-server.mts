/**
 * Servidor de la app para los E2E (lo lanza el `webServer` de playwright.config.ts):
 * `npm run build` y después `npm run start -- --port <puerto>`, reenviando su salida a
 * la consola y copiando la de `next start` al log que indica `E2E_SERVER_LOG`, que el
 * teardown revisa en busca de errores (tests/e2e/helpers/server-log.ts).
 *
 * Se ejecuta directamente con Node (>= 24, eliminación de tipos), sin dependencias. El
 * puerto es obligatorio: lo calcula playwright.config.ts a partir de `resolveE2EBaseUrl`
 * (tests/helpers/test-env.ts), sin repetir aquí el valor por defecto (issue #14).
 * Playwright termina el árbol de procesos al acabar (grupo de procesos en Linux,
 * `taskkill /T` en Windows).
 */
import { spawn } from "node:child_process";
import { appendFileSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

const port = process.argv[2]?.trim();
const logPath = process.env.E2E_SERVER_LOG;
if (!port || !logPath) {
  console.error("[servidor E2E] uso: node tests/e2e/web-server.mts <puerto>, con E2E_SERVER_LOG (ruta del log).");
  process.exit(1);
}

mkdirSync(path.dirname(logPath), { recursive: true });
// El log empieza vacío en cada ejecución: nunca se revisa la salida de una anterior.
writeFileSync(logPath, "");

function run(command: string, capture: boolean): Promise<number> {
  return new Promise((resolve) => {
    const child = spawn(command, { shell: true, stdio: ["ignore", "pipe", "pipe"], env: process.env });
    const forward = (target: NodeJS.WriteStream) => (chunk: Buffer) => {
      target.write(chunk);
      if (capture && logPath) appendFileSync(logPath, chunk);
    };
    child.stdout.on("data", forward(process.stdout));
    child.stderr.on("data", forward(process.stderr));
    child.on("exit", (code) => resolve(code ?? 1));
  });
}

const buildCode = await run("npm run build", false);
if (buildCode !== 0) process.exit(buildCode);
process.exit(await run(`npm run start -- --port ${port}`, true));
