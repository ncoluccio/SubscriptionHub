## Informe Testing
Veredicto: PASS
Tarea: 5.1 — Gestión de suscripciones (issue #20)
Iteración: 2
Rama revisada: feature/05-subscriptions
Commit base (HEAD): ee9dc09 (= develop; sin commits propios de la rama) — Estado del árbol: cambios sin commit de Develop (los de la iteración 1 más `supabase/seed.sql`, `status-change-dialog.tsx`, `subscription-form-dialog.tsx`, `subscriptions-view.tsx`, `queries.ts`, `[id]/page.tsx`, `[id]/not-found.tsx`, `tests/e2e/subscriptions.spec.ts` y documentación autorizada por el Orchestrator) + tests e informes de Testing.

### Comprobaciones ejecutadas (salida real)
| Comando | Resultado | Detalle |
|---|---|---|
| `git branch --show-current` | OK | `feature/05-subscriptions` |
| `git status` | OK | Cambios coherentes con el handoff; los tests de Testing de la iteración 1 no se han tocado (fechas de modificación sin cambios) |
| `git log --oneline develop..HEAD` | OK | Vacío (todo sin commit) |
| `git rev-parse main` / `git diff develop main --stat` | OK | `04cda6f01e31…`, sin cambios; el diff es develop por delante de main |
| `git diff develop...HEAD --stat` / `git diff --stat` | OK | Vacío / 12 archivos modificados (+286/−46) y los nuevos sin rastrear |
| `git ls-files \| grep -E '(^\|/)\.env'` | OK | Solo `.env.example` y `.env.test.example` |
| Búsqueda de secretos | OK | 0 coincidencias en `git diff`; solo los valores ficticios preexistentes `sb_secret_ficticia` en tests anteriores |
| `npm run lint` | OK | Sin errores |
| `npm run typecheck` | OK | Sin errores |
| `npm run format:check` | OK | «All matched files use Prettier code style!» |
| `npm run test` | OK | 41 archivos, 1044 tests (incluidos los de Testing; la regresión H1 ya pasa) |
| `npm run test:coverage` | OK | 1044 tests; líneas 100 % (465/465), `lib/domain` 100 % |
| `npx supabase db reset` | OK | exit 0 |
| `npx supabase db lint --schema public --fail-on warning` | OK | exit 0, sin errores |
| `npm run test:db` | OK | 2 archivos, 80 tests, «Result: PASS» |
| `npm run db:types` + `git diff --exit-code src/types/database.ts` | OK | Sin cambios (exit 0) |
| `npm run test:integration` | OK | 9 archivos, 248 tests |
| `E2E_BASE_URL=http://localhost:3201 npm run test:e2e` | OK | 86 superados (2,1 min) = 83 del handoff + 3 nuevos de Testing; regresión H2 en verde; log del servidor: 0 errores |
| `npm run test:dev` | OK | 4 superados; log de `next dev`: 0 errores/insights |
| `npm run build` | OK | «Compiled successfully» |
| `tsc --noEmit`, `prettier --check`, `eslint` sobre el spec ampliado de Testing | OK | Sin errores |

### Criterios de aceptación
- [x] Privilegios de columna en `subscriptions` — pgTAP 80 OK; integración OK (sin cambios desde iter. 1).
- [x] CRUD con validación cliente/servidor y céntimos — unitarios (incl. `testing-subscriptions-domain.test.ts`), integración y E2E OK.
- [x] Cambio de estado con `cancelled_at` coherente — integración; E2E de Testing «cancelar desde el formulario… guarda cancelled_at».
- [x] Ancla y próxima renovación coherentes al crear, editar y reactivar — seed corregido (`Periódico digital`: 2026-12-20 → 2027-12-20, n = 1); `testing-seed-subscriptions.test.ts` pasa; dominio verificado contra fuerza bruta.
- [x] Con pagos no se elimina y se ofrece cancelar — E2E OK.
- [x] Descripción y URL validadas con Zod — OK.
- [x] Renovación con hoy en Madrid y «—» en pausadas/canceladas — OK.
- [x] Búsqueda, filtros y orden en la URL — OK.
- [x] Cobertura ≥ 90 % — 100 %.
- [x] E2E de CRUD, estados y filtros — 86/86.
- [x] Pausar, cancelar y reactivar siempre con confirmación (también desde la edición) y elección de fecha al reactivar vencida — `StatusChangeDialog` en modo `onConfirmChoice` anidado en el formulario. Verificado:
  - E2E de Develop: «Volver» conserva lo escrito y no guarda; la reactivación vencida ofrece la fecha.
  - E2E de Testing: regresión H2; Escape solo cierra la confirmación; cancelar desde la edición guarda `cancelled_at` y el resto de cambios; sin cambio de estado no hay diálogo.

### Verificación de hallazgos de la iteración 1
- H1 (mayor): corregido. `supabase/seed.sql` usa `2027-12-20` con el comentario actualizado. La regresión pasa. Ninguna otra referencia dependía de la fecha antigua.
- H2 (mayor): corregido con la opción (b), decisión del Orchestrator. La regresión pasa y añadí 3 E2E sobre el flujo anidado. Todos pasan.
- H3 (menor): corregido. Los comentarios de `queries.ts`, `[id]/page.tsx` y `[id]/not-found.tsx` indican HTTP 200 con `noindex` (§11.8).
- H4 (menor): corregido. Hay un `h2` `sr-only` «Listado de suscripciones» en `subscriptions-view.tsx`.

### Hallazgos
- Ninguno nuevo.
- Nota sin severidad: `updateSubscription` sigue aceptando un cambio de `status` en el servidor. Es coherente con la decisión (b), porque la confirmación es una garantía de la interfaz y el servidor valida con Zod y aplica `resolveCancelledAt`.

### Tests añadidos
- `tests/e2e/testing-subscriptions.spec.ts` (ampliado):
  - Escape en la confirmación anidada solo la cierra y el formulario conserva lo escrito sin guardar nada.
  - Cancelar desde la edición tras confirmar guarda `cancelled_at` y los demás cambios.
  - Editar sin cambiar el estado guarda sin confirmación.

### Archivos modificados por Testing
- `tests/e2e/testing-subscriptions.spec.ts`
- `docs/test-reports/etapa-05-suscripciones-iter-2.md` (este informe)
