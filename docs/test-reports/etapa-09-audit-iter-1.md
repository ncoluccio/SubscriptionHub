## Informe Testing
Veredicto: FAIL
Tarea: Etapa 9 — Auditoría integral de calidad, seguridad y regresión (issue #31), auditoría inicial independiente
Iteración: 1
Rama revisada: feature/09-quality-security-audit
Commit base (HEAD): 2a18313 — Estado del árbol: cambios sin commit: `docs/DEVELOPMENT_LOG.md` y `docs/ROADMAP.md` (Orchestrator) + archivos de Testing de esta iteración (lista al final)

Detalle completo de hallazgos, comprobaciones y resultados por área en [docs/QA_REPORT.md](../QA_REPORT.md); seguridad en [docs/SECURITY_REVIEW.md](../SECURITY_REVIEW.md); matriz en [docs/REQUIREMENTS_TRACEABILITY.md](../REQUIREMENTS_TRACEABILITY.md).

### Comprobaciones ejecutadas (salida real)
| Comando | Resultado | Detalle |
|---|---|---|
| `git branch --show-current` / `git status` / `git log develop..HEAD` / `git diff develop...HEAD --stat` / `git rev-parse main` / `git diff develop main --stat` / `git ls-files \| grep .env` | OK | Rama correcta; sin commits ni diff respecto a `develop`; solo cambios del Orchestrator en docs; `main` = `04cda6f` (diff `develop`/`main` = etapas 1–8 no integradas en `main`, esperado); solo plantillas `.env*.example` |
| `npm ci` | OK (0) | 638 paquetes, 0 vulnerabilidades |
| `npm run lint` / `typecheck` / `format:check` | OK (0/0/0) | También tras añadir las pruebas de auditoría |
| `npm run test` | OK (0) | 54/1559 → 55/1570 con la nueva unitaria |
| `npm run test:coverage` | OK (0) | 99,77 % stmts, 97,52 % branches, 100 % funcs, 100 % lines |
| `npx supabase db reset` | OK (0) | Migraciones y seed desde cero |
| `npx supabase db lint --schema public --fail-on warning` | OK (0) | Sin errores |
| `npm run test:db` | OK (0) | 111 pruebas pgTAP |
| `npm run test:integration` ×4 | OK (0 ×4) | 364, 367, 367, 367 pruebas |
| Tipos (`gen types` en `%TEMP%` + `diff`) | OK (0) | Sin diferencias |
| `npm run build` | OK (0) | |
| `E2E_BASE_URL=http://localhost:3201 npm run test:e2e` | ERROR (1) | 174/176; fallan las regresiones QA-002 y QA-003 (esperado) |
| `npm run test:dev` | OK (0) en la 2.ª | 1.ª invalidada por interferencia de Testing (`next build` simultáneo borró `.next/dev-check`); en solitario 9/9 |
| E2E de estabilidad ×2 (pagos, dashboard, escenarios, integridad, cabeceras) | ERROR (1 ×2) | 47/52 idénticos en ambas; fallan las 5 regresiones de QA-001 a QA-005 |
| `npm audit` / `npm audit --omit=dev` | OK (0/0) | 0 vulnerabilidades |
| `npm outdated` | Informativo (1) | Versiones nuevas sin vulnerabilidades |
| Gitleaks (Docker, `git` + `dir`) | OK | Solo un falso positivo versionado (contraseña ficticia de test) |
| Búsqueda manual `git log -p --all` | OK | Sin secretos reales |
| `gh run list` / `gh run view` | OK | Último run de `develop` verde, log sin secretos |
| Lighthouse 13.7.0 (4 pantallas) | OK (medido) | Ver QA-013 |

### Criterios de aceptación (auditoría inicial, brief)
- [x] Auditoría completa antes de cualquier corrección — `docs/QA_REPORT.md` §3–§5 (§2–§23 de los requisitos).
- [x] QA_REPORT con hallazgos en el formato de §2 y estado OPEN; veredicto final vacío.
- [x] SECURITY_REVIEW con el contenido de §26 y cabeceras recomendadas (faltan → QA-004).
- [x] REQUIREMENTS_TRACEABILITY con la matriz de §23 (etapas 10/11 como PENDIENTE).
- [x] Pruebas nuevas (escenarios §15, RLS/API §6, concurrencia §13, finanzas y fechas §11–§12, integridad y cabeceras).
- [x] Batería completa con códigos de salida reales, Gitleaks, Lighthouse, tipos y estabilidad.
- [ ] Sin hallazgos CRITICAL/HIGH/MEDIUM que incumplan requisitos — **no**: QA-001 (HIGH), QA-002, QA-003, QA-004 (MEDIUM).

### Hallazgos (orden de severidad; detalle en QA_REPORT §3)
- [QA-001][HIGH] `src/features/subscriptions/actions.ts:96`, `:188` — Una edición obsoleta revierte la renovación pendiente a un periodo ya pagado. Corrección: control de concurrencia optimista en `updateSubscription` (y no escribir `next_billing_date` si no cambió).
- [QA-002][MEDIUM] `src/features/subscriptions/actions.ts:161-207` — Se puede fijar como próxima renovación un periodo ya abonado. Corrección: rechazarlo en el servidor (también al reactivar).
- [QA-003][MEDIUM] `src/features/subscriptions/actions.ts:161-207` — Se puede mover la fecha de inicio después de pagos registrados. Corrección: rechazarlo en el servidor.
- [QA-004][MEDIUM] `next.config.ts:13-25` — Faltan las cabeceras de seguridad (CSP, anti-iframe, nosniff, Referrer-Policy, Permissions-Policy). Corrección: SECURITY_REVIEW §8.
- [QA-013][MEDIUM] `src/features/dashboard/components/`, `src/app/(app)/payments/page.tsx` — TBT ~1 s en `/dashboard` y LCP ~4 s en `/payments` (Lighthouse móvil). No incumple el texto de RNF-04; decide el Orchestrator (corregir o DEFERRED justificado).
- [QA-005][LOW] `next.config.ts:13` — `X-Powered-By` expuesto. Corrección: `poweredByHeader: false`.
- [QA-006][LOW] `README.md:5`, `:9` — README desactualizado.
- [QA-007][LOW] `docs/ARCHITECTURE.md:23`, `:67`, `:209`, `:432` — Documentación desalineada.
- [QA-008][LOW] `docs/TESTING_GUIDELINES.md:40`, `tests/visual/capture.mts:59` — Comprobaciones de la etapa 9 incompletas; `waitForTimeout` en el script de capturas.
- [QA-009][LOW] `docs/AGENT_WORKFLOW.md:106`, `:56` — Incoherencias multiagente menores.
- [QA-010][LOW] `vitest.config.mts:55` — Umbral de cobertura global.
- [QA-011][LOW] `.github/workflows/ci.yml` — Acciones fijadas por etiqueta.
- [QA-012][LOW] `playwright.config.ts` — RNF-10 sin verificar fuera de Chromium.

### Tests añadidos
- `tests/e2e/testing-audit-scenarios.spec.ts`: los 5 escenarios completos de §15 (pasan).
- `tests/e2e/testing-audit-integrity.spec.ts`: QA-001, QA-002, QA-003 (fallan hasta su corrección).
- `tests/e2e/testing-audit-security-headers.spec.ts`: QA-004, QA-005 (fallan hasta su corrección).
- `tests/integration/testing-audit-concurrency-and-api.test.ts`: concurrencia multisuscripción y multiusuario; GraphQL y recuentos con sesión ajena y anónima (pasan).
- `tests/unit/testing-audit-finance-dates.test.ts`: batería consolidada de §11–§12 (pasa).

### Archivos modificados por Testing
- `docs/QA_REPORT.md` (nuevo)
- `docs/SECURITY_REVIEW.md` (nuevo)
- `docs/REQUIREMENTS_TRACEABILITY.md` (nuevo)
- `docs/test-reports/etapa-09-audit-iter-1.md` (nuevo)
- `tests/e2e/testing-audit-scenarios.spec.ts` (nuevo)
- `tests/e2e/testing-audit-integrity.spec.ts` (nuevo)
- `tests/e2e/testing-audit-security-headers.spec.ts` (nuevo)
- `tests/integration/testing-audit-concurrency-and-api.test.ts` (nuevo)
- `tests/unit/testing-audit-finance-dates.test.ts` (nuevo)

### Notas para el Orchestrator
- No se ejecutaron `test:e2e` y `test:dev` a la vez de forma intencionada salvo en la ejecución de depuración que invalidó el primer `test:dev`; conviene no lanzarlos en paralelo sobre la misma copia (comparten `.next`).
- La cuenta temporal usada para Lighthouse (`shub-it-audit-lh+…@example.test`) se borró con la limpieza de la 4.ª ejecución de integración. No quedan servidores en marcha (3201, 3301, 3100 libres).
