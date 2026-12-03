## Informe Testing
Veredicto: FAIL
Tarea: 6.1 «Gestión e historial de pagos» (issue #22)
Iteración: 1
Rama revisada: feature/06-payments
Commit base (HEAD): 97baf53 — Estado del árbol: cambios sin commit (entrega de Develop: migración `20261205120000_register_subscription_payment.sql`, `src/features/payments/**`, `src/lib/domain/payments.ts`, `billing.ts`, páginas `/payments` y `/payments/[id]`, menú/detalle de suscripciones, tipos, pgTAP, tests y documentación; más los tests de Testing listados al final)

### Comprobaciones ejecutadas (salida real)
| Comando | Resultado | Detalle |
|---|---|---|
| `git branch --show-current` | OK | `feature/06-payments` |
| `git status` | OK | Solo cambios coherentes con el handoff + archivos de Testing |
| `git log --oneline develop..HEAD` | OK | `97baf53 docs: registrar la integración de la etapa 5 y la preparación de la etapa 6` |
| `git rev-parse main` / `git diff develop main --stat` | OK | `04cda6f…`; el diff solo muestra que `develop` va por delante de `main` (etapas 1–5 integradas en `develop`); no hay commits nuevos en `main` |
| `git diff develop...HEAD --stat` / `git diff --stat` | OK | 1 archivo commiteado (`DEVELOPMENT_LOG.md`); 22 modificados + nuevos sin commit, dentro del alcance |
| `git ls-files \| grep -E '(^\|/)\.env'` | OK | Solo `.env.example` y `.env.test.example` |
| Búsqueda de secretos (diff, diff develop...HEAD y archivos nuevos) | OK | Sin JWT, `sb_secret_`, claves, cadenas de conexión ni `service_role` en código (solo menciones en documentación) |
| `npx supabase db reset` | OK | 6 migraciones aplicadas + seed, «Finished supabase db reset» |
| `npx supabase db lint --schema public --fail-on warning` | OK | «No schema errors found» |
| `npm run test:db` | OK | Files=3, Tests=111, Result: PASS |
| `npm run db:types` ×2 | OK | Hash idéntico en las dos regeneraciones (`97a274c…`) y al contenido entregado; incluye `register_subscription_payment` |
| `npm run lint` | OK | exit 0 |
| `npm run typecheck` | OK | exit 0 |
| `npm run format:check` | OK | «All matched files use Prettier code style!» (tras formatear 2 archivos propios de Testing) |
| `npm run test` | OK | 47 archivos, 1214 tests (1183 de Develop + 31 de Testing) |
| `npm run test:coverage` | OK | Líneas 100 % en total, `lib/domain` 100 % líneas (99,32 % stmts), `features/payments` 100 % líneas |
| `npm run test:integration` (antes de añadir tests propios, con `testing-adversarial` adaptado) | OK | 12 archivos, 297/297 |
| `npm run test:integration` (final, con los tests de Testing) | ERROR (esperado) | 14 archivos, 332 pasan / 1 falla: la regresión de H1 (`testing-payments-history-limit.test.ts`, «expected [ Array(1000) ] to have a length of 1001») |
| `E2E_BASE_URL=http://localhost:3201 npm run test:e2e` | OK | 105 passed (101 + 4 de Testing); log del servidor: 0 errores |
| `npm run test:dev` | OK | 5 passed; log dev: 0 errores/insights |
| `npm run build` | OK | exit 0 |

### Criterios de aceptación
- [x] Registro manual desde suscripciones activas (menú y detalle) y desde `/payments`, con valores por defecto (importe actual, hoy en Madrid, periodo = `next_billing_date`, notas vacías) — E2E `payments.spec.ts` «valores por defecto…», «registro con selector…».
- [x] Importe editable sin cambiar el precio habitual; confirmación con suscripción, importe, renovación abonada y nueva renovación — E2E (nota `role="note"`), E2E Testing «el gasto real usa el importe pagado…».
- [x] Validaciones de importe (0, negativo, -0, NaN, ±Infinity, 1e5, >2 decimales, 100000.00; 0,01 y 99.999,99 aceptados) en Zod y en la RPC por la API directa — `testing-payments-adversarial.test.ts`, `testing-payments-domain.test.ts`.
- [x] Fecha de pago no futura según Madrid (mañana rechazada, hoy aceptada), ≥ inicio, pagos pasados y anticipados permitidos — integración Develop + Testing; pgTAP.
- [x] Periodo = pendiente, revalidado en BD (anterior, siguiente, fuera de calendario y nulo → `period_not_pending` sin cambios) — Testing.
- [x] Observaciones: trim (solo espacios/tab/saltos → null), ≤ 500 `char_length` (500 emojis aceptados, 501 rechazados) — Testing.
- [x] Avance desde el periodo con ancla (31/01 → 28/02 → 31/03) y un solo periodo en atrasadas — `payments-management.test.ts`, concurrencia de Testing (6 rondas: 28/02…31/07).
- [x] Atomicidad: fallo provocado en el update revierte el pago (pgTAP con trigger temporal, sin código de sabotaje en producción); los rechazos previos al insert no dejan efectos (relectura en cada test).
- [x] `SECURITY DEFINER` justificado (D17): `search_path=''` (verificado en `pg_proc.proconfig`), nombres cualificados, propietario `postgres`, `EXECUTE` solo `authenticated`; `authenticated`/`anon` sin `CREATE` en `public`; `not_authenticated` sin claims (verificado en el Postgres local); ajena = inexistente (respuestas idénticas); `p_user_id` extra rechazado; anon → 401/42501; `private.add_billing_period` no invocable por la API.
- [x] Concurrencia real: 8 sesiones × 6 rondas con peticiones obsoletas mezcladas → 1 éxito por ronda, resto `period_not_pending`/`period_already_paid`; 5 suscripciones en paralelo → todas registradas; carrera pago/pausa (5 rondas) → nunca pago sin avance ni avance sin pago.
- [x] Paridad TS/SQL frente a referencia propia de fuerza bruta: > 8.000 combinaciones (4 tramos 1999–2001, 2023–2025, 2027–2029, 2099–2101; todas las anclas compatibles; 4 periodicidades) sin discrepancias.
- [x] D18: insert/update/delete/upsert/mover pago → 42501 y el pago no cambia; suscripción con pagos no eliminable.
- [x] Interfaz: doble envío con servidor lento → botones deshabilitados, «Registrando…», Escape no cierra, 1 solo pago (E2E Testing); conflicto en otra pestaña (E2E Develop).
- [ ] `/payments` con todos los pagos propios, más recientes primero y resumen «sobre todos los pagos» — **falla con más de 1000 pagos (H1)**.
- [x] Sin N+1: `/payments` hace 3 consultas en paralelo (pagos con suscripción y categoría embebidas, suscripciones, categorías); detalle de suscripción: detalle + pagos en paralelo; detalle de pago: 1 consulta (revisión de `queries.ts` y páginas).
- [x] Gasto real con `amount`/`payment_date` y límites de mes/año en Madrid (31/12 22:59:59 UTC vs 23:00 UTC, verano UTC+2) — `testing-payments-domain.test.ts`; claramente distinto del estimado (texto de `payments-summary.tsx`).
- [x] Historial por suscripción en cualquier estado, conservado tras cambio de precio y cancelación — E2E Develop.
- [x] Búsqueda, filtros, orden y URL — E2E y unitarios de Develop.
- [x] Accesibilidad y foco: el foco entra en el diálogo y vuelve al botón al cerrar (E2E Testing); etiquetas, `aria-describedby`, `role="status"`/`note`/`alert`; textos en español. 375 px sin desbordamiento (E2E Develop). Modo oscuro: solo revisión estática (tokens de tema), sin E2E específico (etapa 8).
- [x] `testing-adversarial.test.ts` adaptado sin perder garantías.

### Hallazgos
- [H1][mayor] `src/features/payments/queries.ts:104` (`listPaymentsPageData`; también `listSubscriptionPayments`, línea 131) — El historial se lee con UNA petición a PostgREST sin `order` ni paginación; PostgREST corta en `max_rows = 1000` (`supabase/config.jsonc:20`, igual que en Supabase alojado). Con más de 1000 pagos, `/payments` muestra en silencio 1000 pagos arbitrarios y el «Gasto real registrado» (mes, año, total histórico y número de pagos) es incorrecto; los más recientes pueden no aparecer. Incumple «resumen sobre todos los pagos» y «por defecto, los más recientes primero».
  Reproducción: `npx vitest run --config vitest.integration.config.mts tests/integration/testing-payments-history-limit.test.ts` (11 suscripciones × 91 pagos = 1001 por la RPC; llama a la `listPaymentsPageData` real con el cliente del usuario).
  Esperado: 1001 pagos y `summary.count = 1001` / Obtenido: «expected [ Array(1000) ] to have a length of 1001 but got 1000».
  Sugerencia: leer los pagos con orden determinista en la BD (`payment_date desc, created_at desc, id desc`) y paginar con `.range()` hasta agotar (o calcular el resumen en la BD y paginar la lista), y aplicar lo mismo a `listSubscriptionPayments`. El test de regresión debe pasar sin modificarlo.
- [H2][menor, preexistente, solo dev] `next dev` registra en la consola del navegador un 404 de recurso y el aviso de React «Encountered a script tag while rendering React component…» en cualquier página `notFound()` de detalle. Verificado con una sonda temporal en `next dev` (eliminada después): ocurre igual en `/subscriptions/<uuid inexistente>` (etapa 5, `not-found.tsx` sin cambios en esta rama) y en `/payments/<uuid inexistente>`; el 404 global (`/ruta-que-no-existe`) solo muestra el 404 de recurso. En producción no ocurre: el E2E de Testing «el detalle de un pago o una suscripción inexistentes no registra errores en la consola» pasa sin ningún `console.error`/`warning`. No lo introduce esta etapa; queda para la issue aparte.
- [H3][menor] `docs/ROADMAP.md:138-142` — Los criterios de la etapa 6 siguen diciendo «privilegios de columna… insertar las columnas… actualizar las editables» y «Eliminar pago con confirmación», contrarios a D17/D18. Sugerencia: el Orchestrator los actualiza al registrar la etapa.
- [H4][menor] `docs/TESTING_GUIDELINES.md` lo ha modificado Develop (documento mantenido por Testing). El contenido revisado es coherente con lo implementado; el Orchestrator decide si lo acepta.
- [H5][menor] `supabase/migrations/20261205120000_register_subscription_payment.sql` (`btrim(p_notes, E' \t\r\n\f\v')`) frente a `schemas.ts` (`normalize("NFC").trim()`): por la API directa unas observaciones de solo espacios Unicode (NBSP, U+3000) se guardan tal cual en vez de `null`. Sin impacto de seguridad. Sugerencia: recortar también los espacios Unicode en la función, o documentar la diferencia.
- [H6][menor] `src/features/payments/components/register-payment-dialog.tsx:116` — El «hoy» por defecto y el `max` de la fecha salen del reloj del navegador (`todayInMadrid()` en el cliente) y no del `today` del servidor que ya recibe `PaymentsView`. Con el reloj del equipo mal puesto, el valor por defecto puede ser futuro (la BD lo rechaza con mensaje claro). Sugerencia: pasar el `today` del servidor al diálogo.

Observación (no es hallazgo): el usuario puede seguir editando su propia `next_billing_date` desde «Editar» (etapa 5, privilegio de columna), es decir, cambiar su renovación sin pago. Es coherente con el diseño de la etapa 5 y no afecta a datos ajenos; si se retrocede a un periodo ya pagado, la RPC responde `period_already_paid`.

### Tests añadidos
- `tests/integration/testing-adversarial.test.ts` (adaptado): `beforeEach` con `deleteDeletableUserData`; cada test crea su categoría, suscripción y pago; la suscripción de Ana se relee tras `insertPayment` (cambian `next_billing_date` y `updated_at`). Se mantienen todas las garantías: upsert de un pago ajeno → 42501 y pago intacto; upserts de categoría/suscripción ajena → 42501; embebidos y `or` solo devuelven datos propios; casos D5. Ninguna garantía deja de tener sentido.
- `tests/integration/testing-payments-adversarial.test.ts` (33 tests): importes hostiles por la API directa, límites aceptados, fecha futura en Madrid, periodos obsoletos/nulos, fecha nula, notas de solo espacios y 500/501 puntos de código, Bruno sobre suscripción ajena (y misma respuesta que inexistente), `p_user_id` extra, anónimo, `not_authenticated` (Postgres local), escrituras directas sobre pagos, renovación ajena, `add_billing_period` no expuesta, concurrencia 8×6 con obsoletas, pagos paralelos de suscripciones distintas, carrera pago/pausa, paridad TS/SQL por fuerza bruta.
- `tests/integration/testing-payments-history-limit.test.ts` (3 tests): regresión H1 (falla ahora).
- `tests/unit/testing-payments-domain.test.ts` (31 tests): límites de mes/año en Madrid (invierno y verano) y entradas hostiles al esquema.
- `tests/e2e/testing-payments.spec.ts` (4 tests): not-found sin errores de consola en producción, doble envío con servidor lento, foco del diálogo, gasto real con importe pagado.

### Archivos modificados por Testing
- `tests/integration/testing-adversarial.test.ts` (modificado)
- `tests/integration/testing-payments-adversarial.test.ts` (nuevo)
- `tests/integration/testing-payments-history-limit.test.ts` (nuevo)
- `tests/unit/testing-payments-domain.test.ts` (nuevo)
- `tests/e2e/testing-payments.spec.ts` (nuevo)
- `docs/test-reports/etapa-06-pagos-iter-1.md` (nuevo)
- (Temporal, creado y eliminado: `tests/dev/testing-not-found-probe.spec.ts`)
