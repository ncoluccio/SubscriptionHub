# Informe de QA — SubscriptionHub

Documento de pruebas mantenido por el agente **Testing**. El §0 es el **resumen ejecutivo final de la entrega** (etapa 11, issue #39). Las secciones §1–§9 corresponden a la etapa 9 «Auditoría integral de calidad, seguridad y regresión» (issue #31) y recogen la **auditoría inicial independiente (iteración 1)**, hecha antes de cualquier corrección de Develop, la **verificación independiente de las correcciones (iteración 2, §8)** y la **verificación de QA-014 con la regresión final (iteración 3, §9)**. Estados: VERIFIED → IN_PROGRESS → FIXED → VERIFIED / DEFERRED; solo Testing marca VERIFIED, y solo tras comprobarlo.

Documentos relacionados: [SECURITY_REVIEW.md](SECURITY_REVIEW.md), [REQUIREMENTS_TRACEABILITY.md](REQUIREMENTS_TRACEABILITY.md), informes de las iteraciones [1](test-reports/etapa-09-audit-iter-1.md), [2](test-reports/etapa-09-audit-iter-2.md) y [3](test-reports/etapa-09-audit-iter-3.md).

## 0. Resumen ejecutivo final (etapa 11 · tarea 11.2 y revisión final · 07/12/2026)

Consolidación de los **últimos resultados satisfactorios reales** de SubscriptionHub 1.0.0 (`main` = `origin/main` = tag `v1.0.0` = `12a8f43`), separados por entorno. Las cifras salen de ejecuciones con salida registrada (informes de Testing, `DEVELOPMENT_LOG.md` y `gh run view`); no se suman ejecuciones repetidas ni se cuentan las omitidas como pasadas. Las secciones §1–§9 son el histórico de la auditoría de la etapa 9 y se conservan sin cambios.

> **Quality Gates finales de la etapa 11: en §0.5** (revisión final de Testing, 07/12/2026, rama `feature/11-final-delivery`, HEAD `14efcc4` + cambios sin commit de la etapa 11). §0.2 conserva la última batería completa anterior (etapa 10) como referencia histórica.

### 0.1 Estado global

| Ámbito | Estado | Fuente |
|---|---|---|
| Requisitos obligatorios de Speed Paradigm (R01–R17) | 16 PASS (R01–R16) + R-DOC PASS · 0 FAIL · PENDING: R17 (formulario, acción del usuario) | [REQUIREMENTS_TRACEABILITY.md](REQUIREMENTS_TRACEABILITY.md) §1 |
| Hallazgos de la auditoría de calidad y seguridad (etapa 9) | 14: 12 VERIFIED, 2 DEFERRED justificados (QA-011 acciones por etiqueta; QA-013 rendimiento móvil), 0 abiertos | §2 y §3 |
| CI de `main` | Verde en los 3 jobs (run 47927900509) | §0.3 |
| Producción | Accesible, segura y sin secretos expuestos (smoke sin cuenta demo 7/7, Testing); recorrido con la cuenta demo 17/17 (usuario) | §0.4 |

### 0.2 Local (Windows 11, Node 24, Supabase local en Docker, Chromium de Playwright)

Última batería completa en local: **Testing, tarea 10.1, iteración 2 (05/12/2026)**, sobre el código que se confirmó en `c9e40e7` (PR #35). Entre ese código y `main` (`12a8f43`) solo cambian la versión de `package.json`/`package-lock.json` (1.0.0), un comentario de `supabase/config.jsonc` y un spec de la smoke (`git diff c9e40e7 12a8f43 --stat -- src supabase tests …`): el código de la aplicación es el mismo. Informe: [etapa-10-deployment-iter-2.md](test-reports/etapa-10-deployment-iter-2.md).

| Comprobación | Resultado | Ejecución |
|---|---|---|
| ESLint (`npm run lint`) | exit 0 | 10.1 iter. 2 (05/12); repetido en 10.2 iter. 3 (07/12, `d0d04ac` + cambios de documentación y versión) |
| TypeScript (`npm run typecheck`) | exit 0 | Ídem |
| Formato (`npm run format:check`) | exit 0 | Ídem |
| Unitarias (`npm run test`) | 63 archivos, **1676** pasan | 10.2 iter. 3 (07/12) |
| Cobertura (`npm run test:coverage`) | Sentencias 99,79 % · ramas 97,89 % · funciones 100 % · líneas 100 %; umbral global y de `src/lib/domain/` (90 %) cumplidos | 10.1 iter. 2 |
| Base de datos (`db reset` + `npm run test:db`, pgTAP) | 7 migraciones + *seed*; **133** pruebas PASS | 10.1 iter. 2 |
| Integración (`npm run test:integration`, RLS y restricciones) | 22 archivos, **404** pasan | 10.1 iter. 2 |
| E2E (`npm run test:e2e`, build de producción en `:3201`, 2 *workers*) | **188/188**, 0 omitidas, 0 errores en el log del servidor | 10.1 iter. 2 |
| Modo dev (`npm run test:dev`) | **9/9**, 0 errores ni *insights* de Next | 10.1 iter. 2 |
| Build (`npm run build`) | exit 0 | 10.2 iter. 1 (07/12) |
| Validación de variables de producción en el build | Falla como se espera con valores `http` o una clave `sb_secret_…`; pasa con valores https válidos; nunca imprime valores | 10.1 iter. 2 |
| Auditoría de dependencias (`npm audit` y `--omit=dev`) | 0 vulnerabilidades | 10.1 iter. 2 |
| Secretos (Gitleaks `git --all` y `dir`, `--redact`) | `git`: 40 commits, 1 coincidencia = falso positivo conocido `tests/unit/secret-redaction.test.ts:11`; `dir`: 56, todas en archivos ignorados (`.env*.local`, `.next/`) salvo ese falso positivo | **Etapa 11, esta tarea (07/12, HEAD `14efcc4`)** |
| Lighthouse (buenas prácticas y accesibilidad) | 100/100 en `/login`, `/dashboard`, `/subscriptions` y `/payments` | Etapa 9 iter. 3 (§9.1); QA-013 (rendimiento móvil) DEFERRED |

Subconjuntos ya incluidos en los totales anteriores (no se suman aparte):

- **Seguridad**: `rls-security` (39 pruebas de integración: aislamiento entre usuarios, privilegios de columnas, pagos inmutables), adversariales de Testing (`testing-adversarial`, `-payments-`, `-categories-`, `-fetch-all-keyset-`), pgTAP de privilegios y E2E `testing-audit-security-headers` y `testing-iter2-edit-and-csp` (cabeceras y CSP sin violaciones).
- **Concurrencia**: `payments-concurrency` (7) y `testing-audit-concurrency-and-api` (3) en integración; E2E `testing-stage10-stale-edit` (edición obsoleta y dos pestañas). Además, en 10.1 iter. 2 se repitió la regresión con `--repeat-each 5 --workers 2`: 15/15.
- **Atomicidad y *rollback***: pgTAP `payments_register.test.sql` (la RPC de pago no deja escrituras parciales cuando falla) y `subscriptions_paid_periods_guard.test.sql`; integración `payments-management`.

### 0.3 CI (GitHub Actions, `ubuntu-latest`, Supabase local en el runner)

Datos obtenidos el 07/12/2026 con `gh run view <id> --json …` y `gh run view <id> --log`. Cada run ejecuta: `npm ci` (con auditoría), lint, typecheck, formato, unitarias, cobertura y build; Supabase desde cero, linter de BD, pgTAP, tipos al día e integración; E2E y `test:dev`.

| Run | Evento | Commit | Resultado | Unitarias | Cobertura (sent./ramas/func./líneas) | pgTAP | Integración | E2E | `test:dev` | `npm ci` |
|---|---|---|---|---|---|---|---|---|---|---|
| **47927900509** | `push` a `main` tras el PR #38 (21:53–22:02Z) | `12a8f43` (= `v1.0.0`, lo desplegado) | success, 3/3 jobs | 1676 | 99,79 / 97,89 / 100 / 100 | 133 PASS | 404 | 188 passed | 9 passed | 0 vulnerabilidades |
| 47923917714 | `pull_request` #38 `develop` → `main` (21:31–21:52Z) | `c0e676e` | success, 3/3 jobs | 1676 | 99,79 / 97,89 / 100 / 100 | 133 PASS | 404 | 188 passed | 9 passed | 0 vulnerabilidades |
| 47904672184 | `push` a `main` tras el PR #36 (19:52–20:05Z) | `d28a362` | success, 3/3 jobs | — (**) | — (**) | — (**) | — (**) | — (**) | — (**) | — (**) |

(**) Solo he consultado el estado de los jobs (los 3 en success); las cifras de ese commit son anteriores a la versión 1.0.0 y las sustituye el run 47927900509. Los logs de los runs 47927900509 y 47923917714 no muestran pruebas omitidas, *flaky* ni fallidas en los resúmenes de Vitest y Playwright.

### 0.4 Producción (https://subscriptionhub-app.vercel.app)

Vercel Hobby (`fra1`), despliegue `READY` del commit `12a8f43`; Supabase `eu-central-1`. Todas las comprobaciones son **de solo lectura**; no se ha registrado ninguna cuenta ni modificado ningún dato.

| Comprobación (07/12/2026) | Resultado |
|---|---|
| `SMOKE_BASE_URL=https://subscriptionhub-app.vercel.app npm run test:smoke` sin cuenta demo | exit 0: **7 pasan**, 10 omitidas (los recorridos con la cuenta demo: 1 de `production.spec.ts` y 9 de `testing-demo-tour.spec.ts`). Cubre acceso público sin Vercel Authentication, HTTPS + HSTS y redirección 308, cabeceras de seguridad sin `X-Powered-By`, rutas privadas → `/login`, 404 propia, ningún secreto en el HTML ni en el JS y consola sin violaciones de CSP ni errores en las pantallas públicas |
| `curl` anónimo | `/login` 200; `/` y `/dashboard` 307 → `/login`; `/subscriptions` 307 → `/login?next=%2Fsubscriptions`; `/no-existe` 404; `http://` 308 → `https://`. La URL del despliegue concreto responde 302 a `vercel.com/sso-api` (protegida; se entrega el dominio de producción) |
| Base de datos de producción (`supabase db query --read-only`) | Cuenta demo confirmada con 10 categorías, 9 suscripciones y 33 pagos; 1 usuario en total. La revisión de RLS, privilegios y triggers de producción se hizo en la etapa 10 ([etapa-10-release-iter-1.md](test-reports/etapa-10-release-iter-1.md)) |
| Recorrido con la cuenta demo (`tests/smoke/testing-demo-tour.spec.ts` + el recorrido de `production.spec.ts`) | **17 passed (28,9 s)**, ejecutado por el usuario en su terminal con la cuenta demo (registrado en `DEVELOPMENT_LOG.md`, etapa 11). Testing no tiene la contraseña: lo contrastó con una consulta `--read-only` posterior (1 usuario, 10 categorías, 9 suscripciones, 33 pagos, 0 sesiones abiertas: sin escrituras y con el cierre de sesión efectivo) y ejecutó el mismo spec en local con la cuenta del *seed* (§0.5) |

Limitación conocida de producción (documentada en el README y en `DEPLOYMENT.md` §5.3): sin SMTP propio no funcionan el registro con confirmación por correo ni la recuperación de contraseña; la cuenta demo, creada confirmada, no depende del correo.

### 0.5 Quality Gates finales de la etapa 11 (revisión final de Testing, 07/12/2026)

Rama `feature/11-final-delivery`, HEAD `14efcc4` (árbol = `main` = `v1.0.0` = `12a8f43`) más los cambios sin commit de la etapa 11: documentación, script de capturas, un comentario en `.env.example` y `supabase/seed.sql`, el texto de un error en `src/lib/supabase/env.ts` y los archivos de Testing. Windows 11, Node 24, Supabase local (Docker), Chromium de Playwright. Informe: [etapa-11-final-iter-1.md](test-reports/etapa-11-final-iter-1.md).

| # | Comando | Código | Resultado real |
|---|---|---|---|
| 1 | Verificaciones Git | — | Rama correcta; `main` = `origin/main` = `12a8f43`; solo `.env.example` y `.env.test.example` versionados |
| 2 | `npm ci` | 0 | 638 paquetes, 0 vulnerabilidades |
| 3 | `npm run lint` | 0 | También repetido tras los últimos cambios de Testing |
| 4 | `npm run typecheck` | 0 | Ídem |
| 5 | `npm run format:check` | 0 | Ídem |
| 6 | `npm run test` | 0 | 63 archivos, **1676** pasan (también repetido al final) |
| 7 | `npm run test:coverage` | 0 | Sentencias 99,79 % · ramas 97,89 % · funciones 100 % · líneas 100 %; umbrales global y de `src/lib/domain/` cumplidos |
| 8 | `npm audit` / `npm audit --omit=dev` | 0 / 0 | 0 vulnerabilidades |
| 9 | `npx supabase db reset` | 0 | 7 migraciones + *seed* |
| 10 | `npx supabase db lint --schema public --fail-on warning` | 0 | Sin errores |
| 11 | `npm run test:db` (pgTAP) | 0 | 4 archivos, **133** pruebas, PASS |
| 12 | `npm run test:integration` | 0 | 22 archivos, **404** pasan |
| 13 | `npm run build` | 0 | — |
| 14 | `E2E_BASE_URL=http://localhost:3201 npm run test:e2e` | 0 | **188 passed**, 0 omitidas; log del servidor: 0 errores |
| 15 | `npm run test:dev` (sin otras suites en paralelo) | 0 | **9 passed**; 0 errores e *insights* de Next |
| 16 | Instalación desde cero: `git clone` en una carpeta temporal → `npm ci` → `.env.local` con `API_URL`/`PUBLISHABLE_KEY` de `npx supabase status -o env` → `npm run build` → `next start -p 3303` | 0 | `/login` 200 y `/dashboard` 307 → `/login`. Se borró la copia al terminar |
| 17 | `SMOKE_BASE_URL=http://localhost:3303 SMOKE_DEMO_EMAIL=ana@example.test SMOKE_DEMO_PASSWORD=<del seed local> npm run test:smoke` (contra esa instalación) | 0 | **16 passed, 1 skipped** (HTTPS/HSTS, solo aplicable a la URL pública); incluye los 9 pasos de `testing-demo-tour.spec.ts` |
| 18 | `SMOKE_BASE_URL=https://subscriptionhub-app.vercel.app npm run test:smoke` (sin cuenta demo) | 0 | 7 passed, 10 skipped (recorridos con la cuenta demo, que el usuario ejecutó con 17/17) |
| 19 | Gitleaks `git --log-opts=--all` / `dir` (`--redact`) | 1 / 1 | `git`: 40 commits, 1 coincidencia = falso positivo conocido `tests/unit/secret-redaction.test.ts:11`. `dir`: 78, todas en archivos ignorados (`.next/` 75, `.env.local` 1, `.env.test.local` 1) salvo ese falso positivo; ninguna en `docs/screenshots/` ni en los documentos nuevos |
| 20 | Enlaces internos (comprobador de Testing, 63 `.md`, archivos y anclas) y Mermaid (4 diagramas, Mermaid 11.17.2 en Chromium) | 0 | 0 enlaces rotos; 4 diagramas válidos |

Al terminar: BD local en estado de *seed* (`db reset`: 2 usuarios; 20 categorías, 13 suscripciones y 13 pagos) y ningún servidor en marcha.
**Iteración 2 de la revisión final (07/12/2026)**: Develop corrigió M1 y M2 (cifras «hasta la etapa 10», fila de la smoke del README con 17/17 y referencias de `.env.test.example` y `playwright.screenshots.config.ts`); M3 (marcador `dd/mm/yyyy` en `06-payments.png`) aceptado por el Orchestrator como cosmético. Cambios solo de documentación y comentarios, sin código ejecutable nuevo: `format:check`, `lint` y `typecheck` → 0; enlaces internos (64 `.md`) → 0 rotos; Mermaid → 4/4 válidos. Las filas 2 y 6–19 no se repiten por ese motivo (sus resultados de la iteración 1 siguen vigentes); las 3–5 y 20 sí. Informe: [etapa-11-final-iter-2.md](test-reports/etapa-11-final-iter-2.md).
**Iteración 3 de la revisión final (07/12/2026)**: Develop corrigió M4 y M5 (`DEPLOYMENT.md` §10: la suite tiene 17 tests, 7 sin sesión y 10 con la cuenta demo; `PRODUCTION_CHECKLIST.md` §10: filas de la etapa 10 fechadas y fila nueva de la etapa 11). Recuento verificado por Testing con `playwright test --config playwright.smoke.config.ts --list` → 17 tests en 3 archivos (`production.spec.ts` 6 + 1, `testing-console.spec.ts` 1, `testing-demo-tour.spec.ts` 9). Solo cambiaron esos dos documentos; `format:check` y `lint` → 0; enlaces (65 `.md`) → 0 rotos. Informe: [etapa-11-final-iter-3.md](test-reports/etapa-11-final-iter-3.md).

## 1. Alcance, metodología y entorno

**Alcance**: todo el repositorio en la rama `feature/09-quality-security-audit` (creada desde `develop` = `2a18313`; `main` = `04cda6f`, sin cambios): arquitectura, autenticación, RLS y permisos, seguridad de la aplicación, secretos (árbol e historial), dependencias, base de datos, cálculos financieros, fechas y renovaciones, pagos y concurrencia, regresión funcional, escenarios E2E completos, cobertura, estabilidad, accesibilidad, rendimiento, entornos, GitHub Actions y documentación multiagente (§2–§23 de los requisitos de la etapa).

**Metodología**:
- Revisión de código y documentación (`src/`, `supabase/`, `tests/`, `.github/workflows/ci.yml`, `CLAUDE.md`, `.claude/agents/`, `docs/`).
- Batería completa de comprobaciones ejecutada por Testing (§4), con códigos de salida reales.
- Pruebas nuevas de auditoría (§6) para aportar evidencia donde no existía: escenarios E2E completos de §15, integridad de la edición de suscripciones, cabeceras de seguridad, concurrencia multiusuario, superficie GraphQL/recuentos y batería consolidada de finanzas y fechas. Una prueba que falla por un defecto real es la evidencia del hallazgo y debe seguir fallando hasta su corrección.
- Herramientas externas autorizadas: Gitleaks (imagen oficial en Docker), Lighthouse (`npx lighthouse`, sin añadirlo a `package.json`), `gh` en modo lectura.
- Severidades según §3 de los requisitos de la etapa; no se rebajan.

**Entorno**: Windows 11 Pro; Node 24.14.1, npm 11.11.0; Supabase local (CLI 3.5.0, Docker; API 54321, BD 54322, Mailpit 54324) con `.env.test.local`; Chromium de Playwright 1.65.1; E2E contra el build de producción en `http://localhost:3201`; `test:dev` en `next dev` (puerto 3100); Lighthouse contra `next start` en el puerto 3301. Nunca se usó `service_role`; nunca se tocó producción ni recursos remotos (solo lectura de GitHub Actions). El `npm run dev` del usuario no estaba en marcha (puerto 3000 libre), por lo que `npm ci` se ejecutó de verdad.

## 2. Resumen

| Severidad | Iteración 1 (abiertos) | Iteración 2 (estado) | Iteración 3 (estado final) |
|---|---|---|---|
| CRITICAL | 0 | 0 | 0 |
| HIGH | 1 (QA-001) | QA-001 VERIFIED | QA-001 VERIFIED |
| MEDIUM | 4 (QA-002, QA-003, QA-004, QA-013) | QA-002 y QA-003 VERIFIED; QA-004 FIXED, **no verificado** (QA-014); QA-013 DEFERRED | QA-002, QA-003 y QA-004 VERIFIED; QA-013 DEFERRED |
| LOW | 8 (QA-005 a QA-012) | QA-005 a QA-010 y QA-012 VERIFIED; QA-011 DEFERRED | QA-005 a QA-010 y QA-012 VERIFIED; QA-011 DEFERRED |
| Nuevos (iteración 2) | — | QA-014 (MEDIUM, OPEN) | QA-014 VERIFIED |

Sin acceso cruzado entre usuarios, sin omisión de autenticación, sin secretos privados, sin vulnerabilidades de dependencias. El defecto principal de la iteración 1 era de integridad de las renovaciones al editar una suscripción con pagos (QA-001 a QA-003). Estado final (iteración 3): todo corregido y verificado salvo QA-011 y QA-013, que quedan DEFERRED con justificación; veredicto **PASS** (§7).

## 3. Hallazgos

| ID | Título | Severidad | Módulo | Archivo:línea | Estado |
|---|---|---|---|---|---|
| QA-001 | Una edición obsoleta revierte la renovación pendiente a un periodo ya pagado | HIGH | Suscripciones / pagos | `src/features/subscriptions/actions.ts:96`, `:188` | VERIFIED |
| QA-002 | Se puede fijar como próxima renovación un periodo ya abonado | MEDIUM | Suscripciones | `src/features/subscriptions/actions.ts:161-207`; `schemas.ts:182-200` | VERIFIED |
| QA-003 | Se puede mover la fecha de inicio después de pagos registrados | MEDIUM | Suscripciones | `src/features/subscriptions/actions.ts:161-207` | VERIFIED |
| QA-004 | Faltan las cabeceras de seguridad HTTP | MEDIUM | Seguridad / configuración | `next.config.ts:13-25` | VERIFIED |
| QA-005 | Cabecera `X-Powered-By: Next.js` expuesta | LOW | Seguridad / configuración | `next.config.ts:13` | VERIFIED |
| QA-006 | README desactualizado | LOW | Documentación | `README.md:5`, `:9` | VERIFIED |
| QA-007 | ARCHITECTURE desalineada con la implementación | LOW | Documentación | `docs/ARCHITECTURE.md:23`, `:67`, `:209`, `:432` | VERIFIED |
| QA-008 | TESTING_GUIDELINES: comprobaciones de la etapa 9 incompletas | LOW | Documentación de pruebas | `docs/TESTING_GUIDELINES.md:40` | VERIFIED |
| QA-009 | Incoherencias menores en la documentación multiagente | LOW | Multiagente | `docs/AGENT_WORKFLOW.md:106`, `:56` | VERIFIED |
| QA-010 | Umbral de cobertura global, no por módulo | LOW | Pruebas | `vitest.config.mts:55` | VERIFIED |
| QA-011 | Acciones de GitHub fijadas por etiqueta, no por SHA | LOW | CI | `.github/workflows/ci.yml:25-26`, `:146` | DEFERRED |
| QA-012 | Compatibilidad de navegadores (RNF-10) sin verificar fuera de Chromium | LOW | Pruebas | `playwright.config.ts` | VERIFIED (limitación documentada) |
| QA-013 | Tiempo de bloqueo alto en `/dashboard` y LCP lento en `/payments` (Lighthouse móvil) | MEDIUM | Rendimiento | `src/features/dashboard/components/`, `src/app/(app)/payments/page.tsx` | DEFERRED |
| QA-014 | La CSP de producción registra una violación `script-src eval` en todas las pantallas (detección de JIT de Zod 4) | MEDIUM | Seguridad / configuración | `src/lib/security-headers.ts`; Zod en el chunk cliente compartido | VERIFIED |

### QA-001 — Una edición obsoleta revierte la renovación pendiente a un periodo ya pagado

- **Severidad**: HIGH (§3: «renovaciones incorrectas», «transacciones inconsistentes»; §13: «una petición obsoleta no registra otro período», «sin renovación sin pago»).
- **Módulo**: suscripciones / pagos. **Archivo**: `src/features/subscriptions/actions.ts:96` (`toWritableColumns` incluye siempre `next_billing_date: input.nextBillingDate`) y `:188` (`update` sin comprobar que la fila no ha cambiado desde que se abrió el formulario). El formulario envía la renovación cargada al abrir el diálogo (`subscription-form-dialog.tsx:113`).
- **Descripción**: la RPC `register_subscription_payment` es atómica y serializa los pagos, pero `updateSubscription` no tiene control de concurrencia. Si se registra un pago (otra pestaña, otro dispositivo o el propio diálogo de pago) mientras está abierto el diálogo «Editar suscripción», al guardar cualquier cambio (p. ej. el nombre) se reescribe `next_billing_date` con el valor antiguo: la renovación ya abonada vuelve a figurar como pendiente («Vencida»), y su pago es imposible (`period_already_paid`). El dashboard la cuenta como vencida y el historial queda incoherente con la renovación.
- **Evidencia**: ejecución de depuración del test (Playwright, build de producción, Supabase local): tras guardar, la fila quedó `{"name":"Obsoleta renombrada","next_billing_date":"2026-11-26"}` con el pago del periodo `2026-11-26` ya registrado y la renovación esperada `2026-12-26`. Regresión: `tests/e2e/testing-audit-integrity.spec.ts` › «QA-001…» (falla). Nota: en la primera ejecución completa de la suite la prueba pasó por un defecto de la propia prueba (leía la BD antes de que terminase el guardado); se corrigió esperando a que el diálogo se cierre o muestre un error.
- **Pasos**: 1) Suscripción mensual activa con una renovación pendiente. 2) Abrir «Editar» y dejar el diálogo abierto. 3) En otra pestaña, registrar el pago de esa renovación. 4) En el diálogo, cambiar el nombre y «Guardar cambios».
- **Esperado**: la edición se rechaza como obsoleta (mensaje claro, datos refrescados) o se guarda sin tocar la renovación; nunca vuelve a un periodo ya pagado.
- **Obtenido**: se guarda y `next_billing_date` vuelve al periodo abonado.
- **Corrección requerida**: control de concurrencia optimista en `updateSubscription` (p. ej. enviar la `next_billing_date` —o el `updated_at`— que vio el formulario y filtrar el `update` por ese valor, devolviendo un conflicto con `reason` que refresque la vista si no coincide) y, como mínimo, no escribir `next_billing_date` si no la ha cambiado el usuario. Mantener la validación en el servidor; añadir prueba de integración del conflicto.

