# Matriz de trazabilidad de requisitos — SubscriptionHub

Documento de pruebas mantenido por el agente **Testing**.

- **§1–§3 (etapa 11: tarea 11.2, iteración 1, y revisión final, iteración 1, 07/12/2026)**: auditoría final independiente de los requisitos obligatorios de la prueba técnica de Speed Paradigm (R01–R17) y separación de las mejoras voluntarias. Rama `feature/11-final-delivery`, HEAD `14efcc4`, cuyo árbol es idéntico al de `main` = `origin/main` = tag `v1.0.0` = `12a8f43` (`git diff origin/main HEAD --stat` vacío). Informes: [test-reports/etapa-11-audit-iter-1.md](test-reports/etapa-11-audit-iter-1.md) y [test-reports/etapa-11-final-iter-1.md](test-reports/etapa-11-final-iter-1.md) (R15 y R-DOC pasan a PASS en la revisión final).
- **R13 y R14 (10/12/2026, rama `fix/github-repo-owner`, iteración 1)**: reverificados tras la transferencia del repositorio de `ncoluccio` a `nicolasmcoluccio`. Informe: [test-reports/fix-github-repo-owner-iter-1.md](test-reports/fix-github-repo-owner-iter-1.md).
- **§4–§6**: requisitos del producto (funcionales, reglas de negocio y no funcionales) auditados en la etapa 9 (rama `feature/09-quality-security-audit`, base `develop` = `2a18313`; informes [1](test-reports/etapa-09-audit-iter-1.md), [2](test-reports/etapa-09-audit-iter-2.md) y [3](test-reports/etapa-09-audit-iter-3.md)) y vigentes. La etapa 10 las mantuvo en verde (ver [QA_REPORT.md](QA_REPORT.md), resumen ejecutivo). Solo se actualiza RNF-07, que dependía de la etapa 10.

## 1. Requisitos de Speed Paradigm (obligatorios)

Estados: **PASS** (verificado en esta auditoría con evidencia ejecutada) · **FAIL** · **PENDING** (falta una acción o una verificación; se indica cuál) · **NOT_APPLICABLE** (con justificación). Cada PASS tiene al menos una comprobación ejecutada por Testing el 07/12/2026; la única evidencia que no ejecutó Testing es el login con la contraseña de la demo en producción (R15), ejecutado por el usuario y contrastado por Testing con una consulta de solo lectura. Las comprobaciones contra producción y servicios externos fueron **solo de lectura** (GET, `--read-only`).

