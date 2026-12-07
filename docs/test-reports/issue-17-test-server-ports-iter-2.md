## Informe Testing

Veredicto: PASS
Tarea: F.3 — Puertos por defecto de E2E y modo dev (issue GitHub #17)
Iteración: 2
Rama revisada: fix/test-server-ports
Commit base (HEAD): 8accb81 — Estado del árbol: cambios sin commit: M .env.test.example, M docs/ARCHITECTURE.md, M docs/TESTING_GUIDELINES.md, M playwright.config.ts, M playwright.dev.config.ts, M tests/dev/dev-server.mts, M tests/helpers/test-env.ts, M tests/unit/e2e-base-url.test.ts, ?? tests/unit/dev-check-port.test.ts (Develop); ?? tests/unit/testing-test-server-ports.test.ts, ?? informes iter-1 e iter-2 (Testing)

### Comprobaciones ejecutadas (salida real)

| Comando | Resultado | Detalle |
|---|---|---|
| `git branch --show-current` | OK | `fix/test-server-ports` (no es main ni develop) |
| `git status` | OK | 8 modificados + 3 sin seguimiento (lista de arriba) |
| `git log --oneline develop..HEAD` / `git diff develop...HEAD --stat` | OK | vacíos (HEAD = develop = 8accb81) |
| `git rev-parse main` | OK | `04cda6f01e31…` = brief |
| `git diff develop main --stat` | OK | 181 archivos: develop por delante de main (etapas 2-4 no integradas en main, igual que en revisiones anteriores); main sin cambios |
| `git diff --stat` | OK | 8 archivos, +148 −17 |
| `git ls-files \| grep -E '(^\|/)\.env'` | OK | solo `.env.example`, `.env.test.example` |
| `sha256sum .env.local` | OK | `a8f96614…` (sin cambios); `.env.test.local` no tocado |
| `npm ci --dry-run` | OK | exit 0 (`npm ci` real excluido por el brief) |
| grep `\.(skip\|only\|skipIf\|runIf\|todo)\b` y `xit/xdescribe/fit/fdescribe(` en `tests/` | OK | 0 usos; solo coincidía un comentario de mi test (ya reescrito, ver abajo) |
| `npm run lint` | OK | exit 0 |
| `npm run format:check` | OK | «All matched files use Prettier code style!» |
| `npm run typecheck` | OK | exit 0 |
| `npm run test` | OK | 32 archivos; 665 aprobados, 0 fallidos, 0 omitidos |
| `npm run test:coverage` | OK | Statements 100 % (241/241), Branches 100 % (188/188), Functions 100 % (51/51), Lines 100 % (202/202); exit 0 |
| `E2E_BASE_URL=http://localhost:3201 DEV_CHECK_PORT=3105 npx vitest run` (3 archivos) | OK | 3 archivos, 65 aprobados, 0 omitidos |
| Copia aislada en el scratchpad (tests, src, configs, supabase; `node_modules` por junction) con `.env.test.local` **sintético** (`SUPABASE_ENV=test`, URL local, clave ficticia, `E2E_BASE_URL=http://localhost:3201`, `DEV_CHECK_PORT=3105`) | OK | `npx vitest run`: 32 archivos, 665 aprobados, 0 omitidos. Verbose de los 3 archivos: 65 ✓, incluidos los 6 antiguos `skipIf`. «con una URL local sin puerto falla…» pasa aunque el archivo fija 3201, lo que demuestra que el `doMock` aísla la carga. Copia y junction borradas (node_modules real intacto) |
| `npm run test:integration` | OK | 206 aprobados, 0 fallidos; limpieza fin 31 |
| `E2E_BASE_URL=http://localhost:3201 npm run test:e2e` | OK | exit 0; 62 aprobados, 0 fallidos/omitidos/flaky (1,5 min); log: `next start --port 3201`; errores 0, avisos esperados 14; limpieza inicio 0 / fin 39 |
| `npm run test:dev` | OK | exit 0; 3 aprobados (1,9 min); `next dev --port 3100`; errores e insights 0; limpieza fin 2 |
| `npm run build` | OK | exit 0 |
| `npx supabase db reset` (al terminar) | OK | «Reset local database.» |
| `netstat` 3000/3100/3201 | OK | nada escuchando al terminar |
| Búsqueda de secretos (`git diff`, tests nuevos/modificados) | OK | sin claves/tokens; solo texto que dice que no se usa `service_role`/`SECRET_KEY` |

### Criterios de aceptación

- [x] H1 resuelto — `requireLocalE2EPort` en `playwright.config.ts`; destino local sin puerto (y :80/:443) falla con mensaje claro; con 3201 el servidor arranca en 3201 (log E2E). Cubierto por tests que se ejecutan siempre.
- [x] H2 resuelto — `DEFAULT_DEV_CHECK_PORT` única definición; `resolveDevCheckPort` en `playwright.dev.config.ts`; `dev-server.mts` exige el puerto.
- [x] H3 resuelto — `resolveE2EBaseUrl({})` en un `it` propio.
- [x] H1 de Testing (iteración 1) resuelto — sin `it.skipIf`; los 6 tests aíslan la carga con `vi.doMock("../helpers/test-env")` (`loadTestEnvFile: () => null`) y siguen comprobando el mensaje exacto y `webServer.url` con 127.0.0.1:3201; `afterEach` deshace mock, stubs y caché de módulos. Verificado con variables en el proceso y con un `.env.test.local` aislado que las define: 0 omitidos.
- [x] Sin cambios en el uso normal — `test:dev` en 3100 por defecto; valor por defecto de E2E cubierto por los unitarios; E2E con puerto explícito en verde.
- [x] Tests unitarios — `dev-check-port.test.ts`, `e2e-base-url.test.ts` y `testing-test-server-ports.test.ts` en verde.
- [x] Sin regresiones — lint, format:check, typecheck, test, test:coverage, test:integration, test:e2e (3201), test:dev, build: en verde.

### Hallazgos

Ninguno.

### Tests añadidos

- Ninguno nuevo en esta iteración. En `tests/unit/testing-test-server-ports.test.ts` solo he reescrito el comentario de cabecera, que mencionaba «los tests con `it.skipIf`», ya eliminados.

### Archivos modificados por Testing

- `tests/unit/testing-test-server-ports.test.ts` (comentario de cabecera)
- `docs/test-reports/issue-17-test-server-ports-iter-2.md` (este informe)
- Temporales: copia aislada en el scratchpad (borrada) y logs en el scratchpad; `test-logs/` regenerado por las suites (ignorado por git).
