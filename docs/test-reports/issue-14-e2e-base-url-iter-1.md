## Informe Testing

Veredicto: PASS
Tarea: F.2 — Valor por defecto de E2E_BASE_URL duplicado (issue GitHub #14)
Iteración: 1
Rama revisada: fix/e2e-base-url-constant
Commit base (HEAD): 006b39b — Estado del árbol: cambios sin commit: M playwright.config.ts, M tests/e2e/global-teardown.ts, M tests/e2e/helpers/auth.ts, M tests/e2e/web-server.mts, M tests/helpers/test-env.ts, ?? tests/unit/e2e-base-url.test.ts (Develop), ?? tests/unit/testing-e2e-base-url-single-source.test.ts (Testing)

### Comprobaciones ejecutadas (salida real)

| Comando | Resultado | Detalle |
|---|---|---|
| `git branch --show-current` | OK | `fix/e2e-base-url-constant` (no es main ni develop) |
| `git status` | OK | 5 modificados + 1 test nuevo de Develop (antes de mis cambios) |
| `git log --oneline develop..HEAD` | OK | vacío (HEAD = develop = 006b39b) |
| `git rev-parse main` | OK | `04cda6f01e31…` = brief |
| `git diff develop main --stat` | OK | 178 archivos: develop por delante de main (etapas 2-4 no integradas en main); main sin cambios respecto al brief |
| `git diff develop...HEAD --stat` / `git diff --stat` | OK | vacío / 5 archivos, +35 −12 |
| `git ls-files \| grep -E '(^\|/)\.env'` | OK | solo `.env.example`, `.env.test.example` |
| `sha256sum .env.local` | OK | `a8f96614…` igual al inicio y al final |
| `npm ci --dry-run` | OK | exit 0 (`npm ci` real excluido por el brief) |
| grep `localhost:3000` / `"3000"` / `E2E_BASE_URL` / `DEV_CHECK_PORT` / `3100` (sin node_modules/.next) | OK | única definición del valor por defecto E2E en código: `tests/helpers/test-env.ts:47`. Resto: `src/lib/site-url.ts:19` (DEFAULT_SITE_URL, otro concepto), `.env.example`/`.env.test.example`/`ci.yml:115-116` (valores explícitos), comentarios en mailpit.ts y auth.ts:117, datos de ejemplo en tests/unit. `DEV_CHECK_PORT`: `playwright.dev.config.ts:30` y `tests/dev/dev-server.mts:16` (ver H2) |
| `node tests/e2e/web-server.mts` (sin argumento ni E2E_SERVER_LOG) | OK | mensaje de uso, exit 1 |
| `E2E_SERVER_LOG=test-logs/tmp-x.log node tests/e2e/web-server.mts` | OK | mensaje de uso, exit 1, no crea el log |
| ídem con puerto `"  "` | OK | mensaje de uso, exit 1 |
| `npm run lint` | OK | exit 0 (también tras añadir mi test) |
| `npm run format:check` | OK | «All matched files use Prettier code style!» |
| `npm run typecheck` | OK | exit 0 |
| `npm run test` | OK | Develop: 29 archivos, 599 passed. Tras mi test: 30 archivos, 608 passed, 0 fallidos |
| `npm run test:coverage` | OK | 30 archivos, 608 passed, exit 0 (umbral cumplido) |
| `npm run test:integration` | OK | 8 archivos, 206 passed, 0 fallidos; limpieza 31 cuentas |
| `E2E_BASE_URL=http://localhost:3201 npm run test:e2e` (1.ª) | OK | 62 passed (1.2m), exit 0; log servidor: errores 0, avisos esperados 14; log muestra `next start --port 3201` |
| `E2E_BASE_URL=http://localhost:3201 npm run test:e2e` (2.ª) | OK | 62 passed (1.2m), exit 0; errores 0, avisos esperados 13; `next start --port 3201` |
| `npm run test:dev` | OK | 3 passed (1.7m), exit 0; errores e insights de Next.js: 0 |
| `npm run build` | OK | exit 0, «Compiled successfully» |
| `npx supabase db reset` | OK | «Finished supabase db reset» |
| Puertos 3000/3100/3201 tras terminar | OK | nada escuchando |
| Búsqueda de secretos en el diff y tests nuevos (service_role, eyJ…, sk_, secret) | OK | sin coincidencias reales (solo el contexto `fillSecret` del hunk) |

Los avisos del log E2E son los 12-14 esperados de `@supabase/ssr` (cookies manipuladas) y del límite de registro; el teardown los clasifica como esperados.

### Criterios de aceptación

- [x] Una sola definición del valor por defecto — `DEFAULT_E2E_BASE_URL` en `tests/helpers/test-env.ts:47`; `DEFAULT_E2E_PORT` derivado de ella; grep independiente sin otras copias en código de tests/configs.
- [x] Todos los consumidores la usan — `playwright.config.ts` (baseURL y puerto de reserva del webServer), `tests/e2e/global-teardown.ts`, `tests/e2e/helpers/auth.ts` (rebaseAuthLink) usan `resolveE2EBaseUrl`/`DEFAULT_E2E_PORT`; `web-server.mts` ya no tiene valor propio. Fijado por mi test de regresión.
- [x] Test unitario (incluido trim y vacío) — `tests/unit/e2e-base-url.test.ts`: 8 tests (definida, espacios, sin definir, vacía, solo espacios, process.env, puerto derivado, config = resolve).
- [x] Sin cambios de comportamiento salvo lo justificado — misma expresión `trim() || default`; mismo puerto de reserva. Único cambio: `web-server.mts` exige el puerto; aceptable porque Playwright siempre lo pasa (`target.port || DEFAULT_E2E_PORT` nunca es vacío; comprobado por mi test para URL definida, vacía y sin definir) y porque Node ejecuta el script directamente y no puede importar `test-env.ts`. Fallar con mensaje de uso es preferible a un valor por defecto que podría divergir.
- [x] Sin regresiones — lint, format:check, typecheck, test, test:coverage, test:integration, test:e2e ×2 en 3201 (log sin errores), test:dev y build en verde.

### Hallazgos

- [H1][menor] `playwright.config.ts:64` — Preexistente (no introducido por esta tarea): si `E2E_BASE_URL` es una URL local sin puerto explícito (p. ej. `http://localhost`), `target.port` es `""`, el servidor arranca en `DEFAULT_E2E_PORT` (3000) pero Playwright espera en `url: baseURL` (puerto 80) y los tests navegan a ese origen.
  Reproducción: `E2E_BASE_URL=http://localhost npm run test:e2e`.
  Esperado: servidor y baseURL en el mismo puerto, o error claro. / Obtenido: discrepancia (timeout del webServer o servidor equivocado).
  Sugerencia: exigir puerto explícito en destinos locales (error con mensaje) o usar como puerto la propia URL; no bloquea.
- [H2][menor] `tests/dev/dev-server.mts:16` y `playwright.dev.config.ts:30` — Duplicación análoga del valor por defecto de `DEV_CHECK_PORT` (`?? "3100"` y `|| "3100"`). Riesgo bajo: `playwright.dev.config.ts:58` siempre pasa el puerto, así que el `?? "3100"` es una reserva muerta que solo se usaría al lanzar el script a mano; aun así puede divergir. Sugerencia: aplicar el mismo patrón (puerto obligatorio en `dev-server.mts`, constante única). Fuera del alcance de la issue #14; no bloquea.
- [H3][menor] `tests/unit/e2e-base-url.test.ts:25` — En el `it.each` se repite `resolveE2EBaseUrl({})` en cada caso (redundante, inofensivo).

### Tests añadidos

- `tests/unit/testing-e2e-base-url-single-source.test.ts` (9 tests): el literal por defecto aparece una sola vez en `test-env.ts` (sin comentarios); `playwright.config.ts`, `global-teardown.ts` y `helpers/auth.ts` llaman a `resolveE2EBaseUrl(` y no contienen la URL, el puerto por defecto ni `E2E_BASE_URL?.trim()`; `web-server.mts` sin puerto por defecto propio; con `E2E_BASE_URL` definida, vacía o sin definir, el `webServer.command` de Playwright pasa exactamente el puerto de la baseURL resultante (nunca vacío); sin `E2E_BASE_URL` el puerto es `DEFAULT_E2E_PORT`. Verificado que fallaría con el código de develop (cada consumidor contenía `localhost:3000` en código).

### Archivos modificados por Testing

- `tests/unit/testing-e2e-base-url-single-source.test.ts` (nuevo)
- `docs/test-reports/issue-14-e2e-base-url-iter-1.md` (este informe)
