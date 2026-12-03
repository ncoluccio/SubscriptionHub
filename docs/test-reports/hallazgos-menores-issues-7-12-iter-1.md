## Informe Testing
Veredicto: PASS
Tarea: F.1 — Hallazgos menores pendientes: issues #7 (H7–H12) y #12 (H4)
Iteración: 1
Rama revisada: fix/pending-minor-findings
Commit base (HEAD): 2900f40 (= develop) — Estado del árbol: cambios sin commit (19 modificados + 3 nuevos de Develop/Orchestrator; Testing añade la modificación de `tests/integration/testing-adversarial.test.ts`)

### Comprobaciones ejecutadas (salida real)
| Comando | Resultado | Detalle |
|---|---|---|
| `git branch --show-current` | OK | `fix/pending-minor-findings` (ni `main` ni `develop`) |
| `git status` / `git log --oneline develop..HEAD` | OK | Sin commits propios (HEAD = develop = 2900f40); cambios sin commit: los 19+3 del handoff |
| `git rev-parse main` / `git diff develop main --stat` | OK | `main` = 04cda6f (igual que el brief). `git diff develop main --stat` no vacío (174 archivos): es lo integrado en `develop` (etapas 1–4) que aún no está en `main` por falta de autorización; no hay cambios nuevos en `main` |
| `git diff develop...HEAD --stat` / `git diff --stat` | OK | Vacío / 19 archivos +402 −47 (antes de mi cambio) + 3 sin seguimiento |
| `git ls-files \| grep -E '(^\|/)\.env'` | OK | Solo `.env.example` y `.env.test.example`; `.env.local` y `.env.test.local` ignorados |
| Hashes `.env.local` / `.env.test.local` | OK | a8f96614… / 4a342605… al inicio y al final |
| `npm ci --dry-run` (exclusión: sin `npm ci` real) | OK | Sin errores; `package-lock.json` sha256 face9b7d… sin cambios; `git diff` de `package.json`/lock vacío |
| `npx supabase db reset` | OK | Aplica `20261203120000_categories_insert_columns.sql` + seed; conteos usuarios/categorías/suscripciones/pagos 2/20/13/13 |
| `npx supabase db lint --fail-on warning` | OK | exit 0, «No schema errors found» |
| `npm run db:types` + `git status src/types/` | OK | exit 0, sin diff |
| `npm run lint` / `npm run typecheck` / `npm run format:check` | OK | exit 0 / 0 / 0 (también tras mi cambio de test: prettier y eslint del archivo OK) |
| `npm run test` | OK | 28 archivos, 591 passed, 0 failed |
| `npm run test:coverage` | OK | 100 % statements (241/241), branches (188/188), functions (51/51), lines (202/202) |
| `npm run test:db` | OK | 1 archivo, 60 tests, PASS |
| `npm run test:integration` ×2 sin reset | OK | Ejec. 1: 8 archivos, 206 passed / 0 failed; ejec. 2: 206/0. Limpieza inicio 0 / fin 31 en ambas; conteos 2/20/13/13 después de cada una |
| `E2E_BASE_URL=http://localhost:3201 npm run test:e2e` ×3 seguidas | OK | 62 passed / 0 failed / 0 flaky en las tres (1.4m, 1.4m, 1.2m); log del servidor: errores 0/0/0; avisos esperados 13/14/19; avisos H9 1/2/1; limpieza fin 39 |
| `npm run test:dev` (3100) | OK | 3 passed; log dev: 0 errores/insights; limpieza fin 2 |
| `npm run build` | OK | exit 0; 14 páginas generadas, 12 rutas + proxy |
| YAML de CI (`npx js-yaml .github/workflows/ci.yml`) | OK | Parsea; condiciones del job e2e verificadas (ver H11) |
| Prueba REST H4 (sesión de `ana@example.test`, clave publicable) | OK | Ver criterios |
| Prueba forzada H10 | OK | Ver criterios; archivos restaurados verificados por sha256 |
| Escaneo de secretos del diff | OK | Sin claves, tokens ni JWT; la única coincidencia es texto de ARCHITECTURE que menciona `service_role` |
| Estado final | OK | Supabase reseteado (2/20/13/13); puertos 3000/3100/3201 libres; sin servidores ni tareas en segundo plano |

