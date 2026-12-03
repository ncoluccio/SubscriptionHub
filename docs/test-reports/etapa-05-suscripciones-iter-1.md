## Informe Testing
Veredicto: FAIL
Tarea: 5.1 — Gestión de suscripciones (issue #20)
Iteración: 1
Rama revisada: feature/05-subscriptions
Commit base (HEAD): ee9dc09 (= develop; sin commits propios de la rama) — Estado del árbol: cambios sin commit de Develop (migración `20261204120000_subscriptions_columns.sql`, `src/lib/domain/{dates,money,billing}.ts`, `src/features/subscriptions/**`, rutas `/subscriptions` y `/subscriptions/[id]`, `ui/{badge,native-select,textarea}.tsx`, `confirm-dialog.tsx`, `vitest.config.mts`, pgTAP, tests unitarios/integración/E2E/dev y documentación: README, ARCHITECTURE, REQUIREMENTS, TESTING_GUIDELINES) + 3 archivos de test de Testing.

### Comprobaciones ejecutadas (salida real)
| Comando | Resultado | Detalle |
|---|---|---|
| `git branch --show-current` | OK | `feature/05-subscriptions` (no es main ni develop) |
| `git status` | OK | Solo cambios coherentes con el handoff (lista arriba) y los tests de Testing |
| `git log --oneline develop..HEAD` | OK | Vacío: todo el trabajo está sin commit (lo commitea el Orchestrator) |
| `git rev-parse main` / `git diff develop main --stat` | OK | `04cda6f01e31…`, igual que en revisiones anteriores; el diff (185 archivos) es develop por delante de main (etapas 2-5 no integradas en main); main sin cambios |
| `git diff develop...HEAD --stat` / `git diff --stat` | OK | Primero vacío (HEAD = develop); segundo: 11 archivos modificados (+282/−43) más los nuevos sin rastrear |
| `git ls-files \| grep -E '(^\|/)\.env'` | OK | Solo `.env.example` y `.env.test.example` |
| Búsqueda de secretos en `git diff` | OK | Sin claves, tokens (`eyJhbGci`, `sb_secret`), `service_role` en uso ni `.env.local` |
| `npm run lint` | OK | Sin errores |
| `npm run typecheck` | OK | `next typegen` + `tsc --noEmit` sin errores |
| `npm run format:check` | OK | «All matched files use Prettier code style!» |
| `npm run test` | OK | 39 archivos, 983 tests superados (antes de añadir los de Testing) |
| `npm run test:coverage` | OK | 983 tests; líneas 100 % (465/465); `lib/domain` 100 % líneas; `features/subscriptions/{schemas,filters,…}` 100 % líneas |
| `npx supabase db reset` | OK | «Finished supabase db reset on branch feature/05-subscriptions.» |
| `npx supabase db lint --schema public --fail-on warning` | OK | «No schema errors found» |
| `npm run test:db` | OK | 2 archivos, 80 tests, «Result: PASS» |
| `npm run db:types` + `git diff --exit-code src/types/database.ts` | OK | Tipos sin cambios (exit 0) |
| `npm run test:integration` | OK | 9 archivos, 248 tests superados |
| `E2E_BASE_URL=http://localhost:3201 npm run test:e2e` | OK | 79 superados (1,8 min); log del servidor: 0 errores |
| `npm run test:dev` | OK | 4 superados (2,4 min); log de `next dev`: 0 errores/insights |
| `npm run build` | OK | «Compiled successfully»; `/subscriptions` dinámica y `/subscriptions/[id]` |
| Tests de Testing: `npx vitest run` (suite unitaria completa con los nuevos) | ERROR (esperado) | 41 archivos, 1042 superados y 2 fallidos: `testing-seed-subscriptions.test.ts` (regresión H1) |
| Tests de Testing: `npx playwright test tests/e2e/testing-subscriptions.spec.ts` (puerto 3201) | ERROR (esperado) | 2 superados, 1 fallido (regresión H2) |
| `prettier --check` / `eslint` / `tsc --noEmit` sobre los tests de Testing | OK | Sin errores |

### Criterios de aceptación
- [x] Privilegios de columna en `subscriptions` (id, user_id en UPDATE, created_at, updated_at y currency protegidos) — migración revisada; pgTAP `subscriptions_privileges.test.sql` (80 tests OK); integración «columnas protegidas» y `subscriptions.test.ts` ajustado (`currency`/`updated_at` → 42501). Los ajustes de tests anteriores están justificados: el rechazo con 42501 es más estricto que el comportamiento previo y el nuevo test comprueba que la fila no cambia; `updated_at` lo sigue fijando el trigger (test separado).
- [x] CRUD con validación en cliente y servidor; EUR convertido a céntimos — mismo esquema Zod en formulario y Server Actions; `parseEuroAmount` sin coma flotante (verificado exhaustivamente en `testing-subscriptions-domain.test.ts`: ida y vuelta de los 9.999.999 importes, 0,01–99,99 € con coma y punto, 22 formatos ambiguos rechazados).
- [x] Cambio de estado con `cancelled_at` coherente (RN-09) — `resolveCancelledAt`; integración y E2E de estados OK. (Ver H2: la vía de edición no exige confirmación.)
- [ ] `billing_anchor_day` y `next_billing_date` coherentes al crear, editar y reactivar — el dominio es correcto (comparado con una referencia de fuerza bruta para todos los inicios de 2027-2028 y las 4 periodicidades; los 6 ejemplos exigidos cumplen exactamente), pero el seed contiene una suscripción con `next_billing_date = start_date` (n = 0) que la aplicación no deja guardar sin cambiar la fecha (H1).
- [x] Suscripción con pagos no se elimina, mensaje claro y oferta de cancelar — E2E «con pagos…» y «pago tras abrir la confirmación» OK; integración 23503 conservando pagos.
- [x] Descripción y sitio web opcionales validados con Zod — esquemas y unitarios; `javascript:` rechazado en E2E.
- [x] Próxima renovación en listado y detalle con «hoy» en Europe/Madrid; «—» en pausadas/canceladas — `RenewalValue`; E2E de indicadores; `todayInMadrid` verificado además en los cambios de hora de 2026 y fin de año.
- [x] Búsqueda, filtros combinables y orden reflejados en la URL — E2E «filtros combinables…» y unitarios de `filters.ts`.
- [x] Tests unitarios de dominio con cobertura ≥ 90 % — 100 % de líneas.
- [x] E2E de CRUD, estados y filtros pasan — 79/79.
- [ ] Requisito del usuario «Pausar, cancelar y reactivar piden confirmación; al reactivar con fecha vencida se pide confirmarla o actualizarla» (RF-03.4, ARCHITECTURE §11.5 «siempre con confirmación») — incumplido por el formulario de edición (H2).

### Hallazgos
- [H1][mayor] `supabase/seed.sql:102-104` — «Periódico digital» (Ana) tiene `start_date = next_billing_date = 2026-12-20` (n = 0). Desde la etapa 5 la próxima renovación debe ser **posterior** al inicio (RN-05 «Etapa 5», decisión 2, ARCHITECTURE §11.3), así que la app no puede guardar esa fila sin cambiar la fecha. El comentario del seed («próxima renovación = fecha de inicio») refleja la regla anterior.
  Reproducción: `npx supabase db reset`; iniciar sesión como `ana@example.test`; «Acciones de Periódico digital» → «Editar»; cambiar solo el nombre → «Guardar cambios». Test: `npx vitest run tests/unit/testing-seed-subscriptions.test.ts`.
  Esperado: se guarda sin tocar la renovación. Obtenido: «Revisa los campos marcados.» y en «Próxima renovación»: «La próxima renovación debe ser posterior a la fecha de inicio.». El test falla con `["Periódico digital: inicio 2026-12-20, próxima 2026-12-20"]`.
  Sugerencia: en el seed, usar la primera renovación del calendario (`2027-12-20` para anual) y actualizar el comentario. No cambia los totales de Ana (795,76 €/año, 66,31 €/mes). Revisar si README, ARCHITECTURE o algún test cita esa fecha.
- [H2][mayor] `src/features/subscriptions/components/subscription-form-dialog.tsx` (campo «Estado» en edición) + `src/features/subscriptions/actions.ts` (`updateSubscription`) — El formulario de edición permite pasar a Activa, Pausada o Cancelada y guarda directamente. Así se salta la confirmación obligatoria del cambio de estado y, al reactivar con la renovación vencida, la elección entre conservar o actualizar la fecha (RF-03.4, ARCHITECTURE §11.5, requisitos del usuario). El servidor tampoco lo impide: `updateSubscription` acepta cualquier `status`.
  Reproducción: crear una suscripción pausada con la renovación vencida; «Editar» → «Estado: Activa» → «Guardar cambios». Test: `E2E_BASE_URL=http://localhost:3201 npx playwright test tests/e2e/testing-subscriptions.spec.ts -g "no la reactiva sin confirmación"`.
  Esperado: un paso de confirmación (el diálogo de estado, con la elección de fecha si está vencida) antes de cambiar el estado. Obtenido: no aparece ningún `alertdialog`. La suscripción se guarda directamente con el nuevo estado y conserva la fecha vencida sin preguntar.
  Sugerencia (una de estas):
  - (a) Quitar «Estado» del formulario de edición y conservar el estado actual en `updateSubscription`, por ejemplo con un esquema de edición sin `status`. Así el estado solo cambia con `changeSubscriptionStatus`. Sigue en el formulario de creación, con «Activa» por defecto.
  - (b) Si se mantiene, que guardar con un estado distinto abra el `StatusChangeDialog`, con la revisión de la fecha vencida.

  Ajustar también los tests de integración y E2E de edición que dependan de ello.
- [H3][menor] `src/features/subscriptions/queries.ts:94-97`, `src/app/(app)/subscriptions/[id]/page.tsx:27-30` y `src/app/(app)/subscriptions/[id]/not-found.tsx:8-10` — Los comentarios dicen que una id ajena o inexistente «responde 404». Con streaming de Cache Components, la respuesta real es HTTP 200 con `noindex`, como documenta ARCHITECTURE §11.8.
  Sugerencia: alinear los comentarios con §11.8.
  Evaluación de la nota de Develop: aceptable. Lo verifiqué con `testing-subscriptions.spec.ts`, en el HTML completo y en el payload RSC del detalle de una id ajena. No aparece el nombre, el importe, la descripción ni la URL de la otra cuenta, y sí la página «Suscripción no encontrada» con `robots noindex`.
- [H4][menor] `src/features/subscriptions/components/subscription-card.tsx:73` y `subscriptions-summary.tsx:20` — Las tarjetas usan `h3`, pero el único `h2` anterior es «Totales generales». En la jerarquía de encabezados, el listado aparece como subsección de los totales.
  Sugerencia: un `h2` (puede ser `sr-only`) para el listado, por ejemplo «Listado de suscripciones».

Observaciones sin severidad:
- Los documentos `README.md`, `docs/ARCHITECTURE.md`, `docs/REQUIREMENTS.md` y `docs/TESTING_GUIDELINES.md` están modificados en el árbol. Son coherentes con la implementación, pero el Orchestrator debe confirmar que esos cambios están autorizados, porque en `CLAUDE.md` Develop no tiene permiso sobre la documentación.
- Seguridad de las Server Actions:
  - Se valida → `getUser()` → se filtra por `id` y `user_id` → `maybeSingle()`.
  - Se comprueba que la categoría es propia antes de escribir, y RLS + FK actúan como barrera.
  - Solo se leen los campos declarados: `user_id`, `currency` y `billing_anchor_day` del cliente se descartan.
  - Errores con mensajes fijos.
  - Lecturas sin N+1: dos consultas en paralelo con la categoría y `payments(count)` embebidos.
  - Los dobles envíos están bloqueados: el doble clic en «Crear suscripción» crea una sola fila (test de Testing).

### Tests añadidos
- `tests/unit/testing-subscriptions-domain.test.ts` (58 tests, pasan): calendario de renovaciones, `nextRenewalOnOrAfter`, `isOnBillingCalendar`, propuesta y fecha válida más cercana frente a una referencia de fuerza bruta (todos los inicios de 2027-2028, las 4 periodicidades). También: ida y vuelta de céntimos de los 9.999.999 importes válidos, `parseEuroAmount` exacto con 0,01–99,99 € y extremos, 22 formatos ambiguos y 4 ceros rechazados, half-up entero exacto del mensual (0–1.200.000 céntimos), máximo anual y `todayInMadrid` en los cambios de hora y el fin de año.
- `tests/unit/testing-seed-subscriptions.test.ts` (regresión H1; 1 pasa y 2 fallan hoy): toda suscripción del seed tiene la próxima renovación en su calendario con n ≥ 1 y pasa el esquema de edición.
- `tests/e2e/testing-subscriptions.spec.ts`:
  - Regresión H2: falla hoy. Editar una pausada vencida y elegir «Activa» exige confirmación.
  - Doble clic en «Crear suscripción» crea una sola fila: pasa.
  - El HTML y el payload RSC del detalle de una id ajena no contienen datos de la otra cuenta: pasa.

### Archivos modificados por Testing
- `tests/unit/testing-subscriptions-domain.test.ts` (nuevo)
- `tests/unit/testing-seed-subscriptions.test.ts` (nuevo)
- `tests/e2e/testing-subscriptions.spec.ts` (nuevo)
- `docs/test-reports/etapa-05-suscripciones-iter-1.md` (este informe)
