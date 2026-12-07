# Matriz de trazabilidad de requisitos — SubscriptionHub

Documento de pruebas mantenido por el agente **Testing** (etapa 9: auditoría inicial en la iteración 1 y actualización tras verificar las correcciones en las iteraciones 2 y 3 (estado final); rama `feature/09-quality-security-audit`, base `develop` = `2a18313`). Relaciona cada requisito con su implementación y con la prueba o evidencia que lo verifica. Los resultados de las ejecuciones están en [QA_REPORT.md](QA_REPORT.md) y en [test-reports/etapa-09-audit-iter-1.md](test-reports/etapa-09-audit-iter-1.md) , [test-reports/etapa-09-audit-iter-2.md](test-reports/etapa-09-audit-iter-2.md) y [test-reports/etapa-09-audit-iter-3.md](test-reports/etapa-09-audit-iter-3.md).

Estados: **CUMPLE** (implementado y verificado con evidencia ejecutada en esta auditoría) · **CUMPLE CON HALLAZGO** (implementado, con un hallazgo que lo afecta: abierto, DEFERRED o limitación documentada; ver ID) · **PENDIENTE** (depende de las etapas 10 u 11) · **NO CUMPLE**.

Abreviaturas de evidencia: `U` = unitarias (`tests/unit/`), `I` = integración (`tests/integration/`), `DB` = pgTAP (`supabase/tests/database/`), `E2E` = Playwright (`tests/e2e/`), `DEV` = `tests/dev/dev-validation.spec.ts`, `CI` = GitHub Actions.

## 1. Requisitos de la entrevista (prueba técnica)

| ID | Descripción | Módulo | Implementación | Prueba / evidencia | Estado | Observaciones |
|---|---|---|---|---|---|---|
| ENT-01 | Aplicación en Next.js | App | Next 16.4.6 App Router, `src/app/` | `npm run build` OK; E2E contra el build | CUMPLE | |
| ENT-02 | Desarrollo con Claude Code | Proceso | `CLAUDE.md`, `.claude/agents/` | `docs/DEVELOPMENT_LOG.md` (ejecuciones registradas) | CUMPLE | |
| ENT-03 | Orchestrator definido en `CLAUDE.md` | Multiagente | `CLAUDE.md` | Revisión documental §22 (QA_REPORT §5.18) | CUMPLE | QA-009 VERIFIED en la iteración 2 (`AGENT_WORKFLOW.md` alineado con `CLAUDE.md`) |
| ENT-04 | Agente Develop con instrucciones propias | Multiagente | `.claude/agents/develop.md` | Frontmatter válido (`name`, `description`, `tools`) | CUMPLE | |
| ENT-05 | Agente Testing con directrices propias | Multiagente | `.claude/agents/testing.md`, `docs/TESTING_GUIDELINES.md` | Revisión documental | CUMPLE | |
| ENT-06 | Ciclo revisión → corrección (FAIL → Develop → Testing, máx. 5) | Multiagente | `CLAUDE.md`, `docs/AGENT_WORKFLOW.md` | Informes `docs/test-reports/` con iteraciones 1–2 por etapa | CUMPLE | |
| ENT-07 | Base de datos gratuita | Datos | Supabase (plan gratuito); local con CLI | Migraciones aplicadas desde cero (`db reset`) | CUMPLE | Proyecto de producción: etapa 10 |
| ENT-08 | Despliegue gratuito | Publicación | Vercel (previsto) | — | PENDIENTE | Etapa 10 |
| ENT-09 | URL pública | Publicación | — | — | PENDIENTE | Etapa 10 |
| ENT-10 | Repositorio accesible | Entrega | GitHub `ncoluccio/SubscriptionHub` | `gh run list` accesible | PENDIENTE | Visibilidad pública a confirmar en la etapa 11 |
| ENT-11 | Sin secretos en el repositorio | Seguridad | `.gitignore`, plantillas `.env*.example` | Gitleaks (historial y árbol) + búsqueda manual `git log -p --all` | CUMPLE | Solo un falso positivo (contraseña ficticia de test) |
| ENT-12 | Credenciales de demostración | Entrega | — | — | PENDIENTE | Etapas 10/11 |

