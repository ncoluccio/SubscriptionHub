## Informe Testing
Veredicto: PASS
Tarea: 3.2 — Aviso «Instant» de Next 16 en las páginas privadas en modo dev (issue GitHub #9)
Iteración: 1
Rama revisada: fix/instant-navigation-private-pages
Commit base (HEAD): 3718b8a — Estado del árbol: cambios sin commit de Develop (15 modificados: .env.test.example, ci.yml, .gitignore, .prettierignore, CLAUDE.md [Orchestrator], README.md, ARCHITECTURE.md, TESTING_GUIDELINES.md, eslint.config.mjs, next.config.ts, package.json y las 4 páginas privadas; sin seguimiento: playwright.dev.config.ts, tests/dev/, tests/unit/dev-check.test.ts, tsconfig.dev-check.json) + lo añadido por Testing (abajo)

### Comprobaciones ejecutadas (salida real)
| Comando | Resultado | Detalle |
|---|---|---|
| git branch --show-current | OK | fix/instant-navigation-private-pages (no main/develop) |
| git log --oneline develop..HEAD | OK | vacío (HEAD = develop = 3718b8a; todo el trabajo sin commit) |
| git rev-parse main | OK | 04cda6f…, coincide con el brief. `git diff develop main --stat` no vacío (121 archivos): es la diferencia preexistente de las etapas 2 y 3 integradas en develop y aún no en main; main no ha cambiado |
| git diff --stat / git diff develop...HEAD --stat | OK | 15 archivos +76/−6 (develop...HEAD vacío, sin commits) |
| git ls-files \| grep .env | OK | solo .env.example y .env.test.example |
| sha256 .env.local / .env.test.local | OK | a8f96614… y 4a342605… al inicio y al final (sin cambios) |
| npm ci --dry-run + git diff package-lock.json | OK | exit 0; package-lock.json sin cambios. `npm ci` real excluido por el brief |
| npm run lint | OK | exit 0 (también tras añadir el test de Testing) |
| npm run format:check | OK | «All matched files use Prettier code style!» |
| npm run typecheck | OK | exit 0 |
| npm run test | OK | 18 archivos / 398 passed (Develop); tras el test de Testing 19 / 404 passed |
| npm run test:coverage | OK | 404 passed; Lines 100 % (119/119), Branches 100 % |
| npm run test:db | OK | Files=1, Tests=34, Result: PASS |
| npm run test:integration | OK | 6 archivos / 157 passed; limpieza inicio 0, fin 21 |
| E2E_BASE_URL=http://localhost:3201 npm run test:e2e | OK | 37 passed; log del servidor: 0 errores, 12 avisos esperados (cookies manipuladas) |
| npm run test:dev (con arreglo, puerto 3100) | OK | 2 passed (1.4 m); log de next dev: 0 errores/insights; el log muestra GET de las 4 privadas por navegación cliente (sidebar ida y vuelta) y carga directa |
| npm run test:dev SIN arreglo (quitado `export const instant = false` solo de subscriptions/page.tsx) | OK (falla como debe) | exit 1: test con sesión falla con 3 console.error `Route "/subscriptions": Next.js encountered uncached data…`; teardown: «next dev registró 6 error(es) o insight(s)». Archivo restaurado, sha256 a4674bed… idéntico antes/después |
| git status / hashes tras test:dev | OK | next-env.d.ts, tsconfig.json y tsconfig.dev-check.json con el mismo hash antes/después; sin archivos nuevos en el árbol; puertos 3100/3201/3202 libres al terminar; dev del usuario en 3000 sigue respondiendo (/login 200) |
| npm run build | OK | exit 0; /dashboard, /subscriptions, /categories, /payments = ƒ (dinámicas) |
| next start en 3202 (build NODE_ENV=test) + curl | OK | sin sesión: las 4 privadas → 307 a /login (con next) y Cache-Control private, no-store; petición RSC anónima → 307; con sesión (cookie de ana@example.test del seed vía @supabase/ssr): 200, no-store, contenido con la identidad; log de next start sin errores |
| Validación YAML ci.yml (js-yaml) | OK | parsea; paso `npm run test:dev` en job e2e (timeout 30 min) tras test:e2e; artefacto playwright-report-dev con if-no-files-found: ignore |

### Criterios de aceptación
- [x] Ninguna ruta muestra «Instant» ni otros errores en `npm run dev` (con/sin sesión, directa y cliente) — test:dev 2 passed, log de next dev 0 errores/insights; consola del navegador sin console.error/pageerror.
- [x] Solución conforme a Next 16.4.6 — `instant = false` en página es el «Block fix» documentado (instant-navigation.md «Opting out»: «Navigations between sibling segments below are still validated»; authentication-with-cache-components.md «Migrating an existing app»). Versión instalada 16.4.6.
- [x] Sin relajar seguridad — requireUser() sigue en layout y cada página; curl: 307 sin sesión, 200 + no-store con sesión; sin fallback con contenido privado (no se añadió Suspense).
- [x] Comprobación automatizada en modo dev que falla sin el arreglo y pasa con él, integrada en CI — verificado (exit 1 / exit 0); paso en job e2e.
- [x] Sin regresiones — lint, format:check, typecheck, test, test:coverage, test:db, test:integration, test:e2e y build en verde; log de next start sin errores.

### Hallazgos
- [H1][menor] .github/workflows/ci.yml:160 — el paso `npm run test:dev` no tiene `if: ${{ !cancelled() }}`, así que si `test:e2e` falla no se ejecuta y el PR no informa del estado del modo dev en esa ejecución.
  Reproducción: hacer fallar un E2E en CI. Esperado: ambos resultados / Obtenido: solo el de E2E.
  Sugerencia: opcional, añadir `if: ${{ !cancelled() }}` al paso. No bloquea (el job falla igualmente).
- [H2][menor] tests/dev/dev-validation.spec.ts — `isBrowserConsoleIssue` trata cualquier `console.error` como fallo (p. ej. «Failed to load resource» de un recurso 404). Es intencionadamente estricto y hoy no da falsos positivos; si aparece ruido legítimo, conviene una lista cerrada de excepciones como en server-log.ts. Solo informativo.

Regla 14 de TESTING_GUIDELINES §4: aceptada. Testing añade en §3 «Modo dev» la referencia al nuevo test unitario de regresión.

### Tests añadidos
- tests/unit/testing-instant-private-pages.test.ts: recorre src/app/(app) y exige `export const instant = false` en todo page/layout con `await requireUser(` (6 tests); comprueba que encuentra layout + 4 páginas (sin pase vacío). Verificado: falla al quitar la declaración de payments/page.tsx (1 failed | 5 passed) y pasa con el arreglo; archivo restaurado idéntico (hash).

### Archivos modificados por Testing
- tests/unit/testing-instant-private-pages.test.ts (nuevo)
- docs/TESTING_GUIDELINES.md (una frase en §3 «Modo dev»)
- docs/test-reports/etapa-03-instant-navigation-iter-1.md (este informe)

Nota: `.next/` (ignorado) queda con el build NODE_ENV=test usado para los curl; no afecta al `npm run dev` del usuario (.next/dev).
