## Informe Testing
Veredicto: PASS
Tarea: 7.1 «Dashboard y estadísticas» (issue #27)
Iteración: 2
Rama revisada: feature/07-dashboard
Commit base (HEAD): 8a1c422 — Estado del árbol: cambios sin commit. Incluye la entrega de Develop de las iteraciones 1 y 2: en la 2, `src/lib/domain/dashboard.ts`, `category-chart.tsx`, `tests/unit/dashboard-model.test.ts` y `tests/e2e/dashboard.spec.ts`. También están los tests y los informes de Testing.

### Comprobaciones ejecutadas (salida real)
| Comando | Resultado | Detalle |
|---|---|---|
| `git branch --show-current` | OK | `feature/07-dashboard` |
| `git status` | OK | La entrega de Develop y los archivos de Testing; nada más |
| `git log --oneline develop..HEAD` | OK | `8a1c422` (sin commits nuevos) |
| `git rev-parse main` | OK | `04cda6f…`, sin cambios |
| `git diff develop...HEAD --stat` | OK | Solo `docs/DEVELOPMENT_LOG.md` |
| `git ls-files \| grep -E '(^\|/)\.env'` | OK | Solo `.env.example` y `.env.test.example` |
| Búsqueda de secretos (diff y archivos nuevos) | OK | Sin coincidencias; ningún `.env*` sin rastrear |
| `npm run lint` | OK | exit 0 |
| `npm run typecheck` | OK | exit 0 |
| `npm run format:check` | OK | «All matched files use Prettier code style!» |
| `npm run test` | OK | 51 archivos, 1538/1538. Incluye la regresión H1 de la iteración 1 sin modificar y la nueva de fracciones. |
| `npm run test:coverage` | OK | 1538/1538. Líneas: total 100 %, `features/dashboard` 100 %, `lib/domain/dashboard.ts` 100 % (ramas 86,79 %). |
| `npx supabase db reset` | OK | exit 0 |
| `npm run test:db` | OK | Files=3, Tests=111, Result: PASS |
| `npm run test:integration` | OK | 17 archivos, 364/364 |
| `E2E_BASE_URL=http://localhost:3201 npm run test:e2e` | OK | 133 passed (123 de Develop + 10 de Testing). Log del servidor: 0 errores. |
| `npm run test:dev` (puerto 3100) | OK | 9 passed; log de `next dev`: 0 errores e insights |
| `npm run build` | OK | exit 0 |

### Criterios de aceptación
- [x] H1 corregido. `latestPayments` compara `created_at` e `id` como texto.
  - La regresión de la iteración 1 (microsegundos) pasa sin modificarla.
  - Nueva regresión: el orden es cronológico con fracciones recortadas por PostgREST (sin fracción, 1, 2, 3 y 6 decimales).
- [x] No queda otra comparación de timestamps con `Date.parse` que pierda precisión.
  - `grep` en `src/`: el único `new Date(createdAt)` está en `payments/[id]/page.tsx:28` y solo formatea la hora de registro para mostrarla, sin ordenar.
- [x] H2 corregido. La tabla tiene la columna «Anual» entre «Mensual» y «%», también en el Total.
  - E2E de Develop y regresión de Testing: cabeceras `Categoría, Mensual, Anual, %` y anual de la fila y del total.
- [x] Tabla a 375 px.
  - Con importes altos realistas (999,99 €/mes por categoría, 23.999,76 €/año en total) y un nombre de 50 caracteres, la tabla cabe entera (311/311 px), no hay desplazamiento de página y se ven las 4 columnas.
  - Con el importe máximo permitido (99.999,99 €/mes, 1.199.999,88 €/año por categoría), la tabla mide 348 px en un contenedor de 311 px. Se desplaza dentro de su contenedor (`overflow-x: auto`) sin desplazar la página, y la columna «%» se alcanza.
- [x] Resto de criterios de la iteración 1: siguen en verde en toda la batería, incluidas las 8 regresiones E2E de Testing de la iteración 1.

### Hallazgos
- [H4][menor] `src/features/dashboard/components/category-chart.tsx` — solo con importes cercanos al máximo (millones de euros al año) la tabla necesita desplazamiento horizontal interno a 375 px (37 px). Es el comportamiento previsto con `overflow-x-auto`: la página no se desplaza y los datos siguen accesibles.
  Acción: ninguna obligatoria. Si se quisiera evitar, se podría ocultar el «%» o el anual por debajo de `sm`, pero el caso es extremo.
- H1, H2: corregidos. H3: aceptado por el Orchestrator.

### Tests añadidos
- `tests/unit/testing-dashboard-domain.test.ts`: nueva regresión «latestPayments: created_at con fracciones de distinta longitud».
- `tests/e2e/testing-dashboard.spec.ts`: 2 tests nuevos de la tabla de 4 columnas a 375 px.
  - Importes altos realistas: la tabla cabe entera.
  - Importes máximos: la página no se desplaza y la tabla sí, dentro de su contenedor.

### Archivos modificados por Testing
- `tests/unit/testing-dashboard-domain.test.ts` (ampliado)
- `tests/e2e/testing-dashboard.spec.ts` (ampliado)
- `docs/test-reports/etapa-07-dashboard-iter-2.md` (nuevo)