### QA-002 — Se puede fijar como próxima renovación un periodo ya abonado

- **Severidad**: MEDIUM (§3: caso límite mal gestionado que rompe RF-04.1 «un solo pago por renovación» y deja la suscripción sin poder registrar pagos).
- **Archivo**: `src/features/subscriptions/actions.ts:161-207` (`updateSubscription`) y `schemas.ts:182-200` (solo exige que la fecha sea posterior al inicio y del calendario).
- **Descripción**: el formulario de edición acepta cualquier fecha del calendario, también una renovación que ya tiene pago. La suscripción queda «Vencida» con una renovación que no se puede abonar (`period_already_paid`), y el dashboard la cuenta como vencida.
- **Evidencia**: `tests/e2e/testing-audit-integrity.spec.ts` › «QA-002…»: tras «Guardar cambios» el diálogo se cierra sin error (no aparece ningún `role="alert"`; timeout 10 s).
- **Pasos**: suscripción con un pago registrado → «Editar» → «Próxima renovación» = el periodo abonado → «Guardar cambios».
- **Esperado**: error en línea («esa renovación ya está pagada…») y la renovación pendiente intacta.
- **Obtenido**: se guarda.
- **Corrección requerida**: en `updateSubscription` (servidor), rechazar una `next_billing_date` igual o anterior al último `billing_period` abonado de la suscripción (o que tenga ya un pago), con mensaje en español asociado al campo. Mismo control al reactivar con fecha (`changeSubscriptionStatus`).