| ID | Requisito | Estado | Evidencia real (comando → resultado) | Archivo / URL / commit | Observaciones | Acciones pendientes |
|---|---|---|---|---|---|---|
| R01 | Aplicación desarrollada en Next.js | PASS | `package.json` → `"next": "16.4.6"`; `curl` anónimo de `raw.githubusercontent.com/.../main/package.json` → 200. CI del push a `main` (run 47927900509, `12a8f43`) → paso «Build» `✓ Compiled successfully`. Producción sirve la app (`/login` 200, cabecera `Server: Vercel`, proyecto `framework: nextjs`) | `package.json`, `src/app/` (App Router), `main` = `12a8f43` | — | — |
| R02 | Uso de Claude Code o Codex | PASS | `CLAUDE.md` y `.claude/agents/*.md` versionados (`git ls-files`). `docs/DEVELOPMENT_LOG.md` registra invocaciones reales de subagentes nativos, incluido un error real de la herramienta (`Agent type 'testing' not found…`, etapa 0) que obligó a reiniciar la sesión en lugar de simular al agente | `CLAUDE.md`, `.claude/agents/`, `docs/DEVELOPMENT_LOG.md` | Se usó Claude Code (no Codex) | — |
| R03 | Tres agentes | PASS | `CLAUDE.md` (tabla «Agentes»: Orchestrator, Develop, Testing); `ls .claude/agents` → `develop.md`, `testing.md` | `CLAUDE.md`, `.claude/agents/develop.md`, `.claude/agents/testing.md` | El Orchestrator es el agente principal (no es un subagente), por eso hay dos archivos en `.claude/agents/` | — |
| R04 | Orchestrator principal con `CLAUDE.md`/`AGENTS.md` que distribuye el trabajo | PASS | `CLAUDE.md` define el rol, el ciclo obligatorio (planificar → criterios → rama → Develop → Testing → FAIL/PASS, máx. 5 iteraciones), la delegación con la herramienta `Agent` (`subagent_type: "develop"`/`"testing"`) y la prohibición de simular agentes. `DEVELOPMENT_LOG.md`: 35 entradas de Develop y 38 de Testing con su iteración (una de ellas, el intento NO EJECUTADO de la etapa 0), registradas por el Orchestrator | `CLAUDE.md`, `docs/AGENT_WORKFLOW.md` | — | — |
| R05 | Subagente Develop con su propio Markdown | PASS | `.claude/agents/develop.md` con *frontmatter* válido (`name: develop`, `description`, `tools`, `model`) | `.claude/agents/develop.md` | — | — |
| R06 | Subagente Testing con sus propias directrices Markdown | PASS | `.claude/agents/testing.md` (*frontmatter* `name: testing`) y `docs/TESTING_GUIDELINES.md` (directrices y Quality Gates por etapa) | `.claude/agents/testing.md`, `docs/TESTING_GUIDELINES.md` | — | — |
| R07 | Develop respeta las directrices de Testing | PASS | `develop.md` (`description` y líneas 17 y 50): `TESTING_GUIDELINES.md` es de cumplimiento obligatorio y forma parte de la definición de «terminado»; Develop debe ejecutar las comprobaciones antes de entregar. Los *handoffs* registrados en el log incluyen esos comandos y su resultado. Resultado observable: la CI de `main` en verde con las mismas comprobaciones | `.claude/agents/develop.md`, `docs/TESTING_GUIDELINES.md`, `docs/DEVELOPMENT_LOG.md` | Testing lo verifica de forma independiente en cada iteración (no se fía del *handoff*) | — |
| R08 | Testing revisa a Develop y devuelve errores hasta que todo pase | PASS | `docs/test-reports/`: 38 informes, 11 con `Veredicto: FAIL`; cada FAIL va seguido de un PASS en la misma tarea tras la corrección de Develop (etapas 0, 3, 4, 5, 6, 7, 8, 9 [FAIL→FAIL→PASS], 10.1 y 10.2). Ninguna tarea superó el máximo de 5 iteraciones | `docs/test-reports/*.md`, `docs/DEVELOPMENT_LOG.md` | Ejemplos: `etapa-09-audit-iter-1.md` (FAIL, QA-001 HIGH) → `iter-2` (FAIL, QA-014) → `iter-3` (PASS); `etapa-10-deployment-iter-1.md` (FAIL) → `iter-2` (PASS) | — |
| R09 | Base de datos gratuita (Firebase o Supabase) | PASS | `package.json` → `@supabase/supabase-js`, `@supabase/ssr`; `npx supabase projects list` → `subscriptionhub-production`, `eu-central-1`, `ACTIVE_HEALTHY`, vinculado. `npx supabase db query --remote --read-only` → BD operativa (RLS y datos de la demo) | Supabase, proyecto `<ref>` | **El plan no se puede leer con la CLI** (`projects list` y `orgs list` no devuelven el plan). Evidencia indirecta registrada en el log (etapa 10, fase B): la API de Supabase rechazó editar las plantillas de correo con `entitlement_required`, una restricción del plan Free. No he repetido esa prueba (sería una escritura) | Opcional: el usuario confirma en el panel (Organization → Billing) que el plan es **Free** |
| R10 | Publicación gratuita en Vercel o equivalente | PASS | `npx vercel api /v2/teams` (GET) → equipo `nico-coluccio`, `billing.plan: hobby`; `vercel api /v2/user` → `plan: hobby`. `vercel api /v9/projects/subscriptionhub-app` (GET) → `framework: nextjs`, `nodeVersion: 24.x`, región `fra1`, `productionBranch: main`, despliegue de producción `READY` con `githubCommitSha` = `12a8f43` | Vercel, proyecto `subscriptionhub-app` | Variables: solo las 3 `NEXT_PUBLIC_*`, `target: production` | — |
| R11 | URL pública de producción | PASS | `curl` → `/login` 200, `/register` 200, `/` y `/dashboard` 307 → `/login`, `/subscriptions` 307 → `/login?next=%2Fsubscriptions`, `/no-existe` 404; `http://` → 308 a `https://`. Smoke `SMOKE_BASE_URL=https://subscriptionhub-app.vercel.app npm run test:smoke` → **7 passed, 10 skipped** (los 10 omitidos son los recorridos con la cuenta demo), exit 0 | https://subscriptionhub-app.vercel.app (alias del despliegue de `12a8f43`) | — | — |
| R12 | Accesible sin login de Vercel | PASS | `curl` anónimo al dominio de producción → 200 sin redirección a `vercel.com/sso-api`. Smoke en contexto limpio de Playwright: «la URL pública es accesible sin Vercel Authentication» → OK (sin cookies `_vercel_sso`). Proyecto: `ssoProtection.deploymentType: all_except_custom_domains` | https://subscriptionhub-app.vercel.app | La URL de despliegue concreta (`subscriptionhub-opbbddcwi-….vercel.app`) responde 302 a `vercel.com/sso-api`: está protegida a propósito. **Hay que entregar el dominio de producción, no esa URL** | — |
| R13 | Acceso al repositorio de GitHub | PASS | **Actualizado el 10/12/2026 (rama `fix/github-repo-owner`)**: el repositorio se transfirió a la cuenta personal del autor. `gh repo view nicolasmcoluccio/SubscriptionHub --json visibility,owner,isPrivate` → `PUBLIC`, `isPrivate: false`, `owner.login: nicolasmcoluccio`; `curl` anónimo a https://github.com/nicolasmcoluccio/SubscriptionHub → 200. La URL antigua https://github.com/ncoluccio/SubscriptionHub → 301 a la nueva (la API también responde 301) | https://github.com/nicolasmcoluccio/SubscriptionHub | Rama por defecto `main` = `47078d0` (`gh api …/commits/main`); el tag `v1.0.0` sigue apuntando a `12a8f43`. Evidencia original (07/12/2026, propietario anterior): [test-reports/etapa-11-audit-iter-1.md](test-reports/etapa-11-audit-iter-1.md) | — |
| R14 | Archivos Markdown de los agentes incluidos | PASS | **Actualizado el 10/12/2026**: `curl` anónimo a `raw.githubusercontent.com/nicolasmcoluccio/SubscriptionHub/main/…` → 200 para `README.md`, `CLAUDE.md`, `.claude/agents/develop.md`, `.claude/agents/testing.md`, `docs/TESTING_GUIDELINES.md` y `docs/AGENT_WORKFLOW.md`; `blob/main/.claude/agents/testing.md` → 200. El contenido servido empieza por el *frontmatter* `name: testing` | `main` = `47078d0` | La carpeta `.claude/` empieza por punto: es visible en GitHub y el README la enlaza | Ver R-DOC |
| R15 | Usuario y contraseña de prueba (la app tiene autenticación) | PASS | **Login real con la cuenta demo en producción**: el usuario ejecutó en su terminal (07/12/2026, con `SMOKE_DEMO_EMAIL`/`SMOKE_DEMO_PASSWORD` solo en el entorno) `npm run test:smoke` → **17 passed (28,9 s)**, que incluye `tests/smoke/testing-demo-tour.spec.ts` (login, dashboard, suscripciones, categorías, pagos, modo oscuro, móvil, logout y rutas protegidas) y el recorrido de `production.spec.ts`; registrado por el Orchestrator en `DEVELOPMENT_LOG.md` (etapa 11). Testing no tiene la contraseña: verificación propia con `npx supabase db query --remote --read-only` tras esa ejecución → cuenta confirmada, datos sin cambios (1 usuario, 10 categorías, 9 suscripciones, 33 pagos) y 0 sesiones abiertas (el cierre de sesión funcionó). El mismo spec pasa también en local con la cuenta del *seed* (revisión final, ver informe). Credenciales fuera del repositorio (`git grep` del email de la demo → 0) | Cuenta `demo@subscriptionhub.test` en producción | El login con contraseña en producción lo verificó el usuario, no Testing (Testing no debe tener la contraseña). En producción el registro y la recuperación por correo no funcionan (sin SMTP propio, limitación documentada): la cuenta demo es la única forma de entrar | Entregar las credenciales en el formulario (forma parte de R17) |
| R16 | Sin claves privadas ni secretos en el repositorio | PASS | Gitleaks (`ghcr.io/gitleaks/gitleaks:latest`, `--redact`): `git --log-opts=--all` → 40 commits, 1 coincidencia: el falso positivo conocido `tests/unit/secret-redaction.test.ts:11` (contraseña ficticia de un test); `dir` → 56 coincidencias, todas en archivos ignorados por Git (`.env.local`, `.env.test.local`, `.next/`) salvo ese mismo falso positivo. `git ls-files` → solo `.env.example` y `.env.test.example`. `git grep service_role -- src` → solo comentarios y la comprobación que **rechaza** claves secretas. Smoke «ni el HTML ni el JavaScript servido contienen service_role ni otros secretos» → OK | todo el historial y el árbol de `HEAD` | El README contiene `ana@example.test` / `subscriptionhub-demo`: usuario ficticio del *seed* **local** (no existe en producción). No es un secreto | — |
| R17 | Responder 4 preguntas cortas en el formulario | PENDING | No depende del repositorio: no verificable por Testing | Formulario de Speed Paradigm | — | Acción del usuario |
| R-DOC | (Derivado de R11, R13–R15) El README definitivo enlaza la URL de producción, los agentes y explica cómo obtener las credenciales | PASS | Revisión final de la etapa 11 sobre el README reescrito por Develop: enlaza la URL de producción, `CLAUDE.md`, `.claude/agents/develop.md`, `.claude/agents/testing.md`, `AGENT_WORKFLOW`, `AGENT_EVIDENCE`, `DELIVERY` y `test-reports/`; indica que las credenciales se entregan en privado y no las contiene. Comprobador de enlaces de Testing sobre los 63 `.md` del repositorio (archivos y anclas al estilo GitHub) → 0 rotos; 4 diagramas Mermaid (README ×3, ARCHITECTURE ×1) analizados y renderizados con Mermaid 11.17.2 en Chromium → 0 errores | `README.md`, `docs/*.md` | Hallazgos menores de exactitud (iteración 1) corregidos en la iteración 2; y los de la iteración 2 (M4, M5) en la iteración 3: ver [test-reports/etapa-11-final-iter-3.md](test-reports/etapa-11-final-iter-3.md) | — |