## 2. Requisitos funcionales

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

## 3. Reglas de negocio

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

## 4. Requisitos no funcionales

| ID | Descripción | Implementación | Prueba / evidencia | Estado | Observaciones |
|---|---|---|---|---|---|
| RNF-01 | TypeScript estricto sin `any` | `tsconfig.json` | `npm run typecheck`, `npm run lint` | CUMPLE | |
| RNF-02 | Seguridad: RLS, Zod en servidor, sin `service_role`, sin secretos | migraciones, actions | DB, I, Gitleaks, E2E `testing-audit-security-headers` y `testing-iter2-edit-and-csp`, U `testing-zod-jitless-parity`, SECURITY_REVIEW | CUMPLE | QA-004 y QA-014 VERIFIED (iteración 3): cabeceras en todas las rutas, anti-iframe efectivo, CSP sin violaciones en producción y Lighthouse buenas prácticas 100 |
| RNF-03 | Accesibilidad AA (axe) | DESIGN_SYSTEM | E2E `ux`, `testing-ux` (axe, ambos temas) | CUMPLE | Sin conformidad WCAG completa declarada |
| RNF-04 | Rendimiento razonable, sin N+1 | consultas en paralelo | Revisión de `queries.ts`; Lighthouse (QA_REPORT §5.16) | CUMPLE CON HALLAZGO | QA-013 DEFERRED por el Orchestrator (TBT por hidratación de `DashboardView`; medir en Vercel en la etapa 10) |
| RNF-05 | Calidad y cobertura ≥ 90 % | `vitest.config.mts` | `npm run test:coverage` (iteración 2: 99,78 / 97,61 / 100 / 100) y umbral por patrón comprobado (falla al forzarlo) | CUMPLE | QA-010 VERIFIED: umbral propio para `src/lib/domain/**` |
| RNF-06 | CI con integración obligatoria | `.github/workflows/ci.yml` | `gh run view 47382426113` (develop, verde) | CUMPLE | QA-011 DEFERRED (acciones oficiales por etiqueta; riesgo residual en SECURITY_REVIEW §10) |
| RNF-07 | Despliegue Vercel + Supabase gratuito | — | — | PENDIENTE | Etapa 10 |
| RNF-08 | Código y agentes en GitHub | repositorio | `git ls-files .claude/agents` | CUMPLE | |
| RNF-09 | Mantenibilidad modular | `src/features/*`, `src/lib/domain` | Revisión de arquitectura §4 | CUMPLE | |
| RNF-10 | Navegadores actuales | — | E2E solo Chromium | CUMPLE CON HALLAZGO | QA-012 VERIFIED como limitación documentada (solo Chromium automatizado; Firefox y Safari a mano en la etapa 10) |
| NF-INT | Integridad y atomicidad de pagos | RPC `for update` | DB (atomicidad y trigger), I (concurrencia; iteración 2: 3 ejecuciones, 388 pruebas) | CUMPLE | QA-001 VERIFIED |
| NF-PREC | Precisión monetaria | céntimos enteros | U `testing-audit-finance-dates` | CUMPLE | |
| NF-REPRO | Reproducibilidad (migraciones desde cero, tipos) | `supabase/migrations`, `db:types` | `db reset` OK; diff de tipos vacío | CUMPLE | |
| NF-ENV | Entornos separados, pruebas nunca contra producción | `tests/helpers/test-env.ts` | U `test-env*`; revisión §20 | CUMPLE | |
| NF-TEST | Pruebas automatizadas en todos los niveles | `tests/`, pgTAP | Batería completa (QA_REPORT §4, §8.2 y §9.2) | CUMPLE | Iteración 3: todos los Quality Gates en verde (unitarias 1628, integración 388 ×2, pgTAP 133, E2E 186/186, `test:dev` 9/9) |