### QA-003 — Se puede mover la fecha de inicio después de pagos registrados

- **Severidad**: MEDIUM (§3: validación incompleta; deja el historial con pagos anteriores al inicio, contrario a RN-10 «fecha de pago entre el inicio de la suscripción y hoy»).
- **Archivo**: `src/features/subscriptions/actions.ts:161-207`.
- **Descripción**: al editar se puede poner una fecha de inicio posterior a pagos ya registrados (fecha de pago y renovación abonada). La BD no lo impide (la check D5 solo relaciona `start_date` con `next_billing_date`).
- **Evidencia**: `tests/e2e/testing-audit-integrity.spec.ts` › «QA-003…»: pago con fecha hoy − 35 días; inicio movido a hoy − 20 días; se guarda sin error.
- **Esperado**: error en línea y fecha de inicio sin cambios.
- **Obtenido**: se guarda.
- **Corrección requerida**: en el servidor, rechazar una fecha de inicio posterior a la primera fecha de pago o renovación abonada de la suscripción (mensaje en español en el campo); valorar también impedir cambiar la periodicidad de forma que los periodos abonados queden fuera del calendario.

### QA-004 — Faltan las cabeceras de seguridad HTTP

- **Severidad**: MEDIUM (§7 exige evaluarlas; «si faltan, son hallazgo»). Riesgo de *clickjacking* de `/login` y de las pantallas privadas, sin defensa en profundidad frente a XSS (la cookie de sesión no es `HttpOnly`) y fuga de `Referer` al abrir el «Sitio web» de una suscripción.
- **Archivo**: `next.config.ts:13-25` (sin `headers()`); `src/proxy.ts` solo añade `Cache-Control`.
- **Evidencia**: `curl -sI http://localhost:3201/login` (build de producción): sin `Content-Security-Policy`, `X-Frame-Options`/`frame-ancestors`, `X-Content-Type-Options`, `Referrer-Policy` ni `Permissions-Policy`. Regresión `tests/e2e/testing-audit-security-headers.spec.ts` (falla).
- **Esperado / obtenido**: cabeceras presentes en todas las rutas / ausentes.
- **Corrección requerida**: configuración de SECURITY_REVIEW §8 (en `next.config.ts` → `headers()` o en el proxy si se usa *nonce*), comprobando después la suite E2E y `npm run test:dev` completas (tema, hidratación, Recharts) y documentándolo en ARCHITECTURE.