No aplican (no son obligatorios según el enunciado): IA dentro de la aplicación y vídeo de demostración.

## 2. Resumen de estado

| Estado | Requisitos |
|---|---|
| PASS | R01–R16 (16) y R-DOC |
| PENDING | R17 (formulario de entrega: acción del usuario, no verificable en el repositorio) |
| FAIL | Ninguno |
| NOT_APPLICABLE | Ninguno (IA en la app y vídeo no forman parte de los obligatorios) |

## 3. Mejoras adicionales voluntarias

No las exige Speed Paradigm. Se listan aparte para que no se confundan con los obligatorios. El detalle y la evidencia están en §4–§6 y en [QA_REPORT.md](QA_REPORT.md).

| Mejora | Evidencia |
|---|---|
| Producto completo: autenticación, categorías, suscripciones, pagos, dashboard con gráficos, búsqueda y filtros (§4) | E2E 188/188 (CI de `main`, run 47927900509) |
| Integridad de datos en la base de datos: RLS con FORCE, FK compuestas, RPC atómica de pagos, trigger de periodos pagados, pagos inmutables | pgTAP 133, integración 404 (CI de `main`); auditoría de producción de solo lectura (etapa 10) |
| Batería de pruebas en todos los niveles con umbral de cobertura | Unitarias 1676; cobertura 99,79 % sentencias / 97,89 % ramas / 100 % funciones / 100 % líneas |
| CI en GitHub Actions con 3 jobs obligatorios (calidad, integración y E2E + modo dev) | Runs 47927900509, 47923917714 y 47904672184 en verde |
| Seguridad web: CSP sin `unsafe-eval`, HSTS con *preload*, `X-Frame-Options: DENY`, sin `X-Powered-By`, comprobación de claves secretas en el build | Smoke de producción y `curl -I` del 07/12/2026 |
| Accesibilidad (axe) y diseño responsive 320–1920 px, tema claro/oscuro/sistema, interfaz en español y EUR | E2E `ux`, `testing-ux` |
| Smoke de producción no destructiva y recorrido de la cuenta demo de solo lectura | `tests/smoke/` (7 pasan sin cuenta demo; 10 más con ella) |
| Auditoría integral de calidad y seguridad (etapa 9) con 14 hallazgos: 12 VERIFIED y 2 DEFERRED justificados (QA-011, QA-013) | [QA_REPORT.md](QA_REPORT.md) §2–§9, [SECURITY_REVIEW.md](SECURITY_REVIEW.md) |
| Gestión Git con ramas `feature/*`/`fix/*`, PR ligados a issues, CI antes de mergear y release etiquetada `v1.0.0` | `gh run list`, tag `v1.0.0` = `12a8f43` |

