## Informe Testing

Veredicto: PASS
Tarea: F.3 — Puertos por defecto de E2E y modo dev (issue GitHub #17)
Iteración: 1
Rama revisada: fix/test-server-ports
Commit base (HEAD): 8accb81 — Estado del árbol: cambios sin commit: M .env.test.example, M docs/ARCHITECTURE.md, M docs/TESTING_GUIDELINES.md, M playwright.config.ts, M playwright.dev.config.ts, M tests/dev/dev-server.mts, M tests/helpers/test-env.ts, M tests/unit/e2e-base-url.test.ts, ?? tests/unit/dev-check-port.test.ts (Develop); ?? tests/unit/testing-test-server-ports.test.ts, ?? este informe (Testing)

### Comprobaciones ejecutadas (salida real)

| Comando | Resultado | Detalle |
|---|---|---|
| `git branch --show-current` | OK | `fix/test-server-ports` (no es main ni develop) |
| `git status` | OK | 8 modificados + 1 nuevo de Develop (antes de mis cambios) |
| `git log --oneline develop..HEAD` / `git diff develop...HEAD --stat` | OK | vacíos (HEAD = develop = 8accb81) |
| `git rev-parse main` | OK | `04cda6f01e31…` = brief |
| `git diff develop main --stat` | OK | 181 archivos: develop por delante de main (etapas 2-4 no integradas en main, igual que en revisiones anteriores); main sin cambios |
| `git diff --stat` | OK | 8 archivos, +147 −17 (coincide con el handoff) |
| `git ls-files \| grep -E '(^\|/)\.env'` | OK | solo `.env.example`, `.env.test.example` |
| `sha256sum .env.local` | OK | `a8f96614…` igual al inicio y al final |
| `npm ci --dry-run` | OK | exit 0 (`npm ci` real excluido por el brief) |
| grep de `3100` / `localhost:3000` / `"3000"` / `DEFAULT_DEV_CHECK_PORT` / `DEFAULT_E2E_PORT` (sin node_modules, .next, docs) | OK | Valores por defecto en código: solo `tests/helpers/test-env.ts:50` (`DEFAULT_E2E_BASE_URL`) y `:84` (`DEFAULT_DEV_CHECK_PORT`). Resto: `src/lib/site-url.ts:19` (otro concepto), `supabase/config.jsonc`, `.env*.example`, `ci.yml:115-116`, README (valores explícitos/documentación), datos de ejemplo en tests. `dev-server.mts` y `playwright.dev.config.ts` ya no tienen `"3100"` |
| `node tests/dev/dev-server.mts` (y con `"  "`) | OK | `[servidor dev] uso: node tests/dev/dev-server.mts <puerto>, …`; exit 1 en ambos |
| `E2E_BASE_URL=http://localhost npx playwright test --list` | OK | exit 1, `Error: E2E_BASE_URL apunta a un servidor local sin puerto explícito ("http://localhost"). Indica el puerto … E2E_BASE_URL=http://localhost:3201 (no se admiten los puertos predeterminados 80/443), o deja la variable vacía para usar http://localhost:3000.` |
| `E2E_BASE_URL=http://localhost:3201 npx playwright test --list` | OK | `Total: 62 tests in 9 files` |
| `DEV_CHECK_PORT=abc npx playwright test --config playwright.dev.config.ts --list` | OK | exit 1, `Error: DEV_CHECK_PORT no es un puerto válido ("abc"): debe ser un entero entre 1 y 65535 (p. ej. 3101), o deja la variable vacía para usar 3100.` Sin la variable: `Total: 3 tests in 1 file` |
| `npm run lint` | OK | exit 0 |
| `npm run format:check` | OK | exit 0 (mi test nuevo necesitó `prettier --write` antes; solo mi archivo) |
| `npm run typecheck` | OK | exit 0 |
| `npm run test` | OK | 32 archivos; 665 aprobados, 0 fallidos, 0 omitidos (643 previos + 22 de Testing). Los 6 `it.skipIf` se ejecutan (verbose de los 2 archivos: 43 passed, ninguno omitido) |
| `npm run test:coverage` | OK | 665 aprobados; Lines 100 % (202/202), Statements 100 %, Branches 100 %, Functions 100 %; exit 0 |
| `npm run test:integration` | OK | 8 archivos, 206 aprobados, 0 fallidos, 0 omitidos; limpieza inicio 0 / fin 31 |
| `E2E_BASE_URL=http://localhost:3201 npm run test:e2e` (1.ª) | OK | 62 aprobados, 0 fallidos, 0 omitidos, 0 flaky (1,5 min); `next start --port 3201`; log: errores 0, avisos esperados 14 (12 cookies manipuladas + 2 `over_email_send_rate_limit`); limpieza fin 39 |
| `E2E_BASE_URL=http://localhost:3201 npm run test:e2e` (2.ª) | OK | 62 aprobados, 0 fallidos, 0 omitidos, 0 flaky (1,4 min); `next start --port 3201`; errores 0, avisos 14 (12 + 2); limpieza fin 39 |
| `npm run test:dev` | OK | 3 aprobados (1,9 min); `next dev --port 3100`; errores e insights 0; limpieza fin 2 |
| `npm run build` | OK | exit 0 |
| `npx supabase db reset` (al terminar) | OK | `Finished supabase db reset on branch fix/test-server-ports.` |
| `netstat` 3000/3100/3201 | OK | nada escuchando al terminar |
| Búsqueda de secretos en `git diff` y tests nuevos | OK | sin claves/tokens; solo líneas de contexto que mencionan que no se usa `service_role` |

### Criterios de aceptación

- [x] H1 resuelto — `playwright.config.ts` usa `requireLocalE2EPort(baseURL)` para destino local; sin puerto (y con :80/:443) la carga falla con mensaje claro en español (`--list` exit 1); con `:3201` el servidor arranca en 3201 (`next start --port 3201` en el log de ambas ejecuciones). Uso normal (variable vacía/sin definir → 3000) y CI (`http://localhost:3000`) sin cambios; URL remota sin `webServer`. Cubierto además por `tests/unit/testing-test-server-ports.test.ts` sin depender de `.env.test.local`.
- [x] H2 resuelto — `DEFAULT_DEV_CHECK_PORT` es la única definición (grep); `playwright.dev.config.ts` usa `resolveDevCheckPort` (trim, entero 1–65535, normaliza `03103`); `dev-server.mts` exige el puerto (exit 1 con uso, comprobado a mano).
- [x] H3 resuelto — el `it.each` de valores vacíos ya no repite `resolveE2EBaseUrl({})`; es un `it` aparte.
- [x] Sin cambios de comportamiento en el uso normal — `test:e2e` (con puerto explícito), `test:dev` (3100 por defecto) y los tests de valor por defecto en verde.
- [x] Tests unitarios — `tests/unit/dev-check-port.test.ts` y ampliación de `tests/unit/e2e-base-url.test.ts`, en verde y sin omitir.
- [x] Sin regresiones — lint, format:check, typecheck, test, test:coverage, test:integration, test:e2e ×2 (3201, log sin errores), test:dev (3100), build: todos en verde.

### Puntos pedidos por el Orchestrator

1. **`it.skipIf(skip)` (6 tests).** Hoy se ejecutan siempre: `.env.test.local` local solo define `SUPABASE_ENV`, `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (comprobados solo los nombres), y en CI el job de unitarios no tiene `.env.test.local` (y los generados en los jobs de integración/E2E tampoco definen esas variables). Aun así, el salto es evitable: la carga del config se puede aislar de `.env.test.local` con `vi.doMock("../helpers/test-env", …)` sustituyendo solo `loadTestEnvFile`, sin tocar código de aplicación. Lo he verificado (un test temporal, ya borrado, en el que el `loadTestEnvFile` simulado fijaba una URL remota mostró que el config usa la función simulada) y he añadido `tests/unit/testing-test-server-ports.test.ts`, que cubre el mismo cableado (y más casos) y se ejecuta siempre. Con eso los 6 tests condicionales son redundantes y no hay pérdida de cobertura. Hallazgo `menor` [H1] para quitar el `skipIf` (aplicar el mismo aislamiento o eliminar esos 6 tests); no bloquea, porque hoy no se omiten en ningún entorno y la cobertura queda garantizada por el test de Testing.
2. **Avisos del log E2E.** En mis dos ejecuciones: 14 y 14, compuestos solo por los dos patrones de la lista cerrada: 12 `@supabase/ssr: could not base64url-decode chunked cookie value` + 2 `[auth] Registro limitado … over_email_send_rate_limit`; 0 errores. No reproduzco el 26/20 de Develop. La variación es esperable: la cookie manipulada de `auth-session.spec.ts:73` sigue en el contexto tras la redirección y cada petición posterior de ese contexto (navegación, RSC, prefetch) genera un aviso, cuyo número depende del orden y de la temporización con 2 workers; y el diff no toca código de aplicación, solo la configuración de pruebas. No indica nada nuevo.
3. **Rechazo de `DEV_CHECK_PORT` inválido y de `:80`/`:443`.** Razonable. Antes, `http://localhost:80` arrancaba el servidor en 3000 y navegaba al 80 (justo el fallo de H1), así que rechazarlo es estrictamente mejor, y el mensaje lo explica. Un `DEV_CHECK_PORT` inválido antes llegaba a `next dev` y fallaba de forma menos clara. Como observación (no hallazgo): `DEV_CHECK_PORT=3000` se sigue aceptando aunque la documentación dice «nunca el 3000»; era así antes y no forma parte de la issue.

### Hallazgos

- [H1][menor] `tests/unit/dev-check-port.test.ts:61,70,79` y `tests/unit/e2e-base-url.test.ts:93,99,108` — `it.skipIf` condicionado a que `.env.test.local` defina `E2E_BASE_URL`/`DEV_CHECK_PORT`. TESTING_GUIDELINES §4, regla 3, no admite `.skip` sin justificación aceptada, y el salto es evitable.
  Reproducción: añadir `E2E_BASE_URL=http://localhost:3201` a `.env.test.local` → los 3 tests de `e2e-base-url.test.ts` se omiten en silencio.
  Esperado: ejecución siempre / Obtenido: omisión condicional (hoy no se omiten en local ni en CI).
  Sugerencia: aislar la carga con `vi.doMock("../helpers/test-env", async (o) => ({ ...(await o()), loadTestEnvFile: () => null }))` (ver `tests/unit/testing-test-server-ports.test.ts`) o eliminar esos 6 tests, ya cubiertos por el de Testing.

### Tests añadidos

- `tests/unit/testing-test-server-ports.test.ts` (22 tests, sin `skip`): carga real de `playwright.config.ts` y `playwright.dev.config.ts` aislada de `.env.test.local`. E2E: rechazo de `http://localhost`, `http://127.0.0.1/`, `:80`, `https://…:443` y con espacios; puerto explícito → `web-server.mts <puerto>` y `url` = baseURL; vacío/sin definir → valor por defecto; URL remota sin `webServer`. Dev: valor por defecto, `" 3105 "` y `"03106"` normalizados en el comando, la baseURL y el origen de `webServer.url`; rechazo de `abc`, `0`, `65536` y `3100.5`.

### Archivos modificados por Testing

- `tests/unit/testing-test-server-ports.test.ts` (nuevo)
- `docs/test-reports/issue-17-test-server-ports-iter-1.md` (este informe)
- Archivos temporales: `tests/unit/zz-tmp-mockcheck.test.ts` (creado y borrado); salidas en el scratchpad de la sesión (fuera del repositorio). `test-logs/` regenerado por las suites (ignorado por git).