### QA-005 — Cabecera `X-Powered-By: Next.js` expuesta

- **Severidad**: LOW. **Archivo**: `next.config.ts:13`. **Evidencia**: `curl -sI` (ver QA-004). **Esperado**: sin `X-Powered-By`. **Corrección**: `poweredByHeader: false`. Cubierto por la misma regresión.

### QA-006 — README desactualizado

- **Severidad**: LOW. **Archivo**: `README.md:5` («Estado: Etapa 7 — dashboard», cuando la etapa 8 está completada) y `:9` («Funcionalidades previstas», ya implementadas). **Corrección**: actualizar estado y redacción (sin cambiar el modelo de tres agentes).

### QA-007 — ARCHITECTURE desalineada con la implementación

- **Severidad**: LOW. **Archivo**: `docs/ARCHITECTURE.md:23` (dice que «al mostrar, avanza una fecha ya pasada (RN-05)»; desde la etapa 5 nunca se avanza, §11.4), `:67` (§2 no lista `src/lib/call-action.ts`, `focus-wrap.ts`, `supabase/fetch-all.ts` ni `supabase/cookie-options.ts`), `:209` («RF-04: se registran y se eliminan»; D18 lo sustituyó) y `:432` (la lista de módulos con umbral de cobertura no incluye pagos, `feedback.ts`, `call-action.ts` ni `fetch-all.ts`, que sí están en `vitest.config.mts`). **Corrección**: alinear el texto con la implementación.

### QA-008 — TESTING_GUIDELINES: comprobaciones de la etapa 9 incompletas

- **Severidad**: LOW. **Archivo**: `docs/TESTING_GUIDELINES.md:40` (fila de la etapa 9: solo `npm audit` y búsqueda de secretos en «Otras»; faltan `npx supabase db reset`, `npm run test:db`, `npm run test:dev`, `db lint`, tipos al día, `npm audit --omit=dev`, Gitleaks y Lighthouse, que los requisitos de la etapa exigen como Quality Gates). Además, `tests/visual/capture.mts:59` usa `waitForTimeout(1500)` (no es una suite, pero contradice «Nunca `waitForTimeout`»). **Corrección**: actualizar la fila (lo mantiene Testing, con indicación del Orchestrator) y sustituir la espera por una condición.

### QA-009 — Incoherencias menores en la documentación multiagente

- **Severidad**: LOW. **Archivo**: `docs/AGENT_WORKFLOW.md:106` (§4 «Registro»: «`merge --no-ff` en `develop`», mientras `CLAUDE.md` y §2 exigen PR con merge commit) y `:56` (regla 4: la lista de rutas permitidas a Testing no prevé las ampliaciones decididas por el Orchestrator, como los documentos de auditoría de esta etapa; `CLAUDE.md` tampoco). **Corrección**: alinear con `CLAUDE.md` y prever la ampliación explícita por brief.

### QA-010 — Umbral de cobertura global, no por módulo

- **Severidad**: LOW. **Archivo**: `vitest.config.mts:55` (`thresholds: { lines: 90 }` se aplica al total de los archivos incluidos). RNF-05 y TESTING_GUIDELINES §2 lo formulan por módulo; hoy todos están al 100 % de líneas, pero un módulo podría bajar del 90 % sin que falle. **Corrección**: `thresholds` por patrón (`"src/lib/domain/**": { lines: 90 }`, …) o `perFile: true`.

### QA-011 — Acciones de GitHub fijadas por etiqueta, no por SHA

- **Severidad**: LOW (endurecimiento de la cadena de suministro). **Archivo**: `.github/workflows/ci.yml:25-26` y siguientes (`actions/checkout@v7`, `actions/setup-node@v7`, `actions/upload-artifact@v7`). Los permisos ya son mínimos (`contents: read`). **Corrección**: fijar por SHA con comentario de versión (o documentar la decisión de no hacerlo).

### QA-012 — Compatibilidad de navegadores (RNF-10) sin verificar fuera de Chromium

- **Severidad**: LOW. **Archivo**: `playwright.config.ts` (solo el proyecto `chromium`). RNF-10 exige las últimas versiones de Chrome, Firefox, Safari y Edge; no hay evidencia para Firefox ni WebKit. **Corrección**: un proyecto de *smoke* en `firefox` y `webkit` (p. ej. login, dashboard y registro de pago) o documentar la limitación.

### QA-013 — Tiempo de bloqueo alto en `/dashboard` y LCP lento en `/payments` (Lighthouse móvil)

- **Severidad**: MEDIUM (§3: «rendimiento»). No incumple el texto literal de RNF-04 (renderizado en servidor y sin N+1 se cumplen); el Orchestrator decide si se corrige o queda DEFERRED con justificación.
- **Módulo**: dashboard e historial de pagos. **Archivos**: `src/features/dashboard/components/` (Recharts y componentes cliente que se hidratan al cargar) y `src/app/(app)/payments/page.tsx` (contenido dentro de `<Suspense>`).
- **Evidencia**: Lighthouse 13.7.0, perfil móvil simulado, 2 ejecuciones por pantalla (§5.16): `/dashboard` TBT 1.040 y 920 ms (≤ 200 ms «bueno», > 600 ms «malo»), con 2,0–2,1 s de *scripting* en el fragmento de React DOM durante la hidratación y 135 KiB de JS sin usar; `/payments` LCP 3,9 y 4,0 s (≤ 2,5 s «bueno»). `/login` y `/subscriptions`: 92–93.
- **Pasos**: `npm run build`; `NODE_ENV=test npx next start -p 3301`; cuenta con datos; `npx lighthouse http://localhost:3301/dashboard --extra-headers=<cookie de sesión>`.
- **Esperado**: TBT ≤ 600 ms y LCP ≤ 2,5 s en el perfil móvil de laboratorio. **Obtenido**: los valores anteriores.
- **Corrección requerida**: medir antes de cambiar; p. ej. cargar los gráficos con `next/dynamic` tras el primer pintado y reducir el JS cliente del dashboard; en `/payments`, identificar el elemento LCP y adelantar su renderizado. Repetir Lighthouse con la misma configuración y documentarlo; si no se corrige, justificar el DEFERRED.

### QA-014 — La CSP de producción registra una violación `script-src eval` en todas las pantallas (iteración 2)