Estados de §4–§6 (etapa 9): **CUMPLE** (implementado y verificado con evidencia ejecutada en esa auditoría) · **CUMPLE CON HALLAZGO** (implementado, con un hallazgo que lo afecta: abierto, DEFERRED o limitación documentada; ver ID) · **PENDIENTE** · **NO CUMPLE**.

Abreviaturas de evidencia: `U` = unitarias (`tests/unit/`), `I` = integración (`tests/integration/`), `DB` = pgTAP (`supabase/tests/database/`), `E2E` = Playwright (`tests/e2e/`), `DEV` = `tests/dev/dev-validation.spec.ts`, `CI` = GitHub Actions. La antigua tabla «Requisitos de la entrevista» (ENT-01 a ENT-12) queda sustituida por §1.

## 4. Requisitos funcionales del producto

| ID | Descripción | Módulo | Implementación | Prueba / evidencia | Estado | Observaciones |
|---|---|---|---|---|---|---|
| RF-01.1 | Registro con confirmación de correo, sin enumeración | auth | `features/auth/actions.ts` (`register`), `errors.ts` | U `auth-schemas`, `auth-errors`; I `auth.test.ts`; E2E `auth-register`, `testing-audit-scenarios` (Escenario 1) | CUMPLE | Canal de tiempo: riesgo residual aceptado (ARCHITECTURE §4.8) |
| RF-01.2 | Login, error genérico, `next` de lista blanca | auth | `login`, `routes.ts` (`parseSafeRedirectPath`) | U `auth-routes`, `testing-auth-redirects`; E2E `auth-login`, `auth-protection` | CUMPLE | |
| RF-01.3 | Logout; sin volver a contenido privado | auth | `app/auth/signout/route.ts` | E2E `auth-session`; Escenarios 1 y 5 | CUMPLE | |
| RF-01.4 | Protección de rutas y redirecciones | auth | `src/proxy.ts`, `(app)/layout.tsx`, `requireUser` | E2E `auth-protection`; DEV | CUMPLE | |
| RF-01.5 | Persistencia y renovación de sesión | auth | `lib/supabase/proxy.ts` | I `auth.test.ts` (refresco con cookies); E2E `auth-session` | CUMPLE | |
| RF-01.6 | Recuperación de contraseña | auth | `requestPasswordReset`, `updatePassword`, `/auth/confirm` | I `auth.test.ts`; E2E `auth-recovery` | CUMPLE | |
| RF-01.7 | Validación cliente/servidor, sin errores internos | auth | Zod `schemas.ts`, `errors.ts` | U `auth-schemas`, `auth-errors` | CUMPLE | |
| RF-02.1 | Listado de categorías con búsqueda y estados | categorías | `features/categories/` | U `category-filters`; E2E `categories` | CUMPLE | |
| RF-02.2/02.3 | Crear y editar categoría | categorías | `actions.ts`, `schemas.ts` | U `category-schemas`; I `categories-management`; E2E `categories`, Escenarios 1 y 5 | CUMPLE | |
| RF-02.4 | No eliminar categoría en uso | categorías | FK compuesta NO ACTION (D2) | I `categories-management`; DB `schema.test.sql`; E2E `categories` | CUMPLE | |
| RF-02.5 | Nombre único por usuario sin distinguir mayúsculas | categorías | índice `(user_id, lower(name))` | I `categories-management` (concurrente) | CUMPLE | |
| RF-02.6 | Paleta de 9 colores + hex personalizado | categorías | `colors.ts`, check de BD | U `category-colors`, `category-schemas` | CUMPLE | |
| RF-02.7 | 10 categorías predeterminadas por cuenta | categorías | trigger `on_auth_user_created_default_categories` | DB; I; Escenario 1 (10 en la UI) | CUMPLE | |
| RF-03.1 | Listado de suscripciones con indicador y totales | suscripciones | `features/subscriptions/` | U `subscription-filters`; E2E `subscriptions`, Escenario 2 | CUMPLE | |
| RF-03.2 | Crear suscripción (validaciones, ancla, próxima renovación) | suscripciones | `createSubscription`, `schemas.ts` | U `subscription-schemas`; I `subscriptions-management`; E2E | CUMPLE | |
| RF-03.3 | Editar cualquier campo | suscripciones | `updateSubscription` | E2E `subscriptions`, `subscriptions-integrity`, `testing-audit-integrity`, `testing-iter2-edit-and-csp`; I `subscriptions-paid-periods`, `testing-paid-periods-guard` | CUMPLE | QA-001, QA-002 y QA-003 VERIFIED (iteración 2): concurrencia optimista, sin falsos conflictos, trigger en la BD |
| RF-03.4 | Cambiar estado con confirmación | suscripciones | `changeSubscriptionStatus`, `status.ts` | U `subscription-status`; E2E `subscriptions`, Escenario 2 | CUMPLE | |
| RF-03.5 | Eliminar sin pagos; con pagos solo cancelar | suscripciones | FK NO ACTION (D3), `deleteSubscription` | I; DB; E2E | CUMPLE | |
| RF-03.6 | Detalle con historial | suscripciones | `(app)/subscriptions/[id]` | E2E `subscriptions`, `payments`, Escenario 3 | CUMPLE | |
| RF-03.7 | 4 periodicidades | suscripciones | enum `billing_cycle` | U `domain-billing`, `testing-audit-finance-dates` | CUMPLE | |
| RF-04.1 | Registrar pago atómico de la renovación pendiente | pagos | RPC `register_subscription_payment`, `registerPayment` | DB `payments_register` (atomicidad); I `payments-*`, `testing-audit-concurrency-and-api`; E2E `payments`, Escenarios 1, 3, 5 | CUMPLE | QA-001 VERIFIED: una edición obsoleta ya no devuelve la renovación a un periodo pagado (carreras con sesiones independientes, 20 rondas) |
| RF-04.2 | Historial por suscripción | pagos | `listSubscriptionPayments` | E2E `payments`, Escenario 3 | CUMPLE | |
| RF-04.3 | Historial global con filtros | pagos | `/payments`, `filters.ts` | U `payment-filters`; I `fetch-all-pagination`; E2E `payments` | CUMPLE | |
| RF-04.4 | Pagos no editables ni eliminables (D18) | pagos | solo `SELECT` para `authenticated` | DB; I `rls-security` (42501) | CUMPLE | |
| RF-05.1/05.2 | Gasto mensual/anual estimado (solo activas) | dashboard | `lib/domain/billing.ts`, `dashboard.ts` | U `domain-dashboard`, `testing-audit-finance-dates`; E2E `dashboard`, Escenarios 1–3 | CUMPLE | |
| RF-05.3 | Suscripciones por estado | dashboard | `statusDistribution` | U; E2E `dashboard`, Escenario 2 | CUMPLE | |
| RF-05.4 | Próximas renovaciones 0–30 días | dashboard | `upcomingRenewals` | U (límites 0/30/31); E2E `dashboard` | CUMPLE | |
| RF-05.5 | Gasto por categoría (gráfico + tabla) | dashboard | `categoryBreakdown`, Recharts | U; E2E `dashboard` | CUMPLE | |
| RF-05.6 | Pagado este mes y complementarios | dashboard | `summarizeDashboard` | U; I `dashboard.test.ts`; Escenarios 1, 3, 5 | CUMPLE | |
| RF-05.7 | Estado vacío, carga y error | dashboard | componentes `dashboard-*` | E2E `dashboard` | CUMPLE | |
| RF-06.1–06.4 | Búsqueda, filtros, orden y URL | suscripciones | `filters.ts` | U `subscription-filters`; E2E `subscriptions`, Escenario 2 | CUMPLE | |
| RF-07.1 | Responsive (≥ 320 px) | UX | Tailwind, `DESIGN_SYSTEM.md` | E2E `ux` (320–1920 px), Escenario 5 | CUMPLE | |
| RF-07.2 | Tema claro/oscuro/sistema | UX | `next-themes`, `ThemeToggle` | E2E `ux`, `testing-theme-script`, Escenario 5 | CUMPLE | |
| RF-07.3 | Español y EUR `es-ES` | UX | `formatEUR`, `formatDate` | U `domain-money`, `domain-dates` | CUMPLE | |
| RF-07.4/07.5 | Toasts, carga, errores, validación en línea | UX | Sonner, `callAction` | U `feedback`, `call-action`; E2E `ux` | CUMPLE | |

