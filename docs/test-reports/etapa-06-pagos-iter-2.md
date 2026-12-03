## Informe Testing
Veredicto: PASS
Tarea: 6.1 «Gestión e historial de pagos» (issue #22)
Iteración: 2
Rama revisada: feature/06-payments
Commit base (HEAD): 97baf53 — Estado del árbol: cambios sin commit (entrega de Develop de las iteraciones 1 y 2, incluido `src/lib/supabase/fetch-all.ts` y los cambios en `src/features/{payments,subscriptions,categories}/queries.ts`; `docs/ROADMAP.md` del Orchestrator; tests e informe de la iteración 1 de Testing)

### Comprobaciones ejecutadas (salida real)
| Comando | Resultado | Detalle |
|---|---|---|
| `git branch --show-current` | OK | `feature/06-payments` |
| `git status` | OK | Cambios coherentes con los handoffs, el cambio del Orchestrator en `ROADMAP.md` y los archivos de Testing |
| `git log --oneline develop..HEAD` | OK | `97baf53 docs: registrar la integración de la etapa 5…` |
| `git rev-parse main` | OK | `04cda6f…`, igual que en la iteración 1 |
| `git ls-files \| grep .env` | OK | Solo `.env.example` y `.env.test.example` |
| Búsqueda de secretos (diff y archivos nuevos) | OK | Sin coincidencias |
| `npx supabase db reset` | OK | Migraciones + seed, exit 0 |
| `npx supabase db lint --schema public --fail-on warning` | OK | «No schema errors found» |
| `npm run test:db` | OK | Files=3, Tests=111, PASS |
| `npm run db:types` ×2 | OK | Hash idéntico en ambas y al entregado (`97a274c…`) |
| `npm run lint` | OK | exit 0 |
| `npm run typecheck` | OK | exit 0 |
| `npm run format:check` | OK | Todo con el formato de Prettier |
| `npm run test` | OK | 48 archivos, 1226 tests |
| `npm run test:coverage` | OK | Líneas 100 % (total, `lib/domain`, `features/payments`, `lib/supabase`) |
| `npm run test:integration` | OK | 14 archivos, 335/335 (incluida la regresión H1 de Testing, sin modificar) |
| `E2E_BASE_URL=http://localhost:3201 npm run test:e2e` | OK | 106 passed; log del servidor: 0 errores |
| `npm run test:dev` | OK | 5 passed; log dev: 0 errores/insights |
| `npm run build` | OK | exit 0 |

### Criterios de aceptación
- [x] H1 corregido: `testing-payments-history-limit.test.ts` (sin cambios desde la iteración 1) pasa: 1001 pagos y resumen completo.
- [x] Orden total en la BD: pagos por `payment_date desc, created_at desc, id desc`; suscripciones y categorías por `id` (y categorías del listado por `name, id`).
- [x] Totales de suscripciones y categorías sin cambio de comportamiento: `summarizeSubscriptions` recibe el conjunto completo y el orden visible lo decide `applySubscriptionFilters` en el cliente (independiente del orden de la BD); las suites de integración y E2E de las etapas 4–5 pasan sin cambios.
- [x] Coste: con ≤ 1000 filas, una sola petición por listado (el recuento exacto va en la misma respuesta); una petición más por cada 1000 filas.
- [x] H5: los tests de integración de recorte de notas pasan; mis tests de notas (solo espacios ASCII, 500/501 puntos de código) siguen en verde.
- [x] H6: el diálogo recibe el `today` del servidor; el E2E de Develop con el reloj del navegador adelantado pasa.
- [x] Resto de criterios de la iteración 1: sin regresiones (todas las suites en verde, incluidos los 33 tests adversariales y los 4 E2E de Testing).

### Hallazgos
- [H7][menor] `src/lib/supabase/fetch-all.ts` — Las páginas se leen en peticiones distintas (sin una instantánea común). Si se registra un pago entre dos páginas, el desplazamiento se corre y una fila se repite. Esto solo pasa con más de 1000 filas y una escritura simultánea en la misma cuenta, y es transitorio: al recargar se corrige. Para suscripciones y categorías, un borrado entre páginas puede saltarse una fila o hacer que se pida un rango ya inexistente.
  Reproducción: sonda temporal (eliminada después de usarla) con `fetchAllRows(..., 2)` sobre 5 pagos reales y un pago registrado antes de la página 2.
  Esperado: 5 filas únicas / Obtenido: 6 filas, 5 únicas (`2020-04-10` aparece dos veces). En `/payments` ese pago se contaría dos veces en el resumen hasta recargar.
  Sugerencia: deduplicar por `id` al acumular, o paginar por conjunto de claves (keyset: `payment_date, created_at, id` < última fila) en lugar de desplazamiento. No bloquea.

### Tests añadidos
- Ninguno permanente en esta iteración. Sonda temporal `tests/integration/testing-fetch-all-probe.test.ts`, creada y eliminada (no queda en el árbol).

### Archivos modificados por Testing
- `docs/test-reports/etapa-06-pagos-iter-2.md` (nuevo)