- **Severidad**: MEDIUM (§3: «seguridad / configuración»; criterio explícito de la verificación de QA-004: «sin errores ni violaciones de CSP en consola en ninguna pantalla, en producción y en dev»). Severidad de las directrices de pruebas: `mayor` (criterio de la corrección incumplido).
- **Módulo**: seguridad / configuración. **Archivos**: `src/lib/security-headers.ts` (CSP sin `'unsafe-eval'` en producción, correcto) frente a Zod 4.6.7 en el chunk cliente compartido (`.next/static/chunks/<hash>.js`, columna ~4.761): al cargar, Zod comprueba si puede compilar validadores con `try { Function(""); return true } catch { return false }` (`allowsEval`). La excepción se captura (no rompe nada funcional: Zod usa su modo sin JIT), pero el navegador **sí** registra la violación de CSP.
- **Evidencia**: (1) E2E `tests/e2e/testing-iter2-edit-and-csp.spec.ts` «ninguna pantalla pública ni privada viola la CSP…»: 11 eventos `securitypolicyviolation` `script-src eval`, uno por carga de página, en `/login`, `/register`, `/forgot-password`, `/dashboard`, `/subscriptions`, `/payments`, `/categories` y el detalle; `sourceFile` = el mismo chunk de `/_next/static/chunks/`, `disposition=enforce`. Falla en la suite completa y en las 2 ejecuciones de estabilidad. (2) Lighthouse 13.7.0 de `/login` (build de producción, `next start` en el puerto 3301): **Buenas prácticas 96** (iteración 1: 100), auditoría `inspector-issues` con una incidencia «Content security policy». (3) `test:dev` no lo detecta porque `next dev` permite `'unsafe-eval'`, y las pruebas existentes no lo veían porque Playwright no emite como `console` los mensajes de CSP del navegador (son entradas de *Log*, no de la API `console`): por eso la afirmación de `ARCHITECTURE.md` §14.1 («la suite E2E completa y `npm run test:dev` sin errores de consola por CSP») y la de `DESIGN_SYSTEM.md` §10.1 («buenas prácticas sin cambios (Testing: 100)», sin medir esa categoría) no se sostienen.
- **Pasos**: `npm run build`; `NODE_ENV=test npx next start -p 3301`; abrir `http://localhost:3301/login` en Chrome con DevTools → consola: «Refused to evaluate a string as JavaScript because 'unsafe-eval' is not an allowed source…»; o `E2E_BASE_URL=http://localhost:3201 npx playwright test tests/e2e/testing-iter2-edit-and-csp.spec.ts -g "viola la CSP"`.
- **Esperado**: ninguna violación de CSP en ninguna pantalla del build de producción. **Obtenido**: una por página.
- **Corrección requerida** (sin relajar la CSP: **no** añadir `'unsafe-eval'`): desactivar la detección de JIT de Zod en el cliente, p. ej. `z.config({ jitless: true })` (opción disponible en Zod 4.6.7, `zod/v4/core` `GlobalConfig.jitless`) en un módulo que se evalúe antes que cualquier esquema en el navegador (o en el módulo compartido de esquemas), y comprobar con el E2E anterior y Lighthouse (buenas prácticas 100). Corregir también las afirmaciones de `ARCHITECTURE.md` §14.1 y `DESIGN_SYSTEM.md` §10.1.

## 4. Comprobaciones ejecutadas en la iteración 1 (resultado real)

Todas en la rama `feature/09-quality-security-audit`, sobre el árbol de `develop` (`2a18313`) más las pruebas y documentos de esta auditoría.

