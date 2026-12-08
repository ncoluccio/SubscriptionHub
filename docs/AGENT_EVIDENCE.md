# Evidencias del trabajo multiagente — SubscriptionHub

Cinco casos **reales** del ciclo Develop → Testing → FAIL → corrección → PASS, elegidos por su relevancia (seguridad, integridad financiera, concurrencia y regresiones). Todo lo que aparece aquí sale de [DEVELOPMENT_LOG.md](DEVELOPMENT_LOG.md), de los informes de [test-reports/](test-reports/), de [QA_REPORT.md](QA_REPORT.md) y del historial Git; cada caso enlaza sus fuentes. No se reproducen conversaciones: los agentes se comunican con *briefs*, *handoffs* e informes (plantillas en [AGENT_WORKFLOW.md](AGENT_WORKFLOW.md) §5).

| # | Caso | Etapa / tarea | Severidad | Iteraciones | Commit |
|---|---|---|---|---|---|
| 1 | El registro revelaba si un email ya tenía cuenta | 3 / 3.1 | bloqueante | 2 | `c4af448` |
| 2 | El historial y el «Gasto real registrado» se truncaban a 1000 pagos | 6 / 6.1 | mayor | 2 (+ issue #24) | `37da95e`, `17c65ef` |
| 3 | Una edición obsoleta devolvía la renovación a un periodo ya pagado | 9 / auditoría y 9.1 | HIGH | 3 | `e8bccfd` |
| 4 | La CSP de producción registraba una violación en todas las pantallas | 9 / 9.1 | MEDIUM | 3 | `e8bccfd` |
| 5 | Falso conflicto al editar justo después de otra operación, bajo carga | 10 / 10.1 | mayor | 2 (Develop `BLOQUEADO` en la 2.ª) | `c9e40e7` |

---

## Caso 1 — Enumeración de cuentas en el registro

| Campo | Contenido |
|---|---|
| Etapa y tarea | Etapa 3 «Autenticación», tarea 3.1, rama `feature/03-authentication` (issue #6) |
| Objetivo | Registro, login, logout y recuperación con Supabase Auth y confirmación de correo |
| Criterio afectado | RF-01.1: el registro «no revela si el email ya estaba registrado» ([REQUIREMENTS](REQUIREMENTS.md)) |
| Implementación de Develop (iteración 1) | La Server Action `register` devolvía el mensaje traducido del error de Supabase. `ARCHITECTURE.md` §4.4 afirmaba que Supabase devuelve un usuario ofuscado y que no se revelaban cuentas. Handoff `LISTO PARA REVISIÓN` con `test:e2e` 35/0/0 |
| Hallazgo de Testing | **H1 bloqueante**: con la confirmación de correo activada, Supabase responde `user_already_exists` (422) a un email confirmado y `over_email_send_rate_limit` (429) al repetir el registro de una cuenta pendiente; la app mostraba mensajes distintos a los de un email nuevo. La afirmación de §4.4 no era cierta con esta configuración. También H2 (mayor: error `Date.now()` en cada render autenticado) y H3–H6 menores |
| Evidencia | Regresión `tests/e2e/testing-regressions.spec.ts` → `test:e2e` 35 passed / 1 failed. Informe [etapa-03-authentication-iter-1.md](test-reports/etapa-03-authentication-iter-1.md) |
| Corrección pedida | Los hallazgos H1–H6 pasaron a Develop en la iteración 2 (regla del ciclo: se reenvían todos, tal como los redactó Testing); el handoff de esa iteración corrige los seis |
| Corrección de Develop | `getRegisterOutcome` con respuesta neutra idéntica para email nuevo, confirmado, pendiente y 429; §4.4 corregido. El Orchestrator verificó que los tests de Testing seguían intactos |
| Nueva revisión | **PASS** (iteración 2): 7 casos con respuesta idéntica en estado, mensaje, URL, cabeceras y cuerpo; la regresión de la iteración 1 pasa sin cambios. Informe [etapa-03-authentication-iter-2.md](test-reports/etapa-03-authentication-iter-2.md) |
| Test de regresión | `tests/e2e/testing-regressions.spec.ts` (más un test nuevo: repetir el registro de una cuenta pendiente, también con 429) |
| Commit | `c4af448` «feat: autenticación con Supabase Auth y layout autenticado (etapa 3)», integrado con el PR #8 (`3718b8a`) |
| Aprendizaje | Testing comprobó el comportamiento real de Supabase en lugar de aceptar lo documentado. Quedó un riesgo residual medido y aceptado (canal de tiempo, H7 de la iteración 2, ARCHITECTURE §4.8) |

## Caso 2 — Historial y totales truncados a 1000 pagos

| Campo | Contenido |
|---|---|
| Etapa y tarea | Etapa 6 «Pagos», tarea 6.1, rama `feature/06-payments` (issue #22) |
| Objetivo | Registro atómico de pagos e historial con «Gasto real registrado» |
| Criterio afectado | El resumen se calcula sobre **todos** los pagos y el historial muestra primero los más recientes |
| Implementación de Develop (iteración 1) | `listPaymentsPageData` leía el historial con una sola petición a PostgREST, sin orden ni paginación |
| Hallazgo de Testing | **H1 mayor**: PostgREST corta cada respuesta en `max_rows = 1000` (también en Supabase alojado). Con más de 1000 pagos, `/payments` mostraba 1000 pagos arbitrarios y el gasto del mes, del año y el total eran incorrectos, sin ningún error visible |
| Evidencia | `tests/integration/testing-payments-history-limit.test.ts`: «expected [ Array(1000) ] to have a length of 1001» → `test:integration` 332 passed / 1 failed. Informe [etapa-06-pagos-iter-1.md](test-reports/etapa-06-pagos-iter-1.md) |
| Corrección pedida | Decisión del Orchestrator: H1, H5 y H6 a Develop; H2 (avisos de `notFound()` en `next dev`, previo) a la issue #23; H3 (criterios del ROADMAP desfasados) lo actualiza el Orchestrator; H4 aceptado |
| Corrección de Develop | `src/lib/supabase/fetch-all.ts` (`fetchAllRows`), aplicado a pagos y también a suscripciones y categorías, que tenían el mismo límite |
| Nueva revisión | **PASS** (iteración 2): la regresión pasa sin modificar (1001 pagos y resumen completo); `test:integration` 335/335. Testing añadió un hallazgo menor, H7: la paginación por desplazamiento puede repetir u omitir filas si hay escrituras entre páginas → issue #24. Informe [etapa-06-pagos-iter-2.md](test-reports/etapa-06-pagos-iter-2.md) |
| Seguimiento | Rama `fix/dev-notfound-and-pagination`: paginación por clave (*keyset*) con deduplicación por `id`; Testing añadió `testing-fetch-all-keyset-adversarial.test.ts` (15 nombres hostiles contra el filtro). PASS en 2 iteraciones ([issues-23-24-iter-1.md](test-reports/issues-23-24-iter-1.md), [iter-2](test-reports/issues-23-24-iter-2.md)) |
| Test de regresión | `tests/integration/testing-payments-history-limit.test.ts` y `tests/integration/testing-fetch-all-keyset-adversarial.test.ts` |
| Commits | `37da95e` «feat: registro e historial de pagos (etapa 6)» (PR #25) y `17c65ef` «fix: … paginación keyset en fetchAllRows» (PR #26) |
| Aprendizaje | Un límite de infraestructura silencioso producía cifras financieras incorrectas. La primera corrección tenía su propio punto débil, que la revisión siguiente detectó y el Orchestrator derivó a una issue en lugar de bloquear la etapa |

## Caso 3 — Una edición obsoleta revertía una renovación ya pagada (QA-001)

| Campo | Contenido |
|---|---|
| Etapa y tarea | Etapa 9 «QA y seguridad»: auditoría inicial de Testing (antes de cualquier corrección) y tarea 9.1 de Develop, rama `feature/09-quality-security-audit` (issue #31) |
| Objetivo | Auditoría integral independiente antes de publicar |
| Criterio afectado | Pagos: «una petición obsoleta no registra otro periodo», «sin renovación sin pago» y «sin falsos conflictos» |
| Situación de partida | La función `register_subscription_payment` (etapa 6) ya era atómica, pero `updateSubscription` escribía siempre `next_billing_date` con el valor del formulario y sin control de concurrencia |
| Hallazgo de Testing | **QA-001 HIGH**: con «Editar» abierto, si se registraba un pago en otra pestaña, guardar cualquier cambio devolvía la renovación al periodo ya abonado («Vencida» e imposible de pagar). QA-002 y QA-003 (MEDIUM): variantes sin concurrencia (fijar un periodo ya pagado; mover la fecha de inicio después de los pagos) |
| Evidencia | Ejecución de depuración: la fila quedó `{"name":"Obsoleta renombrada","next_billing_date":"2026-11-26"}` con el pago de `2026-11-26` registrado (esperado `2026-12-26`). Regresión `tests/e2e/testing-audit-integrity.spec.ts`, que falla. Testing documentó que en la primera ejecución su propia prueba pasaba por un defecto del test (leía la BD antes de terminar el guardado) y lo corrigió. [QA_REPORT](QA_REPORT.md) §3 (QA-001), [etapa-09-audit-iter-1.md](test-reports/etapa-09-audit-iter-1.md) |
| Corrección pedida | Priorización del Orchestrator: tarea 9.1 con QA-001 a QA-005, QA-013 y menores. Decisión añadida: QA-002/QA-003 también en la BD con un trigger, porque un usuario puede actualizar su fila por la API REST sin pasar por la Server Action |
| Corrección de Develop | Concurrencia optimista por `updated_at` (lectura previa y `UPDATE … .eq("updated_at", expected)`; conflicto con mensaje y `router.refresh()`); `next_billing_date` solo se escribe si cambia; migración `20261206120000_subscriptions_paid_periods_guard.sql` (trigger `BEFORE UPDATE`, `security invoker`, `search_path` vacío) con 22 pruebas pgTAP |
| Nueva revisión | **FAIL** en la iteración 2 por otro motivo (caso 4), con QA-001 a QA-003 **VERIFIED**: regresiones sin modificar en verde; carrera pago/edición con dos sesiones (20 rondas) sin duplicados; el trigger no se pudo saltar (UPDATE masivo, upsert, RPC, anónimo, otro usuario). **PASS** final en la iteración 3. [etapa-09-audit-iter-2.md](test-reports/etapa-09-audit-iter-2.md), [iter-3](test-reports/etapa-09-audit-iter-3.md) |
| Tests de regresión | `tests/e2e/testing-audit-integrity.spec.ts`, `tests/integration/testing-paid-periods-guard.test.ts`, `tests/e2e/testing-iter2-edit-and-csp.spec.ts` (sin falsos conflictos y conflicto real con dos pestañas) |
| Commit | `e8bccfd` «fix: auditoría integral de calidad y seguridad (etapa 9)», PR #32 (`73db38a`) |
| Aprendizaje | Una operación atómica no basta si otro camino de escritura puede contradecirla: la regla se garantiza en la aplicación y en la base de datos |

## Caso 4 — Violación de CSP por la detección de JIT de Zod (QA-014)

| Campo | Contenido |
|---|---|
| Etapa y tarea | Etapa 9, tarea 9.1, iteraciones 2 y 3 |
| Objetivo | Corregir QA-004 (faltaban cabeceras de seguridad) sin errores ni violaciones de CSP en ninguna pantalla |
| Implementación de Develop (iteración 1) | Cabeceras con `headers()` en `next.config.ts` (CSP sin `'unsafe-eval'` en producción). `ARCHITECTURE.md` §14.1 afirmaba que la suite E2E y `test:dev` demostraban la ausencia de errores de CSP, y `DESIGN_SYSTEM.md` §10.1 daba unas buenas prácticas de Lighthouse sin medir |
| Hallazgo de Testing | **QA-014 MEDIUM**: Zod 4 comprueba al cargar si puede usar `Function("")`; la CSP lo bloquea y el navegador registra una violación `script-src eval` en cada carga de página. `test:dev` no lo veía (permite `'unsafe-eval'`) y Playwright no entrega estas violaciones como mensajes de `console`, así que las afirmaciones de la documentación no se sostenían |
| Evidencia | `tests/e2e/testing-iter2-edit-and-csp.spec.ts` (escucha `securitypolicyviolation`): 11 violaciones en 8 pantallas → `test:e2e` 185/186; Lighthouse de `/login`: buenas prácticas 96 (antes 100). [QA_REPORT](QA_REPORT.md) §3 (QA-014), [etapa-09-audit-iter-2.md](test-reports/etapa-09-audit-iter-2.md) |
| Corrección pedida | QA-014 pasó a Develop (iteración 2) con la corrección que exigía Testing: **no** relajar la CSP (sin `'unsafe-eval'`), desactivar la detección de JIT de Zod y corregir las afirmaciones no medidas de la documentación |
| Corrección de Develop | `src/lib/zod.ts` como único punto de entrada de Zod con `z.config({ jitless: true })`; los esquemas importan de ahí; `tests/unit/zod-entry.test.ts` impide importaciones directas; ARCHITECTURE §14.1 y DESIGN_SYSTEM §10.1 corregidos con lo medido |
| Nueva revisión | **PASS** (iteración 3): la spec de CSP pasa sin modificar; ningún `eval(` en los chunks; Lighthouse buenas prácticas y accesibilidad 100/100 en 4 pantallas; Testing añadió una prueba de paridad que demuestra que `jitless` no cambia ninguna validación. [etapa-09-audit-iter-3.md](test-reports/etapa-09-audit-iter-3.md) |
| Tests de regresión | `tests/e2e/testing-iter2-edit-and-csp.spec.ts`, `tests/unit/zod-entry.test.ts`, `tests/unit/testing-zod-jitless-parity.test.ts` (15 pruebas, 14 esquemas) |
| Commit | `e8bccfd` (PR #32). En producción, la verificación de consola sin violaciones de CSP está en [PRODUCTION_CHECKLIST](PRODUCTION_CHECKLIST.md) §5 |
| Aprendizaje | Una afirmación en la documentación no es una evidencia. Cuando una herramienta tiene un punto ciego (la consola de Playwright), la prueba debe observar el evento real |

## Caso 5 — Falso conflicto al editar bajo carga (etapa 10, H1)

| Campo | Contenido |
|---|---|
| Etapa y tarea | Etapa 10 «Publicación», tarea 10.1 (fase A), rama `feature/10-production-deployment` (issue #33) |
| Objetivo | Preparar el despliegue de producción con la suite completa estable |
| Implementación de Develop (iteración 1) | Preparación de producción. Develop observó que `testing-iter2-edit-and-csp.spec.ts:86` fallaba de forma intermitente con 2 workers (pasaba con 1) y lo derivó a Testing para diagnosticar la causa, sin modificar el test |
| Hallazgo de Testing | **H1 mayor**: no era un fallo del test sino de la aplicación. El diálogo se cerraba al responder la Server Action, pero la página revalidada llegaba entre 76 y 526 ms después con el servidor cargado; si se pulsaba «Editar» en ese intervalo, el formulario usaba la copia anterior (`updated_at` obsoleto) y guardar daba un conflicto aunque nadie más hubiera cambiado nada. Propuso tres opciones de corrección |
| Evidencia | `:86 --repeat-each 6` → 4 de 6 fallos; nueva regresión `tests/e2e/testing-stage10-stale-edit.spec.ts` → 3 de 5 fallos con un worker. [etapa-10-deployment-iter-1.md](test-reports/etapa-10-deployment-iter-1.md) |
| Corrección pedida | El Orchestrator reenvió H1–H3 a Develop (iteración 2) |
| Corrección de Develop | Opción 2 de Testing: las acciones devuelven la suscripción actualizada y `src/features/subscriptions/latest.ts` usa la versión más reciente por `updated_at` hasta que la página trae una igual o posterior. Develop devolvió **`BLOQUEADO`** en el criterio de cierre: seguían fallos intermitentes, todos por espera de 10 s con la acción pendiente y ninguno con el aviso de conflicto; midió 17–21 s de respuesta con 60 GET simultáneos también **sin** la corrección |
| Nueva revisión | El Orchestrator derivó a Testing la evaluación del diseño de carga. **PASS** (iteración 2): Testing confirmó que los fallos restantes eran saturación provocada por su propia regresión; redujo la carga sin relajar la aserción y demostró contra una copia **sin** la corrección que la regresión sigue detectando el defecto (7/15 fallos, todos con el aviso de conflicto) mientras la corrección pasa 15/15; suite completa 188/188. [etapa-10-deployment-iter-2.md](test-reports/etapa-10-deployment-iter-2.md) |
| Test de regresión | `tests/e2e/testing-stage10-stale-edit.spec.ts` (con un test de dos pestañas añadido) y `tests/unit/subscription-latest.test.ts` |
| Commit | `c9e40e7` «feat: preparar el despliegue de producción (etapa 10, fase A)», PR #35 (`d0d04ac`) |
| Pendiente | H4 menor: `latest.ts` compara `updated_at` con precisión de milisegundos → issue #34, abierta |
| Aprendizaje | Develop no forzó un PASS: declaró el bloqueo con mediciones. Testing corrigió su propia prueba sin debilitarla y lo demostró con una línea base sin la corrección |

---

## Otras evidencias breves

- **El primer intento de revisión no se simuló.** En la etapa 0, la invocación `Agent` con `subagent_type: "testing"` falló con el error real «Agent type 'testing' not found» (los agentes se habían creado durante la sesión). Se registró como `NO EJECUTADO` y se repitió tras reiniciar la sesión ([DEVELOPMENT_LOG](DEVELOPMENT_LOG.md), «Etapa 0»).
- **Testing corrigió al Orchestrator.** En la tarea 10.2, la checklist afirmaba que el PR #36 no había tenido ejecución `pull_request` de la CI; Testing encontró el run 47904352749, creado después del merge y cancelado (`FAIL`, H1 mayor). El origen era una entrada del propio registro del Orchestrator, que se corrigió con la explicación ([etapa-10-release-iter-2.md](test-reports/etapa-10-release-iter-2.md)).
- **Un rechazo de red ya no pierde el formulario.** Etapa 8, H1 mayor: si la Server Action no respondía, el error llegaba a `error.tsx`, el diálogo se cerraba y se perdía lo escrito; corregido con `callAction` en los seis diálogos y verificado sin red (abort y HTTP 500) ([etapa-08-user-experience-iter-1.md](test-reports/etapa-08-user-experience-iter-1.md), [iter-2](test-reports/etapa-08-user-experience-iter-2.md)).
