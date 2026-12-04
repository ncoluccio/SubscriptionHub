## Informe Testing
Veredicto: PASS
Tarea: F.4 (issue #23, avisos de `next dev` en las páginas `notFound()`) y F.5 (issue #24, `fetchAllRows` sin duplicados ni omisiones con escrituras entre páginas)
Iteración: 1
Rama revisada: fix/dev-notfound-and-pagination
Commit base (HEAD): f5d7c48 — Estado del árbol: cambios sin commit (Develop: `docs/ARCHITECTURE.md`, `docs/TESTING_GUIDELINES.md`, `src/components/layout/theme-provider.tsx`, `src/features/{categories,payments,subscriptions}/queries.ts`, `src/lib/supabase/fetch-all.ts`, `tests/dev/dev-validation.spec.ts`, `tests/dev/helpers/dev-log.ts`, `tests/unit/dev-check.test.ts`, `tests/unit/supabase-fetch-all.test.ts`, nuevo `tests/integration/fetch-all-pagination.test.ts`; Testing: ver al final)

### Comprobaciones ejecutadas (salida real)
| Comando | Resultado | Detalle |
|---|---|---|
| `git branch --show-current` | OK | `fix/dev-notfound-and-pagination` (ni `main` ni `develop`) |
| `git status` | OK | Solo los archivos del handoff de Develop más los de Testing |
| `git log --oneline develop..HEAD` | OK | 1 commit: `f5d7c48 docs: registrar la integración de la etapa 6 y la rama de #23 y #24` |
| `git rev-parse main` / `git diff develop main --stat` | OK (con nota) | `main` = `04cda6f` («chore: integrar develop en main (etapa 1)»). El brief no indica el commit de `main`; el diff `develop`↔`main` es todo lo de las etapas 2–6 aún no integrado en `main` (esperado, `main` solo tiene la etapa 1). Nada nuevo en `main` |
| `git diff develop...HEAD --stat` | OK | `docs/DEVELOPMENT_LOG.md` (+6) |
| `git diff --stat` | OK | 11 archivos, +645/−184, todos dentro del alcance |
| `git ls-files \| grep -E '(^\|/)\.env'` | OK | Solo `.env.example` y `.env.test.example` |
| Búsqueda de secretos en `git diff`, `git diff develop...HEAD` y archivos nuevos | OK | Sin claves, tokens, `service_role` ni URLs privadas (solo una línea de contexto de la doc que menciona `service_role`) |
| `npm run lint` | OK | exit 0 (repetido tras añadir los tests de Testing: exit 0) |
| `npm run typecheck` | OK | exit 0 (repetido: exit 0) |
| `npm run format:check` | OK | «All matched files use Prettier code style!» (repetido: OK) |
| `npm run test` | OK | 48 archivos, 1254 tests pasados |
| `npm run test:coverage` | OK | 1254 pasados; umbrales cumplidos; total 99,86 % líneas; `fetch-all.ts` 100 % líneas, 90,47 % ramas |
| `npx supabase db reset` | OK | Migraciones + seed aplicadas, exit 0 |
| `npm run test:db` | OK | 3 archivos, 111 tests, `Result: PASS` |
| `npm run test:integration` | OK | 16 archivos, 347 tests pasados (341 de Develop + 6 nuevos de Testing); limpieza de cuentas al inicio y al final |
| `E2E_BASE_URL=http://localhost:3201 npm run test:e2e` | OK | 111 pasados (106 + 5 nuevos de Testing) en 2,4 min; log del servidor: 0 errores, 14 avisos esperados |
| `npm run test:dev` (puerto 3100) | OK | 6 pasados en 3,6 min, incluido «detalles inexistentes, ajenos y mal formados muestran «no encontrado» (issue #23)»; log de `next dev`: 0 errores e insights |
| `npm run build` | OK | exit 0 |

### Criterios de aceptación
#### Issue #23
- [x] Causa investigada. Evidencia: el aviso «Encountered a script tag…» venía del `<script>` de next-themes 0.4.6, que React crea en el cliente al pintar sin hidratar el documento de error de `next dev`. Verificado en `node_modules/next-themes/dist/index.mjs`: el script se crea con `{...scriptProps, suppressHydrationWarning: true, nonce: typeof window=="undefined" ? d : ""}`. El 404 es el estado HTTP del propio documento. Está documentado en ARCHITECTURE §6 y §11.8.
- [x] Corrección sin perder lo anterior. Evidencia:
  - E2E de Testing `testing-theme-script.spec.ts`: el HTML del servidor de `/login` lleva un único script de tema sin atributo `type` y sin `text/plain`.
  - Con los bundles de `/_next/static/**/*.js` bloqueados, el script del servidor aplica el tema: guardado `dark` con sistema claro → `dark`; guardado `light` con sistema oscuro → `light`; sin guardar con sistema oscuro → `dark`. Los tres casos con `color-scheme` correcto, así que no hay parpadeo.
  - Con la app hidratada no hay `console.error`/`warning` ni avisos de hidratación (`suppressHydrationWarning` ya está en el script).
  - El id ajeno no filtra datos y lleva `noindex`: lo comprueban `test:dev` (carga directa, sin «Dev ajena secreta» y con `meta robots noindex`) y los E2E existentes de producción.
- [x] Las páginas not-found están en `test:dev`. Evidencia: el test 6 de `test:dev` pasa con uuid inexistente, ajeno y mal formado, en carga directa y con navegación cliente mediante `window.next.router.push`.
- [x] La excepción es estrecha y nunca excusa un insight. Evidencia en `tests/unit/dev-check.test.ts` (en verde):
  - Texto exacto anclado, incluido «(Not Found)».
  - URL anclada a `/(subscriptions|payments)/<segmento>` sin query ni fragmento. No se excusan `?_rsc=`, `/extra`, `/favicon.ico`, `/_next/static/...`, `/categories/<id>`, los listados, una URL vacía, el 500 ni el aviso del script.
  - Un insight cuenta siempre.
  - Hay referencias: next-themes #385/#397 y `getErrorRSCPayload`.
#### Issue #24
- [x] No duplica ni omite filas preexistentes con escrituras o borrados entre páginas.
  - Tests de Develop: en `fetch-all-pagination.test.ts` la precondición `.range()` duplica; con keyset un pago entre páginas no duplica y el resumen no cuenta dos veces; también cubre empates de fecha, el historial por suscripción y el borrado de la fila de continuación.
  - Tests nuevos de Testing en `testing-fetch-all-keyset-adversarial.test.ts`:
    - Ningún nombre hostil rompe el filtro ni lo amplía. Probados: `x",id.not.is.null,name.eq."y`, `fin\`, `\"`, `)),or(id.is.null`, espacios en los bordes, `50%*_?`, Unicode/emoji, `campo::text`, `nombre->>x`, `"entrecomillado"`, `name.eq.Ocio`, `null`, `,`, `and(id.eq.1,name.gt.a)` y un tabulador. Con páginas de 1, 2 y 3 filas el resultado es idéntico a una sola petición, sin errores.
    - Nunca aparecen filas de otra cuenta.
    - Una categoría creada por detrás de la clave sale una vez, y una por delante no sale.
  - `created_at` conserva los microsegundos (comprobado en la BD: `2026-12-04 09:07:05.618282+00`; el seed tiene empates exactos de `created_at` y el `id` los resuelve). Las columnas del orden son `NOT NULL`. La collation es determinista, así que `order` y `gt`/`lt` coinciden.
- [x] Con 1000 filas o menos se hace una sola petición. Evidencia: el test «con 1000 filas o menos, una sola petición por listado» (`pages() === 1`) y los unitarios; con exactamente 1000 filas, `page.length >= count` termina.
- [x] `testing-payments-history-limit.test.ts` pasa sin cambios. Evidencia: no aparece en `git diff`; forma parte de los 347 de `test:integration`.
- [x] Sin cambio visible en las etapas 4–6. Evidencia: E2E de categorías, suscripciones y pagos (listados, totales, filtros y orden en la URL) 111/111, `test:dev` 6/6 e integración 347/347.

### Hallazgos
- [H1][menor] `tests/dev/dev-validation.spec.ts` — El 404 global (`/ruta-que-no-existe`, `src/app/not-found` por defecto) no se recorre en `test:dev`. En la revisión de la etapa 6 (H2) se vio que en `next dev` también registra el 404 del documento; la excepción no lo cubre (correcto), así que añadirlo haría fallar `test:dev`.
  Reproducción: `next dev` y abrir `/ruta-que-no-existe` con sesión.
  Esperado: que esté en el recorrido o documentado como fuera de alcance. Obtenido: ni una cosa ni otra.
  Sugerencia: decidir si se amplía la excepción a ese documento (con la misma restricción por URL) y se añade al recorrido, o documentarlo como fuera del alcance de #23.
- [H2][menor] `tests/dev/helpers/dev-log.ts:635` (`DETAIL_PAGE_URL`) — La excepción excusa el 404 del documento en cualquier `/subscriptions/<x>` o `/payments/<x>`, incluido el detalle de una id válida que devolviera 404 por error. Hoy lo mitiga que los demás tests de `test:dev` exigen el encabezado del detalle.
  Sugerencia (opcional): activar la excepción solo dentro del test de #23, por ejemplo con una opción del fixture `consoleWatch`.
- [H3][menor] `src/lib/supabase/fetch-all.ts` — `count: "exact"` se pide en cada página sobre las filas restantes, así que el coste es O(n²/1000) recuentos. Es irrelevante con volúmenes realistas.
  Sugerencia: ninguna acción necesaria; si algún día importa, pedir el recuento solo cuando una página llegue más corta de lo pedido.
- [H4][menor] `docs/TESTING_GUIDELINES.md` lo ha modificado Develop, aunque es un documento mantenido por Testing. El contenido es coherente con lo implementado y verificado; lo decide el Orchestrator.

No hay hallazgos bloqueantes ni mayores.

### Tests añadidos
- `tests/integration/testing-fetch-all-keyset-adversarial.test.ts` (6 tests): inyección y escapado en `keysetFilter` con 15 nombres de categoría hostiles (páginas de 1, 2 y 3 iguales a una sola petición), aislamiento entre cuentas y filas creadas por detrás o por delante de la clave entre páginas.
- `tests/e2e/testing-theme-script.spec.ts` (5 tests, producción): el script del tema es ejecutable en el SSR, aplica el tema sin el JS de la app (3 combinaciones guardado/sistema) y, ya hidratada, no hay avisos y el tema se conserva.

### Archivos modificados por Testing
- `tests/integration/testing-fetch-all-keyset-adversarial.test.ts` (nuevo)
- `tests/e2e/testing-theme-script.spec.ts` (nuevo)
- `tests/e2e/testing-payments.spec.ts` (solo el comentario de cabecera, que decía que el aviso seguía en `next dev`)
- `docs/test-reports/issues-23-24-iter-1.md` (este informe)