### Criterios de aceptación
- [x] H4 (#12) — Migración `revoke insert on public.categories from authenticated; grant insert (user_id, name, color)`. pgTAP 60/60 (tabla SELECT, DELETE; `id`/`created_at`/`updated_at` solo SELECT). Integración: describe «columnas protegidas al crear (H4)» en verde. Prueba REST independiente: POST con `id`, con `created_at`, con `updated_at` → HTTP 403 `42501`, Content-Range 10 antes y después (sin filas); upsert `merge-duplicates` con id de una categoría propia → 42501; upsert `ignore-duplicates` con id nuevo → 42501; `user_id` ajeno → 42501 por RLS; POST normal (`name`,`color`) y con `user_id` propio → 201 con id generado y `created_at = updated_at`. `subscriptions`/`payments` sin cambios en el diff. La Server Action de categorías inserta solo `{ name, color }` (actions.ts:73) y los E2E de categorías pasan. Patrón documentado en ARCHITECTURE §3/§10.6 y ROADMAP etapas 5–6.
- [x] H7 (#7) — Documentado en ARCHITECTURE §4.8 como riesgo residual aceptado, sin retardos artificiales; mitigación en etapa 10.
- [x] H8 (#7) — Texto precisado (una vez por instancia del módulo, hasta dos en `next start`) en `site-url.ts` y ARCHITECTURE §4.8.
- [x] H9 (#7) — `getRegisterRateLimitWarning`: texto fijo, solo `code` validado con `^[a-z0-9_]{1,64}$`, sin «Error»/«⨯»; tests unitarios. En las 3 ejecuciones E2E aparece `[auth] Registro limitado por Supabase Auth (429); se muestra la respuesta neutra. Código: over_email_send_rate_limit` (1/2/1 veces), sin email ni datos personales, contado entre los avisos esperados y con 0 errores. Expresión anclada en `EXPECTED_WARNINGS` solo para ese código.
- [x] H10 (#7) — `runTeardownSteps` en ambos teardowns. Prueba forzada: copia de seguridad de `tests/e2e/global-teardown.ts`, `tests/dev/global-teardown.ts` y los logs; limpieza sustituida temporalmente por un `throw` y una línea `Error:`/`⨯` añadida a cada log; ejecución real de los teardowns (jiti): ambos lanzan `AggregateError` con `errors.length = 2` y mensaje «[teardown] fallaron 2 pasos: - limpieza de las cuentas de prueba: … - revisión del log del servidor E2E|dev: …». Con solo el log fallando se relanza el error original sin agregar. Restaurados: sha256 idénticos a los iniciales (815a64c7…, 3bb14d01…, logs 346f40bc…, 6855e37d…).
- [x] H11 (#7) — `id: playwright-install`; paso `test:dev` con `if: ${{ !cancelled() && steps.playwright-install.outcome == 'success' }}`; los dos artefactos con `if: ${{ !cancelled() }}` (el dev con `if-no-files-found: ignore`); parada de Supabase `always()`. Efecto real solo visible en el PR.
- [x] H12 (#7) — `EXPECTED_BROWSER_CONSOLE_ERRORS` vacía y justificada; un insight nunca se excusa; todo `console.error` no listado sigue contando; `dev-validation.spec.ts` usa la lista por defecto; tests unitarios en `dev-check.test.ts`.
- [x] `rebaseAuthLink` (decisión 2 del Orchestrator) — Solo acepta enlaces con ruta `/auth/confirm` (lanza en otro caso), conserva ruta y query (`token_hash`, `type`, `next`) y toma únicamente el origen de `E2E_BASE_URL` (variable de la suite): nunca abre el origen del enlace ni uno arbitrario. En CI `E2E_BASE_URL` = `http://localhost:3000` = Site URL, la salida es idéntica (test unitario «no cambia nada si…»). Evidencia: con el puerto 3000 libre, los E2E de confirmación/recuperación pasan contra 3201.
- [x] Sin regresiones — todas las comprobaciones anteriores en verde; sin secretos.

### Hallazgos
- [H1][menor] tests/e2e/helpers/auth.ts:111 — el valor por defecto de `E2E_BASE_URL` (`http://localhost:3000`) se repite en `playwright.config.ts:11` y `tests/e2e/global-teardown.ts:15`. Si alguno cambia, `rebaseAuthLink` podría apuntar a un servidor distinto del de la suite.
  Reproducción: revisión de código.
  Esperado: una sola fuente del valor por defecto / Obtenido: tres copias iguales.
  Sugerencia: exportar una constante compartida (p. ej. en `tests/helpers/test-env.ts`). No bloquea.

### Tests añadidos
- tests/integration/testing-adversarial.test.ts: el test del upsert con `ignoreDuplicates` sobre una categoría de Ana ahora espera el rechazo `42501` (`data` null), mantiene las relecturas (la categoría de Ana no cambia; Bruno no la ve) y comprueba además que no se crea ninguna categoría con ese nombre (decisión 1 del Orchestrator).

### Archivos modificados por Testing
- tests/integration/testing-adversarial.test.ts
- docs/test-reports/hallazgos-menores-issues-7-12-iter-1.md
- Temporales para H10 (`tests/e2e/global-teardown.ts`, `tests/dev/global-teardown.ts`, `test-logs/*.log`) restaurados y verificados por sha256.