## 5. Reglas de negocio del producto

| ID | Descripción | Implementación | Prueba / evidencia | Estado | Observaciones |
|---|---|---|---|---|---|
| RN-01–RN-04 | Costes anuales en céntimos, una sola división, half-up | `billing.ts` | U `domain-billing`, `testing-audit-finance-dates` | CUMPLE | |
| RN-05/RN-06 | Renovación almacenada desde el ancla, fin de mes | `billing.ts`, `private.add_billing_period`, check D5 | U; I `payments-renewal-parity` (paridad TS/SQL); DB | CUMPLE | QA-001/QA-002 VERIFIED (trigger `subscriptions_guard_paid_periods`) |
| RN-07 | Pausadas/canceladas sin próxima renovación | `getRenewalIndicator` | U; E2E | CUMPLE | |
| RN-08 | «Hoy» en Europe/Madrid | `todayInMadrid`, RPC | U (medianoche, cambio de hora, TZ del proceso) | CUMPLE | |
| RN-09 | `cancelled_at` al cancelar | `resolveCancelledAt`, check de BD | U; I; Escenario 2 | CUMPLE | |
| RN-10 | Pago no futuro, ≥ inicio, solo activas | RPC | DB; I `payments-management` | CUMPLE | QA-003 VERIFIED (Server Action + trigger) |
| RN-11 | Borrados protegidos por la BD | FK NO ACTION | DB; I | CUMPLE | |
| RN-12 | Aislamiento por usuario | RLS + FK compuestas | I `rls-security`, `testing-audit-concurrency-and-api`; E2E Escenario 4 | CUMPLE | |
| RN-13 | EUR, `numeric(10,2)`, céntimos | esquema, `money.ts` | DB; U | CUMPLE | |

