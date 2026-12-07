## Informe Testing
Veredicto: PASS
Tarea: F.4 (issue #23, avisos de `next dev` en las páginas `notFound()`) y F.5 (issue #24, `fetchAllRows` por clave)
Iteración: 2
Rama revisada: fix/dev-notfound-and-pagination
Commit base (HEAD): f5d7c48 — Estado del árbol: cambios sin commit.
- Develop (12 archivos):
  - `docs/ARCHITECTURE.md` y `docs/TESTING_GUIDELINES.md`;
  - `theme-provider.tsx`, las tres `queries.ts` y `fetch-all.ts`;
  - `tests/dev/dev-validation.spec.ts`, `tests/dev/helpers/dev-log.ts`, `tests/unit/dev-check.test.ts` y `tests/unit/supabase-fetch-all.test.ts`;
  - `tests/integration/fetch-all-pagination.test.ts`.
- Testing, de la iteración 1: `tests/e2e/testing-payments.spec.ts` (comentario), `tests/e2e/testing-theme-script.spec.ts`, `tests/integration/testing-fetch-all-keyset-adversarial.test.ts` y `docs/test-reports/issues-23-24-iter-1.md`.

### Comprobaciones ejecutadas (salida real)
| Comando | Resultado | Detalle |
|---|---|---|
| `git branch --show-current` | OK | `fix/dev-notfound-and-pagination` |
| `git status` | OK | Solo los archivos anteriores |
| `git log --oneline develop..HEAD` | OK | `f5d7c48 docs: registrar la integración de la etapa 6 y la rama de #23 y #24` |
| `git rev-parse main` / `git diff develop main --stat` | OK | `main` = `04cda6f`, igual que en la iteración 1. El diff son las etapas 2–6, aún no integradas en `main` (esperado) |
| `git diff develop...HEAD --stat` | OK | `docs/DEVELOPMENT_LOG.md` (+6) |
| `git diff --stat` | OK | 12 archivos, +764/−190 |
| `git ls-files \| grep -E '(^\|/)\.env'` | OK | `.env.example`, `.env.test.example` |
| Búsqueda de secretos en el diff | OK | Sin coincidencias |
| `npm run lint` | OK | exit 0 |
| `npm run typecheck` | OK | exit 0 |
| `npm run format:check` | OK | «All matched files use Prettier code style!» |
| `npm run test` | OK | 1257 pasados |
| `npm run test:coverage` | OK | 1257 pasados, umbrales cumplidos (total 99,86 % líneas) |
| `npx supabase db reset` | OK | exit 0 |
| `npm run test:db` | OK | 3 archivos, 111 tests, `Result: PASS` |
| `npm run test:integration` | OK | 16 archivos, 347 pasados (incluidos los 6 adversariales de Testing y `testing-payments-history-limit.test.ts`, sin cambios) |
| `E2E_BASE_URL=http://localhost:3201 npm run test:e2e` | OK | 111 pasados en 3,6 min (incluidos los 5 de `testing-theme-script.spec.ts`); log del servidor: 0 errores, 13 avisos esperados |
| `npm run test:dev` (puerto 3100) | OK | 8 pasados en 3,3 min (incluidos los nuevos «404 global» y «sin la excepción del test…»); log de `next dev`: 0 errores e insights |
| `npm run build` | OK | exit 0 |

### Criterios de aceptación
#### Issue #23
- [x] Causa investigada y documentada (ARCHITECTURE §6 y §11.8); no hay cambios respecto a la iteración 1.
- [x] Corrección sin regresiones:
  - el SSR lleva el script de tema ejecutable y lo aplica sin el JS de la app (E2E de Testing, 5/5);
  - el id ajeno no filtra datos y lleva `noindex` (`test:dev`, test 6).
- [x] Las páginas not-found están en `test:dev`: detalles inexistentes, ajenos y mal formados (carga directa y navegación cliente) y el 404 global con y sin sesión, incluido bajo un segmento privado (`/subscriptions/x/y`), con HTTP 404, «404» y `noindex`.
- [x] Excepción lo más estrecha posible:
  - `EXPECTED_BROWSER_CONSOLE_ERRORS` está vacía;
  - `notFoundDocumentError(url)` exige el texto exacto y la URL exacta, comparada literalmente con `exactly()`, que escapa los metacaracteres;
  - rechaza URLs con query o fragmento;
  - solo se activa con `consoleWatch.expectNotFoundDocument(path)` en los dos tests que visitan a propósito una página «no encontrado»;
  - el test estricto (test 8) demuestra que, sin esa activación, el 404 real de un detalle cuenta como fallo;
  - los unitarios de `dev-check.test.ts` (en verde) cubren otras URL, `?_rsc=`, otros estados, el aviso del script, los insights y la URL literal.
#### Issue #24
- [x] No duplica ni omite filas preexistentes con escrituras o borrados entre páginas (`fetch-all-pagination.test.ts` y `testing-fetch-all-keyset-adversarial.test.ts`, en verde).
- [x] Con 1000 filas o menos, una sola petición.
- [x] `testing-payments-history-limit.test.ts` pasa sin cambios.
- [x] Sin cambio visible en las etapas 4–6: E2E 111/111 y `test:dev` 8/8.

### Hallazgos
- Los H1 y H2 de la iteración 1 están corregidos, como se indica arriba. H3 queda sin acción y H4 aceptado, según el Orchestrator.
- [H5][menor] `tests/dev/dev-validation.spec.ts` (test «404 global») — No se recorre la navegación cliente al 404 global.
  - Valoración: **aceptable**. Ninguna ruta de la app enlaza a una ruta inexistente. La carga RSC `?_rsc=` que responde 404 es otro recurso, y excusarlo ampliaría la excepción a peticiones que no son el documento, en contra de H2. La carga directa (el caso real: un enlace externo o una URL tecleada) sí se recorre, y la omisión está documentada en el test y en ARCHITECTURE §11.8.
  - Sin acción.
- [H6][menor] `tests/dev/dev-validation.spec.ts` (fixture `consoleWatch`) — Las excepciones que añade `expectNotFoundDocument` se acumulan hasta el final del test: una URL ya visitada sigue excusada en los pasos siguientes del mismo test. El riesgo es mínimo, porque solo la usan los dos tests de «no encontrado» y se trata de las mismas URL.
  - Sin acción.

No hay hallazgos bloqueantes ni mayores.

### Tests añadidos
- Ninguno nuevo en esta iteración. Siguen vigentes y en verde los de la iteración 1: `tests/integration/testing-fetch-all-keyset-adversarial.test.ts` y `tests/e2e/testing-theme-script.spec.ts`.

### Archivos modificados por Testing
- `docs/test-reports/issues-23-24-iter-2.md` (este informe)