| # | Comando | Código | Resultado real |
|---|---|---|---|
| 1 | Verificaciones Git (`git branch --show-current`, `git status`, `git log develop..HEAD`, `git rev-parse main`, `git diff develop main --stat`, `git ls-files \| grep .env`) | — | `feature/09-quality-security-audit`; solo `docs/DEVELOPMENT_LOG.md` y `docs/ROADMAP.md` modificados (Orchestrator); sin commits propios; `main` = `04cda6f` (el diff `develop`/`main` son las etapas 1–8 aún no integradas en `main`, esperado); solo `.env.example` y `.env.test.example` |
| 2 | `npm ci` | 0 | 638 paquetes en 3 min, «found 0 vulnerabilities»; aviso *deprecated* de `eslint@9.39.5` |
| 3 | `npm run lint` | 0 | Sin errores (también tras añadir las pruebas de auditoría) |
| 4 | `npm run typecheck` | 0 | Sin errores |
| 5 | `npm run format:check` | 0 | «All matched files use Prettier code style!» |
| 6 | `npm run test` | 0 | 54 archivos / 1559 pruebas; tras la auditoría, 55 / 1570 |
| 7 | `npm run test:coverage` | 0 | Statements 99,77 %, branches 97,52 %, functions 100 %, lines 100 % (umbral 90 % de líneas) |
| 8 | `npx supabase db reset` | 0 | 6 migraciones y seed desde cero |
| 9 | `npx supabase db lint --schema public --fail-on warning` | 0 | «No schema errors found» |
| 10 | `npm run test:db` | 0 | 3 archivos, 111 pruebas, «Result: PASS» |
| 11 | `npm run test:integration` ×4 | 0 ×4 | 1.ª: 17 archivos / 364 pruebas; 2.ª a 4.ª (con la suite nueva): 18 / 367; limpieza de cuentas al inicio y al final |
| 12 | Tipos: `supabase gen types typescript --local --schema public` en `%TEMP%`, Prettier con la configuración del repo y `diff --strip-trailing-cr` con `src/types/database.ts` | 0 | Sin diferencias (el archivo del repositorio no se tocó) |
| 13 | `npm run build` | 0 | Build de producción en 27 s |
| 14 | `E2E_BASE_URL=http://localhost:3201 npm run test:e2e` | 1 | 176 pruebas: 174 OK, 2 fallos = regresiones QA-002 y QA-003 (esperados). QA-001 pasó por un defecto de la propia prueba, corregido después. La spec de cabeceras se creó durante esta ejecución y no entró en ella |
| 15 | `npm run test:dev` | 1 → 0 | 1.ª ejecución **invalidada**: corrió a la vez que una ejecución de depuración de Testing cuyo `next build` borró `.next/dev-check` («The directory … was deleted»). Repetida en solitario: **9/9 OK** |
| 16 | Estabilidad E2E (§17) ×2: `payments`, `testing-payments`, `dashboard`, `testing-dashboard`, escenarios §15, integridad y cabeceras | 1 ×2 | Ambas: 52 pruebas, 47 OK y los mismos 5 fallos esperados (QA-001, QA-002, QA-003 y las 2 de cabeceras); ningún *flaky* |
| 17 | `npm audit` / `npm audit --omit=dev` | 0 / 0 | 0 vulnerabilidades |
| 18 | `npm outdated` | 1 | Hay versiones nuevas (SECURITY_REVIEW §7); el código 1 solo indica que existen |
| 19 | Gitleaks `ghcr.io/gitleaks/gitleaks:latest` (Docker), modos `git` y `dir`, `--redact` | 1 / 1 | `git`: 1 falso positivo (contraseña ficticia de test). `dir`: 56, todos en archivos no versionados salvo el mismo falso positivo. El primer intento falló por la conversión de rutas de Git Bash (resuelto con `MSYS_NO_PATHCONV=1`) |
| 20 | Búsqueda manual en `git log -p --all` (53 commits) | — | Sin secretos reales (solo valores `…_fict…` y un ejemplo documental) |
| 21 | `gh run list` / `gh run view 47382426113 [--log]` | — | Último push a `develop` (PR #30): 3 jobs en verde; log sin secretos |
| 22 | Lighthouse 13.7.0 (`npx`), 4 pantallas | 0 | §5.16. Con el Chromium de Playwright el arranque falló (`spawn UNKNOWN`); se usó el Chrome del sistema (157) |
| 23 | Búsqueda de `skip`/`only`/`fixme`/`retries`/`waitForTimeout` | — | Sin `skip`/`only`/`fixme`; `retries: 2` solo en CI con `failOnFlakyTests`; `waitForTimeout` solo en `tests/visual/capture.mts` (QA-008); esperas cortas solo en bucles de sondeo con condición |

## 5. Resultados por área (iteración 1)

### 5.1 Arquitectura (§4)
Se respeta ARCHITECTURE: `app → features → lib`, dominio puro en `src/lib/domain` (sin React, Next ni Supabase), Server Components para lecturas, Server Actions con Zod, `getUser()` y `{ ok, … }`, una RPC para la única escritura transaccional, importaciones entre features limitadas a las excepciones documentadas, TS estricto sin `any`. Lecturas en paralelo (`Promise.all`), sin N+1. Sin código muerto relevante ni dependencias innecesarias (`cn` es la utilidad de shadcn). Defectos: documentación desalineada (QA-006, QA-007).

### 5.2 Autenticación (§5)
Sin defectos. E2E `auth-*` (login, registro con Mailpit, recuperación, sesión, protección, `next` maliciosos, cookies manipuladas, «atrás» tras logout) en verde; I `auth.test.ts`; revisión del proxy, `requireUser`, `/auth/confirm` y `/auth/signout` (SECURITY_REVIEW §2). Escenarios 1 y 5: registro, logout, login y persistencia.

### 5.3 RLS y permisos (§6)
Sin defectos. pgTAP 111/111; integración con A, B y anónimo releyendo el estado (364–367 pruebas, 4 ejecuciones); nuevas pruebas de GraphQL y recuentos; Escenario 4 E2E. Dos funciones `SECURITY DEFINER` con `search_path` vacío, propietario `postgres` y `EXECUTE` mínimo (SECURITY_REVIEW §4).

### 5.4 Seguridad de la aplicación (§7)
Sin IDOR, SQLi (solo PostgREST/RPC parametrizados), XSS (React escapa; sin `dangerouslySetInnerHTML`; `website_url` limitado a `http(s)` en Zod y en la BD), CSRF (comprobación de origen de las Server Actions de Next, `Origin` en el logout, `SameSite=Lax`) ni open redirect. Errores traducidos a mensajes fijos. Defectos: cabeceras ausentes (QA-004, QA-005).

### 5.5 Secretos (§8)
Sin secretos privados en el árbol, el historial ni los logs de CI (SECURITY_REVIEW §6). Nada que rotar.

### 5.6 Dependencias (§9)
0 vulnerabilidades (todas y solo producción). Desactualizaciones sin impacto de seguridad; no se recomienda actualizar en esta etapa.

### 5.7 Base de datos (§10)
Migraciones aplicables desde cero, `db lint` limpio, PK, FK compuestas, CHECK, UNIQUE, NOT NULL e índices verificados en pgTAP, `numeric(10,2)`, `updated_at` por trigger, historial inmutable (D18), tipos generados iguales al esquema. Defecto de integridad entre tablas al editar (QA-002, QA-003: nada relaciona `start_date`/`next_billing_date` con los pagos existentes).

### 5.8 Cálculos financieros (§11)
Sin defectos: céntimos enteros, una sola división half-up sobre el total, estimado solo de activas, histórico con el importe de `payments` (también de canceladas), cambiar el precio no altera pagos anteriores (Escenario 3: 10,00 € y 12,50 €), redondeo por categoría según RN-03. U `testing-audit-finance-dates` 11/11 y `domain-*`; los indicadores del listado y del dashboard coinciden (Escenarios 1–2: 20,00 €/240,00 € y 25,00 €/300,00 €).

### 5.9 Fechas y renovaciones (§12)
Sin defectos de cálculo: 31 ene → 28/29 feb → 31 mar, anual desde 29 feb, diciembre → enero, límites 0/30/31 y 7 días, medianoche y cambio de hora en Madrid con 3 TZ de proceso, paridad TS/SQL (`payments-renewal-parity`). Convención: «hoy» = Europe/Madrid en TS (`todayInMadrid`), en la RPC (`timezone('Europe/Madrid', now())`) y en los helpers de E2E; los tests deterministas reciben `today`. Defectos al **editar**: QA-001 a QA-003.

### 5.10 Pagos, atomicidad y concurrencia (§13)
RPC atómica y serializada: pgTAP (rollback provocado), concurrencia en integración (mismo periodo con N sesiones, peticiones obsoletas, pago frente a pausa y, nueva, varias suscripciones y dos usuarios con intentos cruzados), 4 ejecuciones sin fallos; escritura directa en `payments` → `42501`. Defecto: QA-001 (fuera de la RPC, una edición obsoleta deshace el avance de la renovación).

### 5.11 Regresión funcional (§14)
Las 168 pruebas E2E previas (autenticación, categorías, suscripciones, pagos, dashboard y UX: temas, móvil de 320 a 1920 px, diálogos, notificaciones, estados vacío/carga/error y axe) en verde; `test:dev` 9/9.

### 5.12 Escenarios E2E completos (§15)
Los 5 implementados en `tests/e2e/testing-audit-scenarios.spec.ts`; pasan en las 3 ejecuciones (suite completa y 2 de estabilidad). Ejecutables por separado con `-g "Escenario N"`.

### 5.13 Cobertura (§16)
99,77 % statements, 97,52 % branches, 100 % functions y 100 % lines sobre el dominio y los módulos puros (31 archivos). Ramas por debajo del 100 %: `lib/domain/dashboard.ts` 86,79 % (líneas 223-230 y 275), `features/subscriptions/labels.ts` 75 % (línea 55), `features/dashboard/model.ts` 91,66 % y `lib/supabase/fetch-all.ts` 90,47 %. Sin exclusiones artificiales. Server Actions y consultas sin cobertura unitaria (cubiertas por integración y E2E). QA-010.

### 5.14 Estabilidad (§17)
Sin intermitencias: integración ×4 y E2E críticas ×2 con resultados idénticos, sin *flaky*. Cuenta propia por test, limpieza de cuentas al inicio y al final, fechas relativas al hoy de Madrid. Única incidencia, provocada por Testing: dos ejecuciones simultáneas que compartían `.next` (recomendación: no ejecutar `test:e2e` y `test:dev` a la vez en la misma copia).

### 5.15 Visual y accesibilidad (§18)
axe (`wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa`) en claro y oscuro (`ux.spec.ts`, `testing-ux.spec.ts`): 0 infracciones; Lighthouse accesibilidad 100 en las 4 pantallas; 320–1920 px sin desbordamiento; Escenario 5 a 375 px en tema oscuro. Capturas representativas: `docs/screenshots/after/` (etapa 8; sin cambios visuales desde entonces). No se declara conformidad WCAG completa.

### 5.16 Rendimiento (§19)
Lighthouse 13.7.0 contra el build de producción local (`next start`, puerto 3301, `NODE_ENV=test`, Supabase local), Chrome 157 *headless*, perfil por defecto (móvil, *throttling* simulado), cuenta con 4 suscripciones y 4 pagos; las pantallas privadas con la cookie de sesión. Laboratorio en una máquina de desarrollo con Docker en marcha: no representa a usuarios reales.

| Pantalla | Rendimiento | Accesibilidad | Buenas prácticas | FCP | LCP | TBT | CLS | JS transferido |
|---|---|---|---|---|---|---|---|---|
| `/login` | 92 | 100 | 100 | 0,8 s | 0,8 s | 360 ms | 0 | 278 KiB |
| `/dashboard` (2 ejecuciones) | 77 / 79 | 100 | 100 | 1,1 s | 1,1 / 0,9 s | **1.040 / 920 ms** | 0 | 416 KiB |
| `/subscriptions` | 93 | 100 | 100 | 1,1 s | 1,1 s | 320 ms | 0 | 307 KiB |
| `/payments` (2 ejecuciones) | 78 / 74 | 100 | 100 | 0,9 s | **3,9 / 4,0 s** | 390 / 550 ms | 0 | 283 KiB |

Hallazgo QA-013.

### 5.17 Entornos (§20)
Separación correcta: `.env.local` (desarrollo) frente a `.env.test.local` (pruebas, con la guardia `resolveSupabaseTestEnv`: `SUPABASE_ENV=test` y Supabase local o una ref de pruebas declarada); `NODE_ENV=test` en los servidores de prueba (no cargan `.env.local`); seed solo local; limpieza solo en el stack local de la CLI y con el patrón exacto de la suite; CI con Supabase efímero. Sin defectos.

### 5.18 GitHub Actions (§21)
`push` a `develop`/`main` y PR; `npm ci`, Node 24, lint, typecheck, formato, unitarios, cobertura, build, integración obligatoria (migraciones, `db lint`, pgTAP, tipos, integración) y E2E + `test:dev`; sin `continue-on-error` ni `|| true`; claves enmascaradas; artefactos de Playwright con contraseñas ocultas. Ejecución real verde en `develop` (run 47382426113). QA-011.

### 5.19 Multiagente (§22)
`CLAUDE.md`, `develop.md`, `testing.md` (frontmatter válido), `AGENT_WORKFLOW.md`, `TESTING_GUIDELINES.md` y `DEVELOPMENT_LOG.md` existen y son coherentes con el modelo de tres agentes: Orchestrator sin implementar, Develop obligado a cumplir las directrices de Testing, Testing sin modificar código, ciclo FAIL → Develop → Testing con máximo 5 iteraciones, aprobación solo con PASS e informes reales en `docs/test-reports/`. Incoherencias menores: QA-008 y QA-009.

## 6. Pruebas añadidas por Testing en la iteración 1

| Archivo | Cubre | Resultado |
|---|---|---|
| `tests/e2e/testing-audit-scenarios.spec.ts` | §15: los 5 escenarios completos (usuario nuevo, gestión, historial, aislamiento A/B, móvil con tema oscuro) | 5/5 OK en las 3 ejecuciones |
| `tests/e2e/testing-audit-integrity.spec.ts` | QA-001 (edición obsoleta), QA-002 (periodo abonado), QA-003 (inicio tras pagos) | Fallan (evidencia de los hallazgos) |
| `tests/e2e/testing-audit-security-headers.spec.ts` | QA-004, QA-005 (cabeceras en rutas públicas y privadas) | Fallan (evidencia de los hallazgos) |
| `tests/integration/testing-audit-concurrency-and-api.test.ts` | §13 concurrencia con varias suscripciones y dos usuarios (intentos cruzados); §6 GraphQL y recuentos con sesión ajena y anónima | 3/3 OK |
| `tests/unit/testing-audit-finance-dates.test.ts` | §11–§12 consolidados: 4 periodicidades, decimales periódicos, importes mínimos/máximos y 1000 suscripciones, gasto real con canceladas, redondeo por categoría, 31 ene → 28/29 feb → 31 mar, anual desde 29 feb, diciembre → enero, límites 0/30/31, medianoche y cambio de hora con 3 TZ de proceso | 11/11 OK |

## 7. Veredicto final de Testing

**PASS** (iteración 3, 2026-12-05), rama `feature/09-quality-security-audit`, HEAD `2a18313` más las correcciones sin commit de Develop.

| Hallazgo | Severidad | Estado final |
|---|---|---|
| QA-001 | HIGH | VERIFIED |
| QA-002, QA-003 | MEDIUM | VERIFIED |
| QA-004 | MEDIUM | VERIFIED (iteración 3, tras QA-014) |
| QA-005 a QA-010 | LOW | VERIFIED |
| QA-011 | LOW | DEFERRED: decisión del Orchestrator; riesgo residual en SECURITY_REVIEW §10 |
| QA-012 | LOW | VERIFIED (limitación documentada: Firefox y Safari a mano en la etapa 10) |
| QA-013 | MEDIUM | DEFERRED: decisión del Orchestrator con mediciones (DESIGN_SYSTEM §10.1); repetir en Vercel en la etapa 10 |
| QA-014 | MEDIUM | VERIFIED (iteración 3) |

- No queda ningún hallazgo CRITICAL, HIGH ni MEDIUM abierto. Los dos DEFERRED están justificados y aceptados por Testing.
- Todos los Quality Gates de §25 se ejecutaron sobre el código final con resultado real en verde (§9.2).
- La única incidencia fue una ejecución E2E interrumpida por una suspensión del equipo (dos pruebas con 45 min de duración real y *timeout* de 30 s). Se repitió en solitario: 186/186. Las mismas specs, en 2 ejecuciones de estabilidad: 25/25 en ambas.
- Condiciones para la etapa 10: las comprobaciones de producción de SECURITY_REVIEW §11 (cabeceras y `connect-src` con la URL de producción, consola sin violaciones de CSP, configuración de Supabase, migraciones sin seed, smoke E2E, Firefox/Safari) y la nueva medición de Lighthouse (QA-013).

## 8. Iteración 2: verificación de las correcciones de Develop (tarea 9.1)

Rama `feature/09-quality-security-audit`, HEAD `2a18313` (sin commits nuevos; las correcciones están sin commit en el árbol), `main` = `04cda6f`. Testing revisó el diff completo de Develop y ejecutó la batería completa en serie (`test:e2e` y `test:dev` nunca a la vez).

### 8.1 Verificación por hallazgo

| ID | Estado | Evidencia |
|---|---|---|
| QA-001 | VERIFIED | La regresión QA-001 de `testing-audit-integrity.spec.ts`, sin modificar, pasa (suite completa y 2 ejecuciones de estabilidad). `updateSubscription` exige `expectedUpdatedAt` (comprobación previa + `UPDATE … .eq("updated_at", …)`, `reason: "conflict"`, `router.refresh()`) y solo escribe `next_billing_date` si cambia. Pruebas nuevas de Testing: carrera pago/edición con **dos sesiones independientes** de la misma cuenta, 10 rondas con edición optimista y 10 con un `UPDATE` directo sin versión; en todas, 1 pago y la renovación avanzada. E2E sin falsos conflictos (editar → reabrir → editar; pagar desde la UI → editar; pausar → editar; en el listado y en el detalle) y conflicto real con dos pestañas |
| QA-002 | VERIFIED | La regresión QA-002, sin modificar, pasa. Server Action (`isNextBillingAlreadyPaid`, error en el campo) y trigger `subscriptions_guard_paid_periods` (`P0001 next_billing_already_paid`). Intentos de Testing para saltárselo: `UPDATE` masivo con `in(id)` (falla la sentencia entera y no cambia nada), *upsert* `ON CONFLICT DO UPDATE` (rechazado), cambio simultáneo de fechas, llamada a la función por la API (`private` y `public`: no invocable), anónimo y Bruno (sin efecto). La reactivación con una renovación pagada se rechaza |
| QA-003 | VERIFIED | La regresión QA-003, sin modificar, pasa. `isStartAfterPayments` + trigger (`start_date_after_payments`); adelantar el inicio y retrasar la renovación a la vez sí se permite |
| QA-004 | FIXED, no verificado | VERIFIED |
| QA-005 | VERIFIED | Sin `X-Powered-By` (`curl -I` y E2E de cabeceras) |
| QA-006 | VERIFIED | README: estado etapa 9 / `1.0.0-rc.1`, funcionalidades actuales, rutas ya no «provisionales», enlaces a los informes |
| QA-007 | VERIFIED (con salvedad) | VERIFIED |
| QA-008 | VERIFIED | Fila de la etapa 9 de TESTING_GUIDELINES completa; `tests/visual/capture.mts` sin `waitForTimeout` (espera con condición) |
| QA-009 | VERIFIED | `AGENT_WORKFLOW.md`, regla 4 (ampliación de las rutas de Testing por brief) y §4 (PR ligado a issue, CI y merge commit), alineados con `CLAUDE.md` |
| QA-010 | VERIFIED | `vitest.config.mts`: umbral global y `"src/lib/domain/**": { lines: 90 }`. Comprobado que se aplica por separado: con una configuración temporal fuera del repositorio que sube el umbral del dominio al 99,99 %, `vitest run --coverage` sale con código 1 y «Coverage for statements (99.16%) does not meet "src/lib/domain/**" threshold» (global: 99,78 %) |
| QA-011 | DEFERRED | Decisión del Orchestrator: acciones oficiales de GitHub y de Supabase fijadas por etiqueta, repositorio personal, permisos `contents: read`. Riesgo residual bajo, documentado en SECURITY_REVIEW §10 |
| QA-012 | VERIFIED (limitación documentada) | TESTING_GUIDELINES §1: solo Chromium; Firefox y Safari se prueban a mano en la etapa 10 (con lista de flujos) |
| QA-013 | DEFERRED | Decisión del Orchestrator, con mediciones de Develop (DESIGN_SYSTEM §10.1): diferir Recharts no bajó el TBT y subió el JS (de 424 a 495 KiB); el TBT viene de hidratar el árbol cliente `DashboardView`, y corregirlo exige refactorizarlo en islas. Testing no se opone: las mediciones son coherentes con las de la iteración 1 (TBT del dashboard 920–1.040 ms), y que el LCP de `/payments` sea bimodal con el mismo build apunta a la simulación de Lighthouse. Hay que repetir la medición en Vercel (etapa 10) |
| QA-014 | OPEN (nuevo) | VERIFIED |

### 8.2 Comprobaciones ejecutadas (resultado real)

| # | Comando | Código | Resultado real |
|---|---|---|---|
| 1 | Verificaciones Git | — | Rama `feature/09-quality-security-audit`; HEAD `2a18313`; sin commits sobre `develop`; `main` = `04cda6f`; solo `.env.example` y `.env.test.example` versionados; archivos de Testing de la iteración 1 intactos |
| 2 | `npm ci` | 0 | «found 0 vulnerabilities» |
| 3 | `npm run lint` | 0 | Sin errores |
| 4 | `npm run typecheck` | 2 → 0 | 1.ª ejecución **invalidada**: había en el árbol un archivo temporal de Testing (`tests/zz-coverage-threshold-check.config.mts`, para comprobar QA-010) que provocó TS5097. Borrado y repetido: 0 |
| 5 | `npm run format:check` | 1 → 0 | El mismo archivo temporal; repetido sin él: «All matched files use Prettier code style!» |
| 6 | `npm run test` | 0 | 57 archivos / 1610 pruebas |
| 7 | `npm run test:coverage` | 0 | Statements 99,78 %, branches 97,61 %, functions 100 %, lines 100 %; umbral global y umbral del dominio cumplidos |
| 8 | Umbral por módulo (configuración temporal en `%TEMP%`, dominio al 99,99 %) | 1 (esperado) | Falla por `src/lib/domain/**` (statements 99,16 %): el umbral por patrón se aplica |
| 9 | `npx supabase db reset` | 0 | **7 migraciones** (incluida `20261206120000_subscriptions_paid_periods_guard.sql`) y seed |
| 10 | `npx supabase db lint --schema public --fail-on warning` | 0 | «No schema errors found» |
| 11 | `npm run test:db` | 0 | 4 archivos, 133 pruebas, «Result: PASS» |
| 12 | `npm run test:integration` ×3 | 0 ×3 | 20 archivos / 388 pruebas en las tres (incluida `testing-paid-periods-guard.test.ts`, 11/11) |
| 13 | Tipos: `supabase gen types typescript --local --schema public` en `%TEMP%` + Prettier + `diff --strip-trailing-cr` | 0 | Sin diferencias con `src/types/database.ts` (que no se tocó) |
| 14 | `npm run build` | 1 → 0 | 1.ª ejecución invalidada por el mismo archivo temporal; repetida: 0 |
| 15 | `E2E_BASE_URL=http://localhost:3201 npm run test:e2e` | **1** | 186 pruebas: **185 OK, 1 fallo** = regresión QA-014 (`testing-iter2-edit-and-csp.spec.ts`, «viola la CSP»). Las regresiones QA-001 a QA-005 de la iteración 1 pasan sin modificarlas |
| 16 | `npm run test:dev` (en solitario) | 0 | 9/9 |
| 17 | Estabilidad ×2: `testing-iter2-edit-and-csp`, `testing-audit-integrity`, `subscriptions-integrity`, `testing-audit-security-headers`, `payments`, `testing-payments` | 1 ×2 | 33 pruebas: 32 OK y el mismo fallo (QA-014) en ambas; ningún *flaky* |
| 18 | `npm audit` / `npm audit --omit=dev` | 0 / 0 | 0 vulnerabilidades |
| 19 | Gitleaks `ghcr.io/gitleaks/gitleaks:latest`, modos `git` y `dir`, `--redact` | 1 / 1 | `git` (34 commits): 1 hallazgo, el falso positivo conocido de `tests/unit/secret-redaction.test.ts`. `dir`: entre los archivos no ignorados por Git, solo ese (el resto, en `.next/`, `.env.local` y `.env.test.local`, está ignorado; valores no mostrados) |
| 20 | `curl -I http://localhost:3301/login` (build de producción) | 0 | CSP, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy` y `Permissions-Policy`; sin `X-Powered-By` |
| 21 | Lighthouse 13.7.0 `/login`, categorías buenas prácticas y accesibilidad | 0 | Accesibilidad 100; **buenas prácticas 96** (`inspector-issues`: «Content security policy») → QA-014 |

### 8.3 Revisión de las pruebas ajustadas por Develop

- `tests/unit/dev-check.test.ts`: solo adapta las llamadas a `next.config.ts`, que ahora es una función de la fase; las aserciones son las mismas. Intención intacta.
- `supabase/tests/database/schema.test.sql`: añade `guard_subscription_paid_periods` a la lista cerrada de funciones de `private`; la comprobación de `search_path` vacío sigue cubriéndolas todas. Intención intacta.
- `tests/integration/payments-management.test.ts`: el caso «renovación editada hacia un periodo pagado → `period_already_paid`» ya no se puede reproducir, porque el trigger impide la situación de partida. Ahora comprueba el rechazo del trigger y que la RPC no abona otro periodo (`period_not_pending`). Cambio legítimo: la ruta de `period_already_paid` sigue cubierta por las pruebas de concurrencia (`payments-concurrency.test.ts`, `testing-payments-adversarial.test.ts`) y por `payment-errors.test.ts`.

### 8.4 CSP: `'unsafe-inline'` en `script-src`

Testing acepta la decisión. Argumentos comprobados en el build: el HTML de `/login` contiene 15 scripts en línea, entre ellos el de `next-themes` y los `self.__next_f.push(…)` con la carga RSC, cuyo contenido cambia según la petición y los datos, así que los *hashes* no son viables. `'strict-dynamic'` necesita un *nonce* o un *hash* para el script inicial, y un *nonce* por petición es incompatible con el *shell* estático prerenderizado de `cacheComponents`/PPR. Mitigaciones presentes: React escapa la salida; no hay `dangerouslySetInnerHTML`, `eval` ni `innerHTML` en `src/`; `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`, `frame-ancestors 'none'`, y `connect-src` limitado a `'self'` y Supabase.

### 8.5 Pruebas añadidas por Testing en la iteración 2

| Archivo | Cubre | Resultado |
|---|---|---|
| `tests/integration/testing-paid-periods-guard.test.ts` | Carrera pago/edición con sesiones independientes (20 rondas); `UPDATE` masivo, *upsert*, fechas cambiadas a la vez, función del trigger por la API, anónimo y Bruno; operaciones legítimas con pagos (periodicidad + categoría, pausar/cancelar/reactivar con fecha válida, inicio anterior + renovación posterior, varios pagos seguidos por la RPC) | 11/11 OK (×3) |
| `tests/e2e/testing-iter2-edit-and-csp.spec.ts` | Sin falsos conflictos (listado y detalle, tras editar, pagar y pausar); conflicto real con dos pestañas; CSP sin violaciones en 8 pantallas; `connect-src` con Supabase y sin comodines ni `'unsafe-eval'`; anti-iframe con control positivo | 5/6 OK; falla «viola la CSP» (evidencia de QA-014) |

## 9. Iteración 3: verificación de QA-014 y regresión final

Cambios de Develop en esta iteración: `src/lib/zod.ts` (nuevo, `z.config({ jitless: true })` y reexporta `z`), los 4 `schemas.ts` importan de `@/lib/zod`, `tests/unit/zod-entry.test.ts` (nuevo) y correcciones en `ARCHITECTURE.md` §2/§14.1 y `DESIGN_SYSTEM.md` §10.1. En `src/` solo quedan dos importaciones de `zod` y son `import type` (no llegan al bundle).

### 9.1 QA-014: VERIFIED

| Comprobación | Resultado |
|---|---|
| Spec de Testing `testing-iter2-edit-and-csp.spec.ts` «ninguna pantalla … viola la CSP», **sin modificar** | Pasa en la suite completa y en 2 ejecuciones de estabilidad (0 violaciones, 0 errores de consola en 8 pantallas) |
| Bundle de producción | El único `Function("")` (la comprobación de Zod) va precedido de la salida anticipada por `jitless`, y `jitless:!0` está en el mismo chunk. Ningún `eval(` en `.next/static/chunks` |
| Lighthouse 13.7.0 (build de producción, `next start` en el puerto 3301, Chrome 157 *headless*), buenas prácticas / accesibilidad | `/login` 100/100 ×2; `/dashboard` (con sesión, URL final `/dashboard`) 100/100 ×2; `/subscriptions` 100/100; `/payments` 100/100. Sin auditorías fallidas |
| `jitless` no cambia la validación | Nueva unitaria `tests/unit/testing-zod-jitless-parity.test.ts`: carga dos copias de los 14 esquemas de objeto (la real, con `jitless`, y otra con `@/lib/zod` sustituido por Zod sin configurar). Comprueba que la segunda usa de verdad la ruta compilada (se llama a `Function`) y la primera no, y compara `safeParse` (éxito, datos e *issues*, o la excepción) en un corpus por esquema: válida, sin cada campo, cada campo con 21 valores problemáticos, claves extra, `__proto__` y objeto sin prototipo. 15/15 OK: resultados idénticos |
| Cabeceras (`curl -I /login`) | Las 5 cabeceras; sin `X-Powered-By` |

Observación sin hallazgo: `createSubscriptionSchema`/`updateSubscriptionSchema` lanzan `TypeError` si reciben `null` o un valor que no es un objeto (el `superRefine` se ejecuta porque el *issue* raíz no tiene ruta). No se puede alcanzar: `validateInput` (`src/lib/validation.ts`) siempre pasa un objeto con los campos elegidos. La comparación JIT/sin JIT da la misma excepción en ambos modos.

### 9.2 Quality Gates finales (§25), resultado real

| # | Comando | Código | Resultado real |
|---|---|---|---|
| 1 | Verificaciones Git | — | Rama `feature/09-quality-security-audit`; HEAD `2a18313`; 0 commits sobre `develop`; `main` = `04cda6f`; solo `.env.example` y `.env.test.example` versionados |
| 2 | `npm ci` | 0 | 0 vulnerabilidades |
| 3 | `npm run lint` | 0 | — |
| 4 | `npm run typecheck` | 0 | — |
| 5 | `npm run format:check` | 0 | — |
| 6 | `npm run test` | 0 | 59 archivos / 1628 pruebas (1613 + 15 de paridad de Testing) |
| 7 | `npm run test:coverage` | 0 | 99,78 / 97,75 / 100 / 100; umbral global y del dominio |
| 8 | `npx supabase db reset` | 0 | 7 migraciones + seed |
| 9 | `npx supabase db lint --schema public --fail-on warning` | 0 | Sin errores |
| 10 | `npm run test:db` | 0 | 4 archivos, 133 pruebas, PASS |
| 11 | `npm run test:integration` ×2 | 0 ×2 | 20 archivos / 388 pruebas en ambas |
| 12 | `npm run build` | 0 | — |
| 13 | `E2E_BASE_URL=http://localhost:3201 npm run test:e2e` | 1 → **0** | 1.ª ejecución: 184/186; las 2 de `testing-ux.spec.ts` con 44,9 y 45,4 **minutos** de duración real (el *timeout* es de 30 s): el equipo se suspendió durante la ejecución. Repetida en solitario: **186/186, código 0** |
| 14 | Estabilidad ×2: `testing-ux`, `testing-iter2-edit-and-csp`, `testing-audit-integrity`, `testing-audit-security-headers` | 0 ×2 | 25/25 en ambas |
| 15 | `npm run test:dev` (en solitario, sin E2E ni integración en paralelo) | 0 | 9/9 |
| 16 | `npm audit` / `npm audit --omit=dev` | 0 / 0 | 0 vulnerabilidades |
| 17 | Gitleaks (Docker, `--redact`), `git` / `dir` | 1 / 1 | `git` (34 commits): solo el falso positivo conocido `tests/unit/secret-redaction.test.ts`. `dir` (56): entre los archivos no ignorados por Git, solo ese; el resto, en `.next/`, `.env.local` y `.env.test.local`, ignorados (valores no mostrados) |
| 18 | Tipos (`supabase gen types` en `%TEMP%` + Prettier + `diff`) | 0 | Idénticos a `src/types/database.ts` |
| 19 | Lighthouse (buenas prácticas y accesibilidad) | 0 | 100/100 en las 4 pantallas (§9.1) |

### 9.3 Pruebas añadidas por Testing en la iteración 3

| Archivo | Cubre | Resultado |
|---|---|---|
| `tests/unit/testing-zod-jitless-parity.test.ts` | QA-014: `jitless` activo en la app, ruta JIT ejercitada en la copia de comparación y paridad de resultados en los 14 esquemas de objeto | 15/15 OK |