## 6. Requisitos no funcionales del producto

| ID | Descripción | Implementación | Prueba / evidencia | Estado | Observaciones |
|---|---|---|---|---|---|
| RNF-01 | TypeScript estricto sin `any` | `tsconfig.json` | `npm run typecheck`, `npm run lint` | CUMPLE | |
| RNF-02 | Seguridad: RLS, Zod en servidor, sin `service_role`, sin secretos | migraciones, actions | DB, I, Gitleaks, E2E `testing-audit-security-headers` y `testing-iter2-edit-and-csp`, U `testing-zod-jitless-parity`, SECURITY_REVIEW | CUMPLE | QA-004 y QA-014 VERIFIED (iteración 3): cabeceras en todas las rutas, anti-iframe efectivo, CSP sin violaciones en producción y Lighthouse buenas prácticas 100 |
| RNF-03 | Accesibilidad AA (axe) | DESIGN_SYSTEM | E2E `ux`, `testing-ux` (axe, ambos temas) | CUMPLE | Sin conformidad WCAG completa declarada |
| RNF-04 | Rendimiento razonable, sin N+1 | consultas en paralelo | Revisión de `queries.ts`; Lighthouse (QA_REPORT §5.16) | CUMPLE CON HALLAZGO | QA-013 DEFERRED por el Orchestrator (TBT por hidratación de `DashboardView`; medir en Vercel en la etapa 10) |
| RNF-05 | Calidad y cobertura ≥ 90 % | `vitest.config.mts` | `npm run test:coverage` (iteración 2: 99,78 / 97,61 / 100 / 100) y umbral por patrón comprobado (falla al forzarlo) | CUMPLE | QA-010 VERIFIED: umbral propio para `src/lib/domain/**` |
| RNF-06 | CI con integración obligatoria | `.github/workflows/ci.yml` | `gh run view 47382426113` (develop, verde) | CUMPLE | QA-011 DEFERRED (acciones oficiales por etiqueta; riesgo residual en SECURITY_REVIEW §10) |
| RNF-07 | Despliegue Vercel + Supabase gratuito | Vercel Hobby (`fra1`) + Supabase (`eu-central-1`) | Etapa 11: `vercel api /v2/teams` (plan `hobby`), `vercel api /v9/projects/subscriptionhub-app`, `supabase projects list`; smoke de producción 7/7 sin cuenta demo | CUMPLE | Ver R09 y R10 (§1): el plan Free de Supabase solo tiene evidencia indirecta (`entitlement_required`, etapa 10) |
| RNF-08 | Código y agentes en GitHub | repositorio | `git ls-files .claude/agents` | CUMPLE | |
| RNF-09 | Mantenibilidad modular | `src/features/*`, `src/lib/domain` | Revisión de arquitectura §4 | CUMPLE | |
| RNF-10 | Navegadores actuales | — | E2E solo Chromium | CUMPLE CON HALLAZGO | QA-012 VERIFIED como limitación documentada (solo Chromium automatizado; Firefox y Safari a mano en la etapa 10) |
| NF-INT | Integridad y atomicidad de pagos | RPC `for update` | DB (atomicidad y trigger), I (concurrencia; iteración 2: 3 ejecuciones, 388 pruebas) | CUMPLE | QA-001 VERIFIED |
| NF-PREC | Precisión monetaria | céntimos enteros | U `testing-audit-finance-dates` | CUMPLE | |
| NF-REPRO | Reproducibilidad (migraciones desde cero, tipos) | `supabase/migrations`, `db:types` | `db reset` OK; diff de tipos vacío | CUMPLE | |
| NF-ENV | Entornos separados, pruebas nunca contra producción | `tests/helpers/test-env.ts` | U `test-env*`; revisión §20 | CUMPLE | |
| NF-TEST | Pruebas automatizadas en todos los niveles | `tests/`, pgTAP | Batería completa (QA_REPORT §4, §8.2 y §9.2) | CUMPLE | Iteración 3: todos los Quality Gates en verde (unitarias 1628, integración 388 ×2, pgTAP 133, E2E 186/186, `test:dev` 9/9) |
