# Registro de desarrollo — SubscriptionHub

Registro cronológico de **ejecuciones reales** de los agentes. Solo se anotan acciones que ocurrieron, con su resultado real. Lo no ejecutado se marca como tal.

Formato de entrada:

```
### <AAAA-MM-DD> · Etapa <n> · Tarea <id> · <Agente> · Iteración <n>
Resultado: <LISTO PARA REVISIÓN | BLOQUEADO | PASS | FAIL>
Comandos: <comando → resultado real>
Informe: docs/test-reports/<archivo> (si aplica)
Notas: <breve>
```

---

## Etapa 0 — Configuración multiagente

### 2026-12-01 · Etapa 0 · Orchestrator
Resultado: archivos de la etapa 0 creados por el Orchestrator (documentación y configuración; sin código de aplicación).
Archivos: `CLAUDE.md`, `.claude/agents/develop.md`, `.claude/agents/testing.md`, `docs/REQUIREMENTS.md`, `docs/ARCHITECTURE.md`, `docs/TESTING_GUIDELINES.md`, `docs/ROADMAP.md`, `docs/AGENT_WORKFLOW.md`, `docs/DEVELOPMENT_LOG.md`, `README.md`, `.gitignore`, `.env.example`.
Notas: en la etapa 0 no interviene Develop porque los propios agentes son el entregable; la revisión corresponde a Testing.

### 2026-12-01 · Etapa 0 · Orchestrator · comprobación propia de `.gitignore`
Resultado: OK.
Comandos: `git check-ignore -q <ruta>` → `.env`, `.env.local`, `.env.production`, `.claude/settings.local.json`: ignorados; `.env.example`, `.claude/agents/testing.md`: versionables.
Notas: comprobación del Orchestrator, no sustituye a la revisión de Testing.

### 2026-12-01 · Etapa 0 · Testing · Iteración 1 — NO EJECUTADO
Resultado: NO EJECUTADO (la etapa sigue abierta, sin veredicto).
Comandos: invocación `Agent` con `subagent_type: "testing"` → error real: `Agent type 'testing' not found. Available agents: claude, claude-code-guide, Explore, general-purpose, Plan, statusline-setup, web-fetch`.
Notas: Claude Code carga `.claude/agents/` al iniciar la sesión y los agentes se crearon durante esta sesión. No se simuló la revisión con otro tipo de agente. Pendiente: reiniciar la sesión de Claude Code y volver a invocar a Testing para la revisión documental de la etapa 0.

### 2026-12-01 · Etapa 0 · Tarea 0.1 · Testing · Iteración 1
Resultado: FAIL (1 hallazgo mayor, 8 menores).
Comandos: `test -f` + `git ls-files` sobre los 12 archivos → OK; lectura de frontmatter de `develop.md`/`testing.md` → OK; `git check-ignore -v .env` → exit 0 (`.gitignore:30`); `git check-ignore -v .env.local` → exit 0 (`.gitignore:31`); `git check-ignore -v .env.example` → exit 1 (no ignorado); búsqueda de secretos en `.env.example` → sin coincidencias; verificación de RN-06 con `date -d` + node → ejemplos correctos; `find` (sin `.git`) de `package.json`, `next.config.*`, `src`, etc. → sin resultados; revisión de coherencia entre documentos → ERROR.
Informe: docs/test-reports/etapa-00-configuracion-iter-1.md
Notas: H1 (mayor) — RN-04 ("céntimos enteros", "redondeo solo al mostrar") contradecía RN-01/RN-03 (3 × 10,00 € trimestral daba 9,99 € o 10,00 €/mes). H2–H9 menores (scripts de integración y cobertura, RLS, defaults/checks, paleta, próxima renovación de suscripciones no activas, año en RN-06, rutas de Testing). Testing solo creó su informe (verificado con `git status` por el Orchestrator).

### 2026-12-01 · Etapa 0 · Tarea 0.1 · Develop · Iteración 2
Resultado: LISTO PARA REVISIÓN.
Comandos: `git status --short` / `git diff --stat` → 8 archivos de documentación (76+ / 57−); `find . -path ./.git -prune -o \( -name package.json -o -name 'next.config.*' -o -name src \) -print` → sin resultados; grep de RN-01..RN-13 en ROADMAP → todas presentes; grep de `test:coverage`/`test:integration` → coherentes; grep de formulaciones antiguas → ninguna.
Notas: corrige H1–H9 en `REQUIREMENTS`, `ARCHITECTURE`, `TESTING_GUIDELINES`, `ROADMAP` (etapas 1, 2, 4, 5, 7, 9), `AGENT_WORKFLOW`, `.claude/agents/testing.md`, `CLAUDE.md` (Comandos) y `README.md`, con autorización expresa del Orchestrator para esta tarea. Cálculo de dinero unificado: suma en céntimos anuales enteros, una única división entre 12 sobre el total, half-up solo al mostrar. Nuevos scripts previstos: `test:integration`, `test:coverage`. Orchestrator verificó el diff con `git status`/`git diff --stat`.

### 2026-12-01 · Etapa 0 · Tarea 0.1 · Testing · Iteración 2
Resultado: PASS (5 hallazgos menores no bloqueantes).
Comandos: `test -f` sobre los 12 archivos → OK; `git status --short` / `git diff --stat` → 8 archivos, 76+/57−, coincide con el handoff; frontmatter (od + awk + node) → OK; `git check-ignore -v .env` → exit 0; `.env.local` → exit 0; `.env.example` → exit 1; búsqueda de secretos en `.env.example` → sin coincidencias; `find` de archivos de Next.js/código (sin `.git`) → sin resultados; grep de formulaciones antiguas → solo en el informe de la iteración 1; grep de scripts `test:*` → coherentes; referencias RN/RF/RNF → todas existen; cálculos de RN-06 y de dinero con node → correctos (3,33 €; 10,00 €/mes; 120,00 €/año; 1,67 €).
Informe: docs/test-reports/etapa-00-configuracion-iter-2.md
Notas: H1–H9 de la iteración 1 resueltos. Menores pendientes, a decidir por el usuario: `develop.md:40` no cita `test:coverage`/`test:integration` y condiciona `test:e2e`; variables/secretos de `test:integration` sin nombrar en ARCHITECTURE §7/§8; firma de `getNextRenewalDate` sin `status`; suma de barras por categoría puede diferir ±1 céntimo del total (no documentado); detalles cosméticos en `CLAUDE.md` y `TESTING_GUIDELINES.md:39`. Verificación del Orchestrator tras PASS: `git status` / `git diff --stat` → Testing solo añadió `docs/test-reports/etapa-00-configuracion-iter-2.md` (el diff de documentos no cambió respecto al de Develop).

### 2026-12-01 · Etapa 0 · Orchestrator · Cierre
Resultado: etapa 0 completada; `ROADMAP.md` actualizado (estado "Completada" y criterios marcados).

### 2026-12-01 · Etapa 0 · Tarea 0.2 · Develop · Iteración 1
Resultado: LISTO PARA REVISIÓN.
Comandos: `git status --short` → 5 archivos `M`; `git diff --stat` → 15+ / 11−; `git check-ignore -v .env.example` → exit 1; `find . -path ./.git -prune -o \( -name package.json -o -name 'next.config.*' -o -name src \) -print` → sin resultados; grep de `getNextRenewalDate`, `166,6`, `service_role`, variables y scripts → coherentes. lint/typecheck/test/build → no aplican (sin `package.json`).
Notas: tarea abierta a petición del usuario para corregir los 5 hallazgos menores del informe `etapa-00-configuracion-iter-2.md`. Cambios en `.claude/agents/develop.md` (comandos exigidos por etapa), `docs/ARCHITECTURE.md` (§5 firma `getNextRenewalDate(startDate, cycle, status, today)` y nota de agregación; §7/§8 variables y secretos de integración/E2E, sin `service_role`), `docs/REQUIREMENTS.md` (RN-03, RF-05.5), `docs/TESTING_GUIDELINES.md:39` y `CLAUDE.md` (alineación). Orchestrator verificó el diff con `git status`/`git diff --stat`.

### 2026-12-01 · Etapa 0 · Tarea 0.2 · Testing · Iteración 1
Resultado: PASS (2 hallazgos menores no bloqueantes).
Comandos: `git status --short` / `git diff --stat` / `git diff` → 5 archivos permitidos, 15+/11−; `git diff HEAD --stat -- .gitignore .env.example` → sin cambios; frontmatter de `develop.md`/`testing.md` → OK; `git check-ignore -v .env` → exit 0; `.env.local` → exit 0; `.env.example` → exit 1; `cat .env.example` → sin valores reales; `find` de archivos de Next.js (sin `.git`) → sin resultados; grep de firma, `service_role`, variables y secretos → coherentes; `cat -A` del bloque de comandos de `CLAUDE.md` → alineado; cálculos a mano → 3,33 €; 6,66 € vs 6,67 €; 1,67 €. lint/typecheck/test/build → no aplican.
Informe: docs/test-reports/etapa-00-menores-iter-1.md
Notas: menores nuevos, aplazados a la etapa 1 como sugiere Testing: `ARCHITECTURE.md:197` dice "se recomienda" un proyecto Supabase de pruebas pero la línea 199 lo hace obligatorio; `README.md:46` no indica que `.env.local` debe apuntar al proyecto de pruebas para `test:integration`/`test:e2e`. Verificación del Orchestrator tras PASS: `git status` / `git diff --stat` → Testing solo añadió `docs/test-reports/etapa-00-menores-iter-1.md`.

## Estrategia Git (previa a la etapa 1)

### 2026-12-01 · Orchestrator · Preparación de ramas
Resultado: el repositorio solo tenía la rama local `master` (sin remoto). Por indicación del usuario (la etapa 0 debe estar en `main`), se renombró a `main`.
Comandos: `git branch -m master main` → OK; `git branch develop main` → OK; `git checkout -b feature/00-git-strategy develop` → OK. `main` = `develop` = `9282263`.

### 2026-12-01 · Etapa 0 · Tarea 0.3 · Develop · Iteración 1 · Rama `feature/00-git-strategy`
Resultado: LISTO PARA REVISIÓN.
Comandos: `git branch --show-current` → `feature/00-git-strategy`; `git status --short` → 7 archivos `M`; `git diff --stat` → 7 archivos, 172+/42−; `find` de package.json/next.config/src → sin resultados; `git ls-files | grep .env` → solo `.env.example`; greps de coherencia (`force`, `format:check`, `feature/`, `fix/`, `service_role`, "5 iteraciones") → coherentes. lint/typecheck/test/build → no aplican.
Notas: estrategia Git del usuario incorporada a `CLAUDE.md`, `.claude/agents/develop.md`, `.claude/agents/testing.md`, `docs/AGENT_WORKFLOW.md`, `docs/TESTING_GUIDELINES.md` (§2.1 Verificaciones Git, §2.2 Quality Gates), `docs/ROADMAP.md` (rama por etapa) y `README.md`. Scripts `start`, `format`, `format:check` previstos desde la etapa 1.

### 2026-12-01 · Etapa 0 · Tarea 0.3 · Testing · Iteración 1 · Rama `feature/00-git-strategy`
Resultado: PASS (4 hallazgos menores).
Comandos: `git branch --show-current` → `feature/00-git-strategy`; `git status` → 7 `M`; `git log --oneline develop..HEAD` → vacío; `git diff --stat` → 172+/42−; `git ls-files | grep -E '(^|/)\.env'` → solo `.env.example`; `git rev-parse main develop HEAD` → los tres en 9282263; `git check-ignore -v .env .env.local .env.example` → `.env` y `.env.local` ignorados, `.env.example` no; `git diff --quiet develop -- .gitignore .env.example ...` → sin cambios; inventario/frontmatter/greps → OK. lint/typecheck/test/build → no aplican (etapa documental).
Informe: docs/test-reports/etapa-00-git-strategy-iter-1.md
Notas: menores trasladados a la etapa 1: comando explícito para "sin cambios en main" (H1); `ARCHITECTURE.md` §8 sin `format:check` y "rama principal" ambigua (H2); criterio de CI de la etapa 1 sin `format:check` (H3); "nunca sobre main ni develop" en `AGENT_WORKFLOW.md:47` y `README.md:44` (H4). Verificación del Orchestrator tras PASS: `git status`/`git diff --stat` → Testing solo añadió su informe.

### 2026-12-01 · Orchestrator · Integración de `feature/00-git-strategy`
Comandos: `git commit` en `feature/00-git-strategy` → `a09b9b4`; `git switch develop` + `git merge --no-ff feature/00-git-strategy` → `06f5d15`; `git checkout -b feature/01-project-setup develop` → OK. `main` sin cambios (`9282263`).

## Etapa 1 — Inicialización técnica

### 2026-12-01 · Etapa 1 · Tarea 1.1 · Develop · Iteración 1 · Rama `feature/01-project-setup`
Resultado: LISTO PARA REVISIÓN.
Comandos: `git branch --show-current` → `feature/01-project-setup`; `npm install` / `npm ci` → exit 0, 0 vulnerabilidades; `npm run lint` → exit 0; `npm run format:check` → OK; `npm run typecheck` → OK; `npm run test` → 2 archivos, 17 tests passed; `npm run test:coverage` → 17 passed, líneas 0/0 (sin código en `src/lib/domain/`), exit 0; prueba del umbral con archivo temporal sin tests en `src/lib/domain/` → "Coverage for lines (0%) does not meet global threshold (90%)", exit 1 (archivo borrado); `npm run test:integration` sin `.env.test.local` → exit 1, `UnsafeTestEnvironmentError` (faltan variables); con `.env.test.local` temporal válido → "No test files found", exit 1; con URL = ref de producción → aborta, exit 1; `npm run build` → OK; `npx playwright install chromium` → OK; `npm run test:e2e` → 2 passed; `npm run start` + `curl /` → 200; `npm run dev` + GET / → 200; `git check-ignore` → `.env.local`/`.env.test.local` ignorados, plantillas no; YAML de CI validado con js-yaml; actionlint → NO EJECUTADO (descarga denegada por permisos).
Notas: Next.js 16.4.6, React 19.3.0, TypeScript 5.9.3, Tailwind 4.3.3, shadcn 4.23.1, Vitest 5.1.2, Playwright 1.65.1, Zod 4.6.7, @supabase/supabase-js 2.120.0, @supabase/ssr 0.12.7. Resueltos H-001/H-002 del usuario (entorno Supabase de pruebas obligatorio y aislado, `.env.test.local` con carga explícita, `.env.test.example`, guardia `tests/helpers/test-env.ts` con 15 tests) y H1–H4 de la revisión de la estrategia Git. Ronda adicional pedida por el Orchestrator antes de la revisión: RNF-06, criterio CI de ROADMAP y `develop.md:45` → `npm run format:check` OK. El Orchestrator corrigió `CLAUDE.md:81` (plantillas `.env.example`/`.env.test.example`) y el comentario de `typecheck`.

### 2026-12-01 · Etapa 1 · Tarea 1.1 · Testing · Iteración 1 · Rama `feature/01-project-setup`
Resultado: PASS (5 hallazgos menores).
Comandos: verificaciones Git (rama, `git status`, `develop..HEAD` vacío, `git diff --stat` 11 archivos +113/−37, `git log develop..main` vacío, `.env` rastreados → solo `.env.example`, `git add -A --dry-run` → 47 archivos sin artefactos) → OK; búsqueda de secretos → OK; `npm ci` → exit 0, 618 paquetes, 0 vulnerabilidades; `npm run lint` / `format:check` / `typecheck` → exit 0; `npm run test` → 17 passed; `npm run test:coverage` → 0/0, exit 0 (con `--coverage.include='tests/helpers/**'` 100 %; con `src/app/**` falla por umbral, exit 1); `npm run build` → OK; `npm run start` + curl → 200; `npm run dev` + curl → 200; `npm run test:e2e` → 2 passed; `test:integration` sin configuración → exit 1 con mensaje claro; guardia con `.env.test.local` temporal → aborta en 6 escenarios inseguros, configuración válida → "No test files found" exit 1 (archivo borrado); `ci.yml` validado con js-yaml y tags v7 verificadas con `git ls-remote`; actionlint → NO EJECUTADO (no disponible); CI en GitHub y `test:integration` en verde → NO EJECUTADO (excluidos: push no autorizado, sin BD de pruebas hasta la etapa 2).
Informe: docs/test-reports/etapa-01-project-setup-iter-1.md
Notas: menores pendientes: H1 la guardia no detecta `SUPABASE_PRODUCTION_PROJECT_REF` escrito como URL completa; H2 en CI `SUPABASE_ENV=test` lo fija el workflow y `vars.SUPABASE_PRODUCTION_PROJECT_REF` es opcional; H3 `shadcn` en `dependencies`; H4 entradas *extraneous* en el lockfile; H5 el servidor E2E solo neutraliza tres variables de `.env.local`. Verificación del Orchestrator tras PASS: comparación de hashes de todos los archivos antes y después de la revisión → Testing solo añadió su informe; no queda `.env.test.local`.

### 2026-12-01 · Etapa 1 · Orchestrator · Cierre
Resultado: etapa 1 completada en `ROADMAP.md`. La CI no se ha ejecutado en GitHub (no hay remoto ni push autorizado).

### 2026-12-01 · Orchestrator · Rama `fix/etapa-01-hallazgos-menores`
Comandos: `git switch -c fix/etapa-01-hallazgos-menores develop` → OK (base `7f58373`), a petición del usuario para corregir los 5 menores de la tarea 1.1.

### 2026-12-01 · Etapa 1 · Tarea 1.2 · Develop · Iteración 1 · Rama `fix/etapa-01-hallazgos-menores`
Resultado: LISTO PARA REVISIÓN.
Comandos: `npm ci` → exit 0, 0 vulnerabilidades; `npm ls --depth=0` → exit 0 (28 directas, mismas versiones; 2 extraneous de `sharp`); `npm run lint` / `format:check` / `typecheck` → exit 0; `npm run test` → 3 archivos, 37 passed; `npm run test:coverage` → 37 passed, 0/0, exit 0; `npm run build` → OK; `npm run test:e2e` → 2 passed; `npm run test:integration` sin configuración → exit 1 con mensaje claro; reproducción de H1 con `.env.test.local` temporal → aborta (exit 1); tests nuevos contra `test-env.ts` de HEAD → 15 fallan; script de `check-secrets` en 4 casos → resultados esperados; YAML (js-yaml) → OK.
Notas: H1 `parseProjectRef` (ref o URL → ref, validación `^[a-z0-9]{1,63}$`); H2 `check-secrets` falla si secretos incompletos o sin `vars.SUPABASE_PRODUCTION_PROJECT_REF`; H3 `shadcn` → devDependencies; H4 justificado (extraneous producidos por npm con `sharp`, reproducido en directorio aislado; lockfile sin cambios de versión); H5 `webServer` con `NODE_ENV=test` (Next no carga `.env.local`).

### 2026-12-01 · Etapa 1 · Tarea 1.2 · Testing · Iteración 1 · Rama `fix/etapa-01-hallazgos-menores`
Resultado: PASS (3 hallazgos menores nuevos).
Comandos: verificaciones Git §2.1 → OK; `npm ci` → exit 0; `npm ls --depth=0` → exit 0; lint/format:check/typecheck → exit 0; `npm run test` → 37 passed (58 con los tests de Testing); `test:coverage` → exit 0; `build` → OK; `test:e2e` → 2 passed; `test:integration` sin configuración → exit 1 con mensaje claro; H1 con `.env.test.local` temporal y casos límite → correcto; tests de Develop contra `test-env.ts` anterior → 17 fallan; H5 con `.env.local` centinela → no se carga, control sí; build y `next start` con/sin `NODE_ENV=test` → salida idéntica; H2 script en 5 casos → correcto; H4 lockfile vs `develop` → 0 cambios de versión/integrity; YAML → OK.
Informe: docs/test-reports/etapa-01-hallazgos-menores-iter-1.md
Notas: tests añadidos por Testing: `tests/unit/test-env-edge-cases.test.ts`, `tests/unit/playwright-config.test.ts`. Menores nuevos: H-N1 `@next/env` importado sin declararse; H-N2 `TESTING_GUIDELINES.md:20` atribuye a un test lo que cubre otro; H-N3 `ci.yml:53` acepta una ref de solo espacios. Verificación del Orchestrator: comparación de hashes → Testing solo añadió esos 2 tests y su informe.

### 2026-12-01 · Etapa 1 · Tarea 1.3 · Develop · Iteración 1 · Rama `fix/etapa-01-hallazgos-menores`
Resultado: LISTO PARA REVISIÓN.
Comandos: `npm ci` → exit 0, 0 vulnerabilidades; `npm ls --depth=0` → exit 0 (incluye `@next/env@16.4.6`); lint/format:check/typecheck → exit 0; `npm run test` → 5 archivos, 58 passed; `test:coverage` → exit 0 (0/0); `build` → exit 0; `test:e2e` → 2 passed; `test:integration` sin configuración → exit 1 con mensaje claro; simulación de `check-secrets` (8 casos, incluida ref de solo espacios → exit 1); YAML → OK. Ajuste posterior pedido por el Orchestrator (mensaje de `parseProjectRef`): `npm run test` → 58 passed; lint/format:check/typecheck → exit 0.
Notas: H-N1 `@next/env@16.4.6` en devDependencies (lockfile: 1 línea); H-N2 TESTING_GUIDELINES §1.1 y ARCHITECTURE §7 citan los dos tests; H-N3 `check-secrets` recorta espacios antes de comprobar; nota de mayúsculas en `.env.test.example`, ARCHITECTURE §7 y mensaje de error de `parseProjectRef`.

### 2026-12-01 · Etapa 1 · Tarea 1.3 · Testing · Iteración 1 · Rama `fix/etapa-01-hallazgos-menores`
Resultado: PASS (1 observación informativa, sin acción).
Comandos: verificaciones Git §2.1 → OK (`develop..main` vacío); `npm ci` → exit 0; `npm ls --depth=0` → exit 0; lockfile vs HEAD → solo cambia la entrada raíz; lint/format:check/typecheck → exit 0; `npm run test` → 58 passed; `test:coverage` → exit 0; `build` → exit 0; `test:e2e` → 2 passed; `test:integration` sin configuración → exit 1 con mensaje claro; YAML → OK; simulación de `check-secrets` con `env -i` en 13 casos (espacios, tabuladores, saltos de línea) → resultados esperados; búsqueda de secretos → solo la ref ficticia de los tests.
Informe: docs/test-reports/etapa-01-hallazgos-menores-iter-2.md
Notas: observación: `tr -d '[:space:]'` quita también espacios internos; sin efecto porque solo se comprueba si está vacío. Verificación del Orchestrator: comparación de hashes → Testing solo añadió su informe.

### 2026-12-01 · Orchestrator · Integración de `fix/etapa-01-hallazgos-menores`
Resultado: tareas 1.2 y 1.3 en PASS; se integra en `develop` con `git merge --no-ff`. `main` sin cambios.

### 2026-12-01 · Orchestrator · Remoto en GitHub y primera ejecución de CI
Resultado: repositorio público `ncoluccio/SubscriptionHub` creado por autorización del usuario; CI en verde.
Comandos: escaneo del historial completo (`git log -p --all`) en busca de claves/tokens/URLs de Supabase → sin coincidencias; `gh repo create ncoluccio/SubscriptionHub --public` → OK; `git remote add origin` → OK; `git push -u origin main develop feature/00-git-strategy feature/01-project-setup fix/etapa-01-hallazgos-menores` → OK (sin force push); `gh run watch 46738746775` → exit 0: "Comprobar secretos de Supabase de pruebas" ✓ (aviso: sin secretos, integration se omite), "Lint, typecheck, formato, unitarios y build" ✓ (42 s), "E2E (Playwright)" ✓ (2 passed), "Integración" omitido.
Notas: la integración queda pendiente de configurar el entorno Supabase de pruebas (etapa 2), incluidos los secretos y `vars.SUPABASE_PRODUCTION_PROJECT_REF`.

### 2026-12-01 · Orchestrator · Integración de `develop` en `main` (etapa 1)
Resultado: autorizado por el usuario. PR ncoluccio/SubscriptionHub#1 (`develop` → `main`) con CI en verde (run 46752127849: quality ✓, E2E ✓, integración omitida por falta de secretos); `gh pr merge 1 --merge` → merge commit `04cda6f`; `main` local actualizada por fast-forward.
Comandos (push previos autorizados): `git push origin develop` → `1068424..f88f238`; `git push -u origin fix/roadmap-ci-etapa-01` → OK; run 46749805902 en `develop` → success.

## Etapa 2 — Base de datos y seguridad

### 2026-12-01 · Orchestrator · Preparación
Comandos: `git status` → limpio; `develop` = `origin/develop` = `f88f238`; `git switch -c feature/02-database-security develop` → OK; `docker info` → daemon detenido; arranque de Docker Desktop → Docker 29.7.2 operativo.
Notas: decisiones D1–D15 del Orchestrator (los requisitos nuevos del usuario prevalecen sobre el modelo aprobado: `yearly`, categorías en uso y suscripciones con pagos no borrables, `next_billing_date` + `billing_anchor_day` almacenados, `payment_date`/`billing_period` con unicidad, `description`/`website_url`, FKs compuestas, Supabase local también en CI con integración obligatoria). Documentadas por Develop en ARCHITECTURE §9.6.

### 2026-12-01 · Etapa 2 · Tarea 2.1 · Develop · Iteración 1 · Rama `feature/02-database-security`
Resultado: LISTO PARA REVISIÓN.
Comandos: `npm ci` → 0 vulnerabilidades; `npx supabase --version` → 3.5.0; `npx supabase start` → exit 0 (postgres 17.12.0.006, gotrue v2.199.0, postgrest v16.6); `npx supabase db reset` → migración `20261201120000_initial_schema.sql` + seed, exit 0; `npx supabase db lint --schema public --fail-on warning` → "No schema errors found"; `npm run test:db` → pgTAP 34 tests PASS; consultas a `pg_catalog` → 3 tablas RLS+FORCE, 12 políticas `authenticated`, 11 índices, grants solo `authenticated`/`postgres`; `npm run db:types` → idéntico; lint/format:check/typecheck → OK; `npm run test` → 7 archivos, 74 passed; `test:coverage` → exit 0 (0/0); `npm run test:integration` → 4 archivos, 110 passed (3 ejecuciones); prueba de mutación → 5 tests de seguridad fallan, restaurado; `test:e2e` → 2 passed; `build` → OK; D3 vía psql en transacciones deshechas → categoría usada 23503, suscripción con pagos 23503, borrado de usuario en cascada OK.
Notas: desviaciones justificadas: `config.jsonc` (formato de la CLI 3.5.0); `assertAllowedSupabaseTestTarget` como función aparte; checks extra (`subscriptions_next_billing_on_cycle`, `payments.amount <= 99999.99`), FORCE RLS, revoke a `service_role`; pgTAP (`test:db`); NO ACTION en FKs compuestas. Develop editó el bloque de Comandos de `CLAUDE.md` con autorización expresa del brief.

### 2026-12-01 · Etapa 2 · Tarea 2.1 · Testing · Iteración 1 · Rama `feature/02-database-security`
Resultado: PASS (3 hallazgos menores).
Comandos: verificaciones Git §2.1 → OK (`git log develop..main` muestra el merge autorizado `04cda6f`, `git diff develop main` vacío); `npm ci` → 0 vulnerabilidades; `npx supabase db reset` ×4 → exit 0; `db lint` → sin errores; `test:db` ×2 → 34 PASS; `pg_catalog` → RLS/FORCE, 12 políticas, sin privilegios para anon/service_role/PUBLIC, 11 índices, 26 constraints, 0 SECURITY DEFINER; casos límite D5 por psql → 25/25; seed → Ana 4/8/9, Bruno 4/5/4, login real; ataques directos a PostgREST → 48/48 bloqueados; `db:types` → idéntico; lint/format:check/typecheck → OK; `npm run test` → 74 passed, 0 failed; `test:coverage` → exit 0; `test:integration` suite de Develop ×2 sin reset → 110 passed, 0 failed; con el test de Testing ×2 → 133 passed, 0 failed (categories 19, payments 8, rls-security 37, subscriptions 46, testing-adversarial 23); mutación → 9 fallos detectados; `test:e2e` → 2 passed; `build` → OK; YAML de CI y simulación local del paso `.env.test.local` → OK; actionlint → NO EJECUTADO (no instalado); CI en GitHub → NO EJECUTADO (push no autorizado); búsqueda de secretos → OK; guardia contra producción → aborta en 7 casos.
Informe: docs/test-reports/etapa-02-database-security-iter-1.md
Notas: test añadido por Testing: `tests/integration/testing-adversarial.test.ts` (23 tests). Hallazgos: H1 usuarios de prueba acumulados en `auth.users` (datos de `public` sí se limpian); H2 la fila «Sin cambios en `main`» de TESTING_GUIDELINES §2.1 ya no es válida tras el merge `--no-ff` a `main`; H3 confirmación de la edición de `CLAUDE.md` (confirmada: autorizada en el brief). Verificación del Orchestrator: comparación de hashes → Testing solo añadió su test y su informe.

### 2026-12-01 · Etapa 2 · Tarea 2.2 · Develop · Iteración 1 · Rama `feature/02-database-security`
Resultado: LISTO PARA REVISIÓN.
Comandos: `npm ci` → 0 vulnerabilidades; lint/format:check/typecheck → exit 0; `npm run test` → 8 archivos, 95 passed; `test:coverage` → exit 0; `test:db` → 34 PASS; `db reset` + `test:integration` ×2 sin reset → 133 passed cada vez, conteos `auth.users`/categorías/suscripciones/pagos 2/8/13/13 antes y después (limpieza inicio 0, fin 8); pruebas de la limpieza (huérfana, cuentas ajenas, cascada, destino no local) → resultados esperados; `test:e2e` → 2 passed; `build` → OK.
Notas: H1 limpieza real de cuentas de prueba (`tests/integration/global-setup.ts`, `helpers/test-users-cleanup.ts`; patrón `shub-it-…@example.test`, solo destino local, vía `supabase db query` sin shell ni `--remote`, sin service_role); H2 regla «main sin cambios» = `git rev-parse main` igual al brief y `git diff develop main` vacío (TESTING_GUIDELINES §2.1 y `testing.md`).

### 2026-12-01 · Etapa 2 · Tarea 2.2 · Testing · Iteración 1 · Rama `feature/02-database-security`
Resultado: PASS (2 hallazgos menores).
Comandos: verificaciones Git con la nueva regla (`git rev-parse main` = `04cda6f`, `git diff develop main` vacío) → OK; `npm ci` → 0 vulnerabilidades; lint/format:check/typecheck → exit 0; `npm run test` → 9 archivos, 99 passed, 0 failed; `test:coverage` → exit 0; `db reset` → OK; `test:db` → 34/34 PASS; `test:integration` ×2 sin reset → 5 archivos, 133 passed, 0 failed cada vez; conteos → 2/8/13/13 en los tres momentos; 15 cuentas trampa → solo se borran las 4 del patrón (incluida una con inyección SQL en el email), se conservan seed y parecidas; `setup`/`teardown` reales con destino remoto ficticio → no se borra nada; CLI con variables de entorno de redirección → siempre «local stack»; `test:e2e` → 2 passed; `build` → OK; búsqueda de secretos → OK.
Informe: docs/test-reports/etapa-02-database-security-iter-2.md
Notas: test añadido por Testing: `tests/unit/integration-global-setup.test.ts` (4 tests). Menores pendientes: M1 el SQL borra cualquier `shub-it-*@example.test` (criterio algo más amplio que el patrón documentado, sin riesgo práctico); M2 la limpieza actúa sobre el stack local del proyecto sin comparar el puerto con `NEXT_PUBLIC_SUPABASE_URL`. Verificación del Orchestrator: comparación de hashes → Testing solo añadió su test y su informe.

### 2026-12-01 · Etapa 2 · Orchestrator · Cierre e integración
Resultado: tareas 2.1 y 2.2 en PASS; Quality Gates locales superados (lint, typecheck, format:check, test, test:coverage, test:db, test:integration, test:e2e, build ejecutados por Testing en la rama). Primer merge local `--no-ff` en `develop` (`a0e1608`) deshecho antes de publicarse para integrar mediante PR (ver entrada siguiente). `main` sin cambios (`04cda6f`).

### 2026-12-02 · Orchestrator · Integración de la etapa 2 mediante PR
Resultado: por decisión del usuario, las ramas se integran en `develop` mediante PR de GitHub ligado a una issue. El merge local no publicado `a0e1608` se deshizo (`git reset --hard origin/develop` en `develop` → `f88f238`; los commits siguen en `feature/02-database-security`).
Comandos: `git push -u origin feature/02-database-security` → OK; issues #2 (etapa 2) y #3 (menores M1/M2) creadas; PR #4 `feature/02-database-security` → `develop` (`Closes #2`); CI run 46868231879 → "Lint, typecheck, formato, unitarios y build" ✓, "Integración (Supabase local)" ✓ (migración desde cero, `db lint` sin errores, pgTAP 34/34 PASS, `test:integration` 5 archivos y 133 tests passed, limpieza de cuentas inicio 0 / fin 8, sin claves en el log), "E2E (Playwright)" ✓.
Notas: `ROADMAP.md` sin salvedad para la etapa 2. Pendiente menor: issue #3.

### 2026-12-02 · Orchestrator · Rama `fix/test-users-cleanup-pattern` (issue #3)
Comandos: `git switch -c fix/test-users-cleanup-pattern origin/develop` → OK (base `7492023`), a petición del usuario para resolver los menores M1/M2 de la issue #3.

### 2026-12-02 · Etapa 2 · Tarea 2.3 · Develop · Iteración 1 · Rama `fix/test-users-cleanup-pattern`
Resultado: LISTO PARA REVISIÓN (con conflicto previsto en 2 tests de Testing).
Comandos: `npm ci` → 0 vulnerabilidades; lint/typecheck/format:check → OK; `npm run test` → 137/139 (fallan 2 de `integration-global-setup.test.ts`, que suponían borrar sin comprobar el destino); `test:coverage` → mismo fallo; `test:db` → 34 PASS; `test:integration` → 133/133 (4 ejecuciones); tests nuevos contra el helper anterior → 34 fallan; 5 cuentas sonda → solo se borra la del patrón exacto; destino local en otro puerto → limpieza omitida con aviso; `test:e2e` → 2 passed; `build` → OK.
Notas: M1 patrón `^shub-it-[a-z0-9-]+\+[a-z0-9-]+@example\.test$` compartido por JS y SQL (constante); M2 comparación del `API_URL` de `supabase status -o json` con `NEXT_PUBLIC_SUPABASE_URL` antes de borrar; si no coincide o es indeterminado, no borra ni falla. Decisión del Orchestrator: el cambio de comportamiento es intencionado; Testing adapta sus 2 tests.

### 2026-12-02 · Etapa 2 · Tarea 2.3 · Testing · Iteración 1 · Rama `fix/test-users-cleanup-pattern`
Resultado: PASS (sin hallazgos).
Comandos: verificaciones Git (`git rev-parse main` = `04cda6f`) → OK; hash de `.env.test.local` → idéntico al inicio y al final; `npm ci` → 0 vulnerabilidades; lint/format:check/typecheck → exit 0; `npm run test` → 9 archivos, 141/141; `test:coverage` → 141/141, exit 0; `db reset` + `test:db` → 34 PASS; `test:integration` con 12 cuentas sonda → 133/133, solo se borra la exacta; con puerto 55321 → limpieza omitida con aviso (tests fallan por no haber API, esperado); con `localhost:54321` → 133/133 y limpieza; dos ejecuciones sin reset → 133/133, conteo final 2/8/13/13; `test:e2e` → 2 passed; `build` → OK; búsqueda de secretos en diff y logs → OK.
Informe: docs/test-reports/etapa-02-test-users-cleanup-iter-1.md
Notas: Testing actualizó `tests/unit/integration-global-setup.test.ts` (2 tests adaptados y 2 casos nuevos: puerto distinto y `status` con claves en la salida). Verificación del Orchestrator: comparación de hashes → Testing solo modificó su test y añadió su informe.

## Etapa 3 — Autenticación

### 2026-12-02 · Orchestrator · Preparación
Comandos: `git status` → limpio; `develop` = `origin/develop` = `781bcdf` (etapa 2 + issue #3); última CI de `develop` → success; `supabase status` → API, Mailpit y BD locales activos; migración, RLS y tipos presentes; issues abiertas → ninguna. Issue #6 «Etapa 3 — Autenticación» creada; `git switch -c feature/03-authentication develop` → OK. El Orchestrator actualizó `CLAUDE.md` y `docs/ROADMAP.md`: integración en `develop` mediante PR ligado a issue con CI en verde y merge commit; sin atribución a IA.
Notas: decisiones A1–A7 (confirmación de correo activada en el Supabase local con Mailpit; flujo `token_hash` + `/auth/confirm`; rutas privadas sin caché; cobertura de los módulos puros de auth; E2E obligatorio en CI con Supabase local; renovación verificada de forma real; documentación).

### 2026-12-02 · Etapa 3 · Tarea 3.1 · Develop · Iteración 1 · Rama `feature/03-authentication`
Resultado: LISTO PARA REVISIÓN.
Comandos: `npm ci` → 0 vulnerabilidades; `supabase stop/start` + `db reset` → OK; lint/format:check/typecheck → OK; `npm run test` → 14 archivos, 290/0; `test:coverage` → 100 % líneas (104/104); `test:db` → 34 PASS; `db lint` → sin errores; `db:types` → sin cambios de contenido; `test:integration` ×2 sin reset → 6 archivos, 155/0, conteos 2/8/13/13; `test:e2e` → 35/0/0 flaky (5 ejecuciones); `build` → OK; curl contra `next start` → redirecciones, `next` malicioso → `/dashboard`, `cache-control: private, no-store`, logout 303 y 403 con Origin ajeno; búsqueda de secretos y contraseñas/`token_hash` en logs e informe de Playwright → 0.
Notas: `proxy.ts` de Next 16 con `getUser()`; `requireUser` en layout y páginas privadas; logout como Route Handler POST con recarga completa (por `<Activity>` de Cache Components); lista blanca de `next`; plantillas de correo `token_hash`; dependencias `@base-ui/react` y `class-variance-authority` (estilo shadcn `base-nova`).

### 2026-12-02 · Etapa 3 · Tarea 3.1 · Testing · Iteración 1 · Rama `feature/03-authentication`
Resultado: FAIL (H1 bloqueante, H2 mayor, H3–H6 menores).
Comandos: verificaciones Git → OK; `npm ci` → 0 vulnerabilidades; lint/format:check/typecheck → OK; `npm run test` → 290/0 (342/0 con el test de Testing); `test:coverage` → 100 %; `test:db` → 34 PASS; `test:integration` ×2 → 155/0; `test:e2e` ×2 → 35/0/0 con 90 y 93 errores `Date.now()` en el log del servidor; con la regresión de Testing → 35 passed, 1 failed (H1); `build` → OK; bundle/HTML sin claves secretas; 29 variantes de open redirect, bypass del proxy, cookies manipuladas y CSRF de logout → bloqueados.
Informe: docs/test-reports/etapa-03-authentication-iter-1.md
Notas: H1 el registro revelaba emails existentes (`user_already_exists` y 429); H2 error `Date.now()` en cada render autenticado; H3 cookies sin `Secure`/`HttpOnly`; H4 `/reset-password` con cualquier sesión; H5 logout `scope: local`; H6 `NEXT_PUBLIC_SITE_URL` sin aviso en producción. Tests añadidos: `tests/e2e/testing-regressions.spec.ts`, `tests/unit/testing-auth-redirects.test.ts`. Verificación del Orchestrator: comparación de hashes → Testing solo añadió sus tests y su informe.

### 2026-12-02 · Etapa 3 · Tarea 3.1 · Develop · Iteración 2 · Rama `feature/03-authentication`
Resultado: LISTO PARA REVISIÓN.
Comandos: `npm ci` → 636 paquetes, 0 vulnerabilidades; `db reset` → OK; lint/format:check/typecheck → OK; `npm run test` → 17 archivos, 387/0; `test:coverage` → 100 % (146/146 statements, 119/119 líneas); `test:db` → 34 PASS; `test:integration` ×2 → 157/0, conteos 2/8/13/13; `test:e2e` ×2 → 36/0/0, log del servidor 0 errores; sin `await connection()` → 27 errores detectados, exit 1 (restaurado); `build` con y sin variables → OK; curl → cookie `Secure; SameSite=lax` con HTTPS, sin `Secure` con http.
Notas: H1 `getRegisterOutcome` con respuesta neutra; H2 `await connection()` en `createClient`; H3 `cookieOptions` comunes (`HttpOnly` incompatible con `createBrowserClient`, documentado); H4/H5 documentados en §4.8; H6 aviso en producción; comprobación automática del log del servidor E2E. Orchestrator verificó que los tests de Testing seguían intactos.

### 2026-12-02 · Etapa 3 · Tarea 3.1 · Testing · Iteración 2 · Rama `feature/03-authentication`
Resultado: PASS (4 hallazgos menores).
Comandos: verificaciones Git → OK; `npm ci` → 0 vulnerabilidades; `db reset` → OK; lint/format:check/typecheck → OK; `npm run test` → 17 archivos, 387/0; `test:coverage` → 100 % (statements 146/146, branches 119/119, functions 25/25, lines 119/119); `test:db` → 34 PASS; `test:integration` ×2 sin reset → 157/0, conteos 2/8/13/13; `test:e2e` ×3 → 36/0/0, 36/0/0 y 37/0/0 (con el test nuevo de Testing), log del servidor 0 errores; mutación sin `await connection()` → exit 1 con 94 errores (restaurado, `sha256sum -c` OK); `build` sin variables, con `NODE_ENV=test` y con HTTPS → OK; registro con 7 casos (nuevo, confirmado, pendiente, 429) → respuesta idéntica; cookies http/HTTPS, redirecciones, logout → correctos; YAML de CI → OK; actionlint → NO EJECUTADO (no instalado); CI en GitHub → pendiente del PR; secretos en diff, bundle y logs → 0.
Informe: docs/test-reports/etapa-03-authentication-iter-2.md
Notas: menores en issue #7: H7 canal de tiempo en el registro; H8 aviso de `NEXT_PUBLIC_SITE_URL` aparece 2 veces; H9 429 global sin rastro en el servidor; H10 error de limpieza oculto en el teardown E2E. Verificación del Orchestrator: comparación de hashes → Testing solo modificó su test de regresión y añadió su informe.

### 2026-12-02 · Etapa 3 · Orchestrator · Cierre
Resultado: tarea 3.1 en PASS; Quality Gates locales superados. `ROADMAP.md`: etapa 3 completada. Integración en `develop` mediante PR ligado a la issue #6 (ver entrada siguiente).

### 2026-12-02 · Orchestrator · Integración de la etapa 3 (PR #8)
Comandos: `git push -u origin feature/03-authentication` → OK; PR #8 → `develop` (`Closes #6`); el evento `pull_request` no creó ejecución (GitHub Actions en «partial outage» y luego «major outage» según githubstatus.com); cerrar/reabrir el PR → sin ejecución durante ~70 min; al recuperarse GitHub se procesaron los eventos: runs 46928566126 y 46930417672 sobre `c4af448` → success (quality ✓; integración con Supabase local ✓: pgTAP 34 PASS, limpieza 0/21; E2E con Supabase y Mailpit ✓: 37 passed, log del servidor 0 errores, 18 avisos esperados; 0 claves en los logs). `gh pr merge 8 --merge` → `3718b8a`; issue #6 cerrada a mano (el PR no va a la rama por defecto). Issue #7 creada con los menores H7–H10.

### 2026-12-02 · Orchestrator · `.env.local` del usuario y rama `fix/instant-navigation-private-pages` (issue #9)
Resultado: el usuario ejecutó `npm run dev` sin `.env.local` (las instrucciones de prueba manual del Orchestrator omitían ese paso; el README sí lo incluye) y apareció `MissingSupabaseEnvError`, el fallo explícito previsto. El Orchestrator creó `.env.local` (ignorado por git) con `API_URL` y `PUBLISHABLE_KEY` de `supabase status`; `next dev` lo recargó y `/` → 307 `/login`, `/login` → 200. Después el usuario reportó el overlay «Instant» de Next 16 en `/dashboard` (modo dev): issue #9 creada; `git switch -c fix/instant-navigation-private-pages origin/develop` → OK (base `3718b8a`).

### 2026-12-02 · Etapa 3 · Tarea 3.2 · Develop · Iteración 1 · Rama `fix/instant-navigation-private-pages`
Resultado: LISTO PARA REVISIÓN.
Comandos: `next dev` de diagnóstico → fallaban `/dashboard`, `/subscriptions`, `/categories`, `/payments` con sesión (carga directa y navegación por el sidebar); `npm ci` → NO EJECUTADO (reinstalaría `node_modules` con el `npm run dev` del usuario en marcha), `npm ci --dry-run` → up to date; lint → exit 0; format:check → OK; typecheck → OK; `npm run test` → 18 archivos, 398 passed; `test:coverage` → 100 % líneas; `test:db` → 34 PASS; `test:integration` → 157 passed; `build` → OK; `test:e2e` (puerto 3201) → 37 passed, log 0 errores; `npm run test:dev` sin arreglo → exit 1 (30 errores/insights), con arreglo → 2 passed, log 0 errores; YAML → OK; hash de `.env.local` sin cambios.
Notas: `export const instant = false` en cada página privada (las navegaciones entre páginas hermanas se validan por separado; `instant-navigation.md` «Opting out»); nueva comprobación `npm run test:dev` (Playwright contra `next dev` en 3100 con `distDir` propio) integrada en el job `e2e` de CI. El Orchestrator añadió `test:dev` a los comandos de `CLAUDE.md`.

### 2026-12-02 · Etapa 3 · Tarea 3.2 · Testing · Iteración 1 · Rama `fix/instant-navigation-private-pages`
Resultado: PASS (2 hallazgos menores, añadidos a la issue #7).
Comandos: verificaciones Git → OK; hashes de `.env.local` y `.env.test.local` → sin cambios; `npm ci --dry-run` → exit 0, lockfile sin cambios (`npm ci` real excluido por el Orchestrator; lo ejecuta la CI); lint/format:check/typecheck → exit 0; `npm run test` → 19 archivos, 404 passed; `test:coverage` → 100 %; `test:db` → 34 PASS; `test:integration` → 157 passed; `test:e2e` (puerto 3201) → 37 passed, log 0 errores; `test:dev` con arreglo → 2 passed, log 0 errores; sin la declaración en `subscriptions/page.tsx` → exit 1 (archivo restaurado, hash idéntico); árbol limpio tras `test:dev`; `build` → OK; `next start` (3202) + curl → privadas 307 sin sesión y 200 + no-store con sesión; YAML → OK.
Informe: docs/test-reports/etapa-03-instant-navigation-iter-1.md
Notas: Testing añadió `tests/unit/testing-instant-private-pages.test.ts` (6 tests) y una frase en TESTING_GUIDELINES §3 «Modo dev» (autorizada en el brief). Verificación del Orchestrator: comparación de hashes → Testing solo modificó rutas permitidas.

### 2026-12-02 · Orchestrator · Integración de `fix/instant-navigation-private-pages` (PR #10)
Comandos: `git push -u origin fix/instant-navigation-private-pages` → OK; PR #10 → `develop` (`Closes #9`); CI run 46949366529 sobre `4ebb4e9` → success (quality ✓; integración ✓; E2E ✓: 37 passed, log del servidor 0 errores; `test:dev` ✓: 2 passed, log de `next dev` 0 errores; 0 claves en los logs). `gh pr merge 10 --merge` → `680c41e`; issue #9 cerrada a mano. Hallazgos menores H11–H12 añadidos a la issue #7.

## Etapa 4 — Categorías

### 2026-12-02 · Orchestrator · Preparación
Comandos: `git status` → limpio; `develop` = `origin/develop` = `680c41e`; última CI de `develop` → success; Supabase local activo, `migration list` → 1 migración, `db lint` → sin errores; `npm run dev` del usuario en :3000 → 200. Issue #11 «Etapa 4 — Gestión de categorías» creada; `git switch -c feature/04-categories develop` → OK.
Notas: decisiones C1–C8 (paleta de 9 colores con Gris `#64748b` y hex personalizado, `#94a3b8` reservado; categorías predeterminadas con trigger `after insert on auth.users` y función SECURITY DEFINER en el esquema no expuesto `private`, excepción acotada a D9; conteo sin N+1; búsqueda en `?q=`; revalidación; resultado y errores de las Server Actions; tests con 10 predeterminadas por usuario; documentación). Restricciones del entorno del usuario: no tocar su `npm run dev` (:3000) ni su `.env.local`; `npm ci` real excluido (`node_modules` en uso).

### 2026-12-02 · Etapa 4 · Tarea 4.1 · Develop · Iteración 1 · Rama `feature/04-categories`
Resultado: LISTO PARA REVISIÓN.
Comandos: `npm ci --dry-run` → OK; `db reset` → 2 migraciones + seed, 2/20/13/13; `db lint --fail-on warning` → sin errores; `db:types` → sin diff; lint/format:check/typecheck → OK; `npm run test` → 25 archivos, 542/0; `test:coverage` → 100 %; `test:db` → 53 PASS; `test:integration` ×2 sin reset → 186/0, conteos 2/20/13/13; `test:e2e` (3201) → 57/0, 57/0, 54/3, 57/0, 57/0 (3 fallos por timeout de `loginAs`); `test:dev` → 3 passed; `build` → OK; log de Kong → una sola petición `categories?select=…subscriptions(count)` por listado; hash de `.env.local` sin cambios.
Notas: migración `20261202120000_default_categories.sql`; módulo `src/features/categories/`; componentes compartidos `validation.ts`, `form-alert.tsx`, `confirm-dialog.tsx`, `dialog.tsx`, `alert-dialog.tsx`; seed sin categorías (las crea el trigger).

### 2026-12-02 · Etapa 4 · Tarea 4.1 · Testing · Iteración 1 · Rama `feature/04-categories`
Resultado: FAIL (H1 bloqueante, H2 y H3 menores).
Comandos: verificaciones Git → OK; `npm ci --dry-run` → OK (lockfile sin cambios); `db reset` → 2/20/13/13; `db lint` → OK; `db:types` → sin diff; lint/format:check/typecheck → OK; `npm run test` → 542/0; `test:coverage` → 100 %; `test:db` → 53 PASS; `test:integration` ×2 → 195/0 (con 9 de Testing); `test:e2e` ×5 → 60/0 ×4 y 58/2 (`auth-session.spec.ts` en `toHaveURL(/dashboard$/)` tras 10 s); `test:dev` → 3 passed; `build` → OK; pg_catalog de la función SECURITY DEFINER, esquema `private` y RPC → sin EXECUTE/USAGE para roles de la API; acceso cruzado por REST y Server Actions → bloqueado; N+1 → no.
Informe: docs/test-reports/etapa-04-categories-iter-1.md
Notas: H1 E2E intermitente por carga; H2 contraseñas en `error-context.md` de artefactos de CI (viene de la etapa 3); H3 `id`/`created_at` editables por REST en filas propias. Tests añadidos: `tests/integration/testing-categories-adversarial.test.ts`, `tests/e2e/testing-categories.spec.ts`. Verificación del Orchestrator: comparación de hashes → Testing solo añadió sus tests y su informe.

### 2026-12-02 · Etapa 4 · Tarea 4.1 · Develop · Iteración 2 · Rama `feature/04-categories`
Resultado: LISTO PARA REVISIÓN.
Comandos: medición con instrumentación temporal (retirada) → login p50 2,6 s con 4 workers frente a 0,35 s con 2; retraso del bucle de eventos hasta 1 s por contención; `db reset` → 3 migraciones, 2/20/13/13; `db lint` → OK; lint/format:check/typecheck → OK; `npm run test` → 27 archivos, 557; `test:coverage` → 100 %; `test:db` → 60 PASS; `test:integration` ×2 → 201/201; `test:e2e` ×5 (2 workers) → 61/61 en 79–85 s, log 0 errores; fallo forzado temporal → 0 contraseñas en `playwright-report/` y `test-results/`; `test:dev` → 3 passed; `build` → OK.
Notas: H1 2 workers locales (`E2E_WORKERS`), plazo explícito de 20 s tras el login, `failOnFlakyTests` en CI; H2 reporter de ocultación de secretos y `trace: "off"`; H3 migración `20261202130000_categories_update_columns.sql` (UPDATE solo `name`, `color`). Fuera de los hallazgos: `src/lib/focus-wrap.ts` (ciclo síncrono de Tab en los diálogos) porque el test de foco de Testing fallaba de forma intermitente; el Orchestrator decidió mantener el arreglo en la app (mejora real de accesibilidad). Orchestrator verificó que los tests de Testing seguían intactos.

### 2026-12-02 · Etapa 4 · Tarea 4.1 · Testing · Iteración 2 · Rama `feature/04-categories`
Resultado: PASS (1 hallazgo menor y 1 nota).
Comandos: verificaciones Git → OK; `npm ci --dry-run` → OK; `db reset` → 3 migraciones, 2/20/13/13; `db lint` → OK; `db:types` → sin diff; lint/format:check/typecheck → OK; `npm run test` → 27 archivos, 557/0; `test:coverage` → 100 % (235/235, 179/179, 50/50, 196/196); `test:db` → 60/60; `test:integration` ×2 sin reset → 201/0, conteos 2/20/13/13; `test:e2e` ×5 (2 workers) → 61/61, 0 flaky, log 0 errores; ×2 con 4 workers → 61/61; con el test nuevo de Testing → 62/62; estrés del foco (repeat-each=15) → 30/30; `test:dev` → 3/3; `build` → OK; H2 con fallo forzado → 0 contraseñas en artefactos; `failOnFlakyTests` con CI=1 → exit 1; PATCH por REST de `id`/`user_id`/`created_at`/`updated_at` → 403/42501 y fila intacta; N+1 → no; secretos → ninguno; hashes del entorno del usuario → sin cambios.
Informe: docs/test-reports/etapa-04-categories-iter-2.md
Notas: H4 (INSERT sin privilegios de columna) → issue #12. Testing amplió `tests/e2e/testing-categories.spec.ts` (ciclo de Tab en los diálogos). Verificación del Orchestrator: comparación de hashes → Testing solo modificó su test y añadió su informe.

### 2026-12-02 · Etapa 4 · Orchestrator · Cierre
Resultado: tarea 4.1 en PASS; Quality Gates locales superados. `ROADMAP.md`: etapa 4 completada. Integración en `develop` mediante PR ligado a la issue #11.

### 2026-12-03 · Orchestrator · Integración de la etapa 4 (PR #13)
Comandos: issue #12 creada (H4: privilegios de columna en INSERT); `git push -u origin feature/04-categories` → OK; PR #13 → `develop` (`Closes #11`); CI run 47001226278 sobre `18a36f2` → success (quality ✓; integración ✓: pgTAP 60 PASS; E2E ✓: 62 passed, 0 flaky, log del servidor 0 errores, 18 avisos esperados; `test:dev` ✓: 3 passed, log de `next dev` 0 errores; 0 claves ni contraseñas `pw-…` en los logs). `gh pr merge 13 --merge` → `2900f40`; issue #11 cerrada a mano. CI de `develop` tras el merge (run 47001937894) → success.

## Hallazgos menores pendientes (issues #7 y #12)

### 2026-12-03 · Orchestrator · Preparación
Comandos: `git switch -c fix/pending-minor-findings origin/develop` → OK (base `2900f40`), a petición del usuario para resolver las issues abiertas #7 (H7–H12, autenticación y comprobaciones E2E/dev) y #12 (privilegios de columna en INSERT).

### 2026-12-03 · Orchestrator · Criterios de las etapas 5 y 6
Resultado: añadido a `docs/ROADMAP.md` (etapas 5 y 6) el criterio de privilegios de columna en `subscriptions` y `payments` (parte de la issue #12 que se aplica cuando existan esas funcionalidades).

### 2026-12-03 · Hallazgos menores · Tarea F.1 · Develop · Iteración 1 · Rama `fix/pending-minor-findings`
Resultado: LISTO PARA REVISIÓN (con dos dudas para el Orchestrator).
Comandos: `npm ci --dry-run` → OK; `db reset` → 4 migraciones, 2/20/13/13; `db lint --fail-on warning` → OK; `db:types` → sin diff; lint/typecheck/format:check → OK; `npm run test` → 28 archivos, 591 passed; `test:coverage` → 100 % (202/202 líneas); `test:db` → 60 PASS; `test:integration` ×2 → 205 passed / 1 failed (test de Testing que esperaba que un upsert con `id` se ignorara; con H4 se rechaza con 42501); `test:e2e` (3201) → 60/2 antes de `rebaseAuthLink` (los enlaces de correo apuntaban a :3000), después 6 ejecuciones seguidas 62 passed, log 0 errores; `test:dev` → 3 passed; `build` → OK; YAML → OK; hash de `.env.local` sin cambios; el `npm run dev` del usuario ya estaba parado (no se tocó).
Notas: H4 migración `20261203120000_categories_insert_columns.sql` (INSERT solo `user_id`, `name`, `color`); H7 riesgo residual en ARCHITECTURE §4.8; H8 texto precisado; H9 aviso con texto fijo y solo el `code`; H10 `runTeardownSteps` (AggregateError) en los teardowns E2E y dev; H11 condición `!cancelled()` del paso `test:dev`; H12 lista cerrada vacía de errores de consola. Decisiones del Orchestrator: el test de Testing se adapta (cambio intencionado y más estricto); se mantiene `rebaseAuthLink` (corrige que los E2E abrían enlaces de correo contra el dev del usuario en :3000).

### 2026-12-03 · Hallazgos menores · Tarea F.1 · Testing · Iteración 1 · Rama `fix/pending-minor-findings`
Resultado: PASS (1 hallazgo menor → issue #14).
Comandos: verificaciones Git → OK (`main` = `04cda6f`); hashes de `.env.local` y `.env.test.local` → sin cambios; `npm ci --dry-run` → OK, lockfile sin cambios; `db reset` → 2/20/13/13; `db lint` → OK; `db:types` → sin diff; lint/typecheck/format:check → OK; `npm run test` → 28 archivos, 591/0; `test:coverage` → 100 % (241/241, 188/188, 51/51, 202/202); `test:db` → 60 PASS; `test:integration` ×2 sin reset → 206/0 cada una, conteos 2/20/13/13; `test:e2e` ×3 (3201) → 62/0/0 flaky, log 0 errores, avisos H9 1/2/1; `test:dev` → 3 passed; `build` → OK; YAML → OK; H4 por REST → POST/upsert con `id`/fechas 42501 sin filas, POST normal 201; H10 forzado → AggregateError con ambos errores en los dos teardowns (archivos restaurados, sha256 idénticos); secretos → ninguno.
Informe: docs/test-reports/hallazgos-menores-issues-7-12-iter-1.md
Notas: Testing actualizó `tests/integration/testing-adversarial.test.ts` (upsert con `ignoreDuplicates` → 42501, relecturas intactas). Verificación del Orchestrator: comparación de hashes → Testing solo modificó su test y añadió su informe.

### 2026-12-03 · Orchestrator · Integración de `fix/pending-minor-findings` (PR #15)
Comandos: issue #14 creada (menor: valor por defecto de `E2E_BASE_URL` repetido en tres archivos de test); `git push -u origin fix/pending-minor-findings` → OK; PR #15 → `develop` (`Closes #7`, `Closes #12`); CI run 47069689316 sobre `d9d5859` → success (quality ✓; integración ✓: pgTAP PASS; E2E ✓: 62 passed, 0 flaky, log del servidor 0 errores, 14 avisos esperados incluido el aviso H9 `over_email_send_rate_limit` sin datos personales; `test:dev` ✓: 3 passed, log de `next dev` 0 errores; 0 claves ni contraseñas `pw-…` en los logs). `gh pr merge 15 --merge` → `7e5d048`; issues #7 y #12 cerradas a mano. Issues abiertas: #14 (menor).

### 2026-12-03 · Orchestrator · Rama `fix/e2e-base-url-constant` (issue #14)
Comandos: `git switch -c fix/e2e-base-url-constant origin/develop` → OK (base `006b39b`), a petición del usuario para resolver la issue #14. CI de `develop` tras el PR #16 → success.

### 2026-12-03 · Hallazgos menores · Tarea F.2 · Develop · Iteración 1 · Rama `fix/e2e-base-url-constant`
Resultado: LISTO PARA REVISIÓN.
Comandos: grep del valor por defecto → única definición en `tests/helpers/test-env.ts`; lint/typecheck/format:check → OK; `npm run test` → 29 archivos, 599 passed; `test:coverage` → exit 0; `test:integration` → 206 passed; `test:e2e` (3201) ×2 → 62 passed, log 0 errores; `test:dev` → 3 passed; `build` → OK; `db reset` → OK; hash de `.env.local` sin cambios.
Notas: `DEFAULT_E2E_BASE_URL`, `DEFAULT_E2E_PORT` y `resolveE2EBaseUrl()` en `tests/helpers/test-env.ts`, usados por `playwright.config.ts`, `tests/e2e/global-teardown.ts` y `tests/e2e/helpers/auth.ts`; `tests/e2e/web-server.mts` exige el puerto (Node no puede importar el helper TypeScript); test unitario nuevo.

### 2026-12-03 · Hallazgos menores · Tarea F.2 · Testing · Iteración 1 · Rama `fix/e2e-base-url-constant`
Resultado: PASS (3 hallazgos menores → issue #17).
Comandos: verificaciones Git → OK (`main` = `04cda6f`); `npm ci --dry-run` → OK; grep independiente → única definición; `node tests/e2e/web-server.mts` sin argumento → exit 1 con mensaje de uso; lint/format:check/typecheck → OK; `npm run test` → 30 archivos, 608/0; `test:coverage` → exit 0; `test:integration` → 206/0; `test:e2e` (3201) ×2 → 62/0, log 0 errores, puerto 3201; `test:dev` → 3 passed; `build` → OK; `db reset` → OK; secretos → ninguno; hash de `.env.local` sin cambios.
Informe: docs/test-reports/issue-14-e2e-base-url-iter-1.md
Notas: test añadido por Testing: `tests/unit/testing-e2e-base-url-single-source.test.ts` (9 tests). Testing dejó un momento dos archivos temporales fuera del repo (`C:\Repositorios\e2e1.tmp` y `/tmp/null`) y los borró; el Orchestrator confirmó que `e2e1.tmp` no existe. Verificación del Orchestrator: comparación de hashes → Testing solo añadió su test y su informe.

### 2026-12-03 · Orchestrator · Integración de `fix/e2e-base-url-constant` (PR #18)
Comandos: issue #17 creada (menores H1–H3 de la revisión de #14: puerto ausente en `E2E_BASE_URL` local, valor por defecto de `DEV_CHECK_PORT` repetido, redundancia en un test); `git push -u origin fix/e2e-base-url-constant` → OK; PR #18 → `develop` (`Closes #14`); CI run 47074710628 sobre `10477a0` → success (quality ✓; integración ✓; E2E ✓: 62 passed, log del servidor 0 errores, 14 avisos esperados; `test:dev` ✓: 3 passed, log de `next dev` 0 errores; 0 claves ni contraseñas en los logs). Esta entrada se añade a la rama antes del merge para que el registro quede completo; el merge del PR #18 (con su CI final) cierra la issue #14 a mano.

### 2026-12-03 · Orchestrator · Integración de `fix/e2e-base-url-constant` (PR #18, merge)
Comandos: CI run 47075482372 sobre `3ca169b` (con la entrada del log) → success; `gh pr merge 18 --merge` → `8accb81`; issue #14 cerrada a mano.

### 2026-12-03 · Orchestrator · Rama `fix/test-server-ports` (issue #17)
Comandos: `git switch -c fix/test-server-ports origin/develop` → OK (base `8accb81`), a petición del usuario para resolver la issue #17.

### 2026-12-03 · Hallazgos menores · Tarea F.3 · Develop · Iteración 1 · Rama `fix/test-server-ports`
Resultado: LISTO PARA REVISIÓN.
Comandos: grep → valores por defecto solo en `tests/helpers/test-env.ts` (`DEFAULT_E2E_BASE_URL`, `DEFAULT_DEV_CHECK_PORT`); `node tests/dev/dev-server.mts` sin argumento → uso y exit 1; `E2E_BASE_URL=http://localhost npx playwright test --list` → error claro, exit 1; con `:3201` → 62 tests; `DEV_CHECK_PORT=abc` → error claro; lint/typecheck/format:check → OK; `npm run test` → 31 archivos, 643 passed; `test:coverage` → exit 0; `test:integration` → 206 passed; `test:e2e` (3201) ×2 → 62 passed, log 0 errores; `test:dev` → 3 passed (puerto 3100); `build` → OK; `npm ci --dry-run` → OK; hash de `.env.local` sin cambios.
Notas: H1 `requireLocalE2EPort` (destino local sin puerto explícito → error al cargar la configuración); H2 `DEFAULT_DEV_CHECK_PORT` + `resolveDevCheckPort` y puerto obligatorio en `dev-server.mts`; H3 redundancia eliminada. Usó `it.skipIf` en 6 tests dependientes de `.env.test.local`.

### 2026-12-03 · Hallazgos menores · Tarea F.3 · Testing · Iteración 1 · Rama `fix/test-server-ports`
Resultado: PASS (1 hallazgo menor: los 6 `it.skipIf` incumplen TESTING_GUIDELINES §4 regla 3).
Comandos: verificaciones Git → OK; `npm ci --dry-run` → OK; grep → única definición de cada valor; comprobaciones de `--list` y `dev-server.mts` → error claro / exit 1; lint/format:check/typecheck → OK; `npm run test` → 32 archivos, 665/0/0; `test:coverage` → 100 %; `test:integration` → 206/0; `test:e2e` (3201) ×2 → 62/0, 0 flaky, log 0 errores, 14 avisos esperados; `test:dev` → 3/0; `build` → OK; secretos → ninguno.
Informe: docs/test-reports/issue-17-test-server-ports-iter-1.md
Notas: test añadido por Testing: `tests/unit/testing-test-server-ports.test.ts` (22 tests). Decisión del Orchestrator: corregir el hallazgo en la misma rama (iteración 2) en lugar de abrir otra issue. Verificación del Orchestrator: comparación de hashes → Testing solo añadió su test y su informe.

### 2026-12-03 · Hallazgos menores · Tarea F.3 · Develop · Iteración 2 · Rama `fix/test-server-ports`
Resultado: LISTO PARA REVISIÓN.
Comandos: grep de skip/only/skipIf/runIf/todo en `tests/` → ninguno (solo un comentario); con `E2E_BASE_URL` y `DEV_CHECK_PORT` en el proceso → 65 tests de los 3 archivos sin omitidos; con una copia aislada de `.env.test.local` en el scratchpad (borrada) → 665 tests sin omitidos; lint/typecheck/format:check → OK; `npm run test` → 32 archivos, 665/0/0; `test:coverage` → 100 %; hash de `.env.local` sin cambios.
Notas: los 6 tests aíslan la carga de la configuración con `vi.doMock` sobre `loadTestEnvFile`.

### 2026-12-03 · Hallazgos menores · Tarea F.3 · Testing · Iteración 2 · Rama `fix/test-server-ports`
Resultado: PASS (sin hallazgos).
Comandos: verificaciones Git → OK; `npm ci --dry-run` → OK; grep de skip/only → 0 usos; lint/format:check/typecheck → OK; `npm run test` → 32 archivos, 665/0/0; `test:coverage` → 100 %; variables en el proceso → 65/0 omitidos; copia aislada con `.env.test.local` sintético → 665/0 omitidos; `test:integration` → 206/0; `test:e2e` (3201) → 62/0/0 flaky, log 0 errores; `test:dev` → 3/0; `build` → OK; secretos → ninguno.
Informe: docs/test-reports/issue-17-test-server-ports-iter-2.md
Notas: Testing reescribió el comentario de cabecera de su test. Verificación del Orchestrator: comparación de hashes → Testing solo modificó su test y añadió su informe.

### 2026-12-03 · Orchestrator · Integración de `fix/test-server-ports` (PR #19)
Comandos: `git push -u origin fix/test-server-ports` → OK; PR #19 → `develop` (`Closes #17`); CI run 47085965846 sobre `a08145b` → success (quality ✓; integración ✓; E2E ✓: 62 passed, log del servidor 0 errores, 20 avisos esperados; `test:dev` ✓: 3 passed, log de `next dev` 0 errores; 0 claves ni contraseñas en los logs). Esta entrada se añade a la rama antes del merge; el merge del PR #19 cierra la issue #17 a mano. Tras el merge no quedan issues abiertas.

### 2026-12-03 · Orchestrator · Integración de `fix/test-server-ports` (PR #19, merge)
Comandos: CI run sobre `db41fe5` (con la entrada del log) → success; `gh pr merge 19 --merge` → `ee9dc09`; issue #17 cerrada a mano. Sin issues ni PRs abiertos.

### 2026-12-03 · Orchestrator · Etapa 5 — preparación
Comandos: `git status` → limpio; `git fetch` → `develop` = `origin/develop` = `ee9dc09` (etapa 4 y fixes #14/#17 integrados); `gh issue list`/`gh pr list` → ninguno abierto; issue #20 «Etapa 5: gestión de suscripciones» creada; `git switch -c feature/05-subscriptions develop` → OK.
Notas (decisiones del Orchestrator ante diferencias entre el prompt de la etapa y la documentación aprobada): (1) categoría obligatoria en el formulario con «Sin categoría» (null) como opción explícita (D2, RN-11); (2) próxima renovación estrictamente posterior al inicio y en el calendario de la periodicidad (check D5), propuesta automática ≥ hoy y corregible; (3) ancla = día de `start_date`, calculada en servidor; recálculo visible al cambiar inicio o periodicidad; (4) el listado no avanza fechas vencidas (sustituye a ARCHITECTURE §5); (5) indicadores Vencida/Hoy/Próxima (mañana..hoy+7)/Futura; cobertura con el umbral del proyecto (90 %), más estricto que el 80 % del prompt; búsqueda sin mayúsculas ni acentos (RF-06.1).

### 2026-12-03 · Tarea 5.1 · Develop · Iteración 1 · Rama `feature/05-subscriptions`
Resultado: LISTO PARA REVISIÓN.
Comandos: lint/typecheck/format:check → OK; `npm run test` → 39 archivos, 983 passed; `test:coverage` → 983 passed, 100 % líneas (99,81 % sentencias); `db reset` → OK; `db lint --schema public --fail-on warning` → sin errores; `test:db` → 2 archivos, 80 tests, PASS; `db:types` + `git diff --exit-code` → exit 0; `test:integration` → 9 archivos, 248 passed; `test:dev` → 1.ª ejecución 1 fallo en su nuevo recorrido (filtro `status=active` ocultaba la suscripción pausada), corregido → 4 passed, 0 errores/insights; `test:e2e` (3201) → 1.ª ejecución 78 passed / 1 failed (`auth-protection.spec.ts:45` esperaba el placeholder), corregido → 79 passed, log 0 errores; `build` → OK.
Notas: migración `20261204120000_subscriptions_columns.sql` (privilegios de columna, issue #12); dominio `src/lib/domain/{dates,money,billing}.ts`; módulo `src/features/subscriptions/`; detalle `/subscriptions/[id]` (id ajena → HTTP 200 + `noindex` + «Suscripción no encontrada», §11.8); componentes shadcn `native-select`, `textarea`, `badge`; ajustes de tests de etapa 2 (`currency`/`updated_at` → 42501) y etapa 3 (placeholder).

### 2026-12-03 · Tarea 5.1 · Testing · Iteración 1 · Rama `feature/05-subscriptions`
Resultado: FAIL (H1 mayor: seed «Periódico digital» con renovación = inicio, no editable; H2 mayor: el estado cambiaba desde el formulario de edición sin confirmación ni elección de fecha vencida; H3 menor: comentarios «404»; H4 menor: falta `h2` del listado).
Comandos: verificaciones Git → OK (`main` = `04cda6f`); secretos → ninguno; lint/typecheck/format:check → OK; `npm run test` → 39 archivos, 983 passed; `test:coverage` → 100 % líneas; `db reset`/`db lint` → OK; `test:db` → 80 PASS; `db:types` → sin diferencias; `test:integration` → 248 passed; `test:e2e` (3201) → 79 passed, log 0 errores; `test:dev` → 4 passed; `build` → OK; con sus regresiones: unitarios 1042 passed / 2 failed (H1), `testing-subscriptions.spec.ts` 2 passed / 1 failed (H2).
Informe: docs/test-reports/etapa-05-suscripciones-iter-1.md
Notas: tests añadidos por Testing: `tests/unit/testing-subscriptions-domain.test.ts` (58, referencia de fuerza bruta del calendario 2027–2028), `tests/unit/testing-seed-subscriptions.test.ts`, `tests/e2e/testing-subscriptions.spec.ts` (3). Testing considera aceptable el HTTP 200 del detalle ajeno (sin fuga en HTML ni payload RSC). Decisión del Orchestrator para H2: opción (b), el estado sigue editable y su cambio pide la misma confirmación. Los cambios de documentación de Develop estaban autorizados en el brief. Verificación del Orchestrator: comparación de hashes → Testing solo añadió sus 3 tests y su informe.

### 2026-12-03 · Tarea 5.1 · Develop · Iteración 2 · Rama `feature/05-subscriptions`
Resultado: LISTO PARA REVISIÓN.
Comandos: lint/typecheck/format:check → OK; `npm run test` → 41 archivos, 1044 passed; `test:coverage` → 100 % líneas; `db reset`/`db lint` → OK; `test:db` → 80 PASS; `db:types` → exit 0; `test:integration` → 248 passed; `test:e2e` (3201) → 83 passed, log 0 errores; `test:dev` → 4 passed, 0 errores/insights; `build` → OK.
Notas: H1 seed → 2027-12-20; H2 `StatusChangeDialog` en modo solo confirmación (`onConfirmChoice`) desde el formulario de edición; H3 comentarios; H4 `h2` `sr-only`; nuevo E2E propio del cambio de estado en edición; ARCHITECTURE §11.5 y TESTING_GUIDELINES §3 actualizados.

### 2026-12-03 · Tarea 5.1 · Testing · Iteración 2 · Rama `feature/05-subscriptions`
Resultado: PASS (sin hallazgos nuevos).
Comandos: verificaciones Git → OK (`main` = `04cda6f`); secretos → 0; lint/typecheck/format:check → OK; `npm run test` → 41 archivos, 1044 passed; `test:coverage` → 100 % líneas (465/465); `db reset`/`db lint` → OK; `test:db` → 80 PASS; `db:types` → exit 0; `test:integration` → 9 archivos, 248 passed; `test:e2e` (3201) → 86 passed, log 0 errores; `test:dev` → 4 passed, 0 errores/insights; `build` → OK.
Informe: docs/test-reports/etapa-05-suscripciones-iter-2.md
Notas: Testing añadió 3 E2E a `tests/e2e/testing-subscriptions.spec.ts` (Escape en la confirmación, cancelar desde la edición, edición sin cambio de estado). Verificación del Orchestrator: comparación de hashes → Testing solo modificó su spec y añadió su informe.

### 2026-12-03 · Orchestrator · Integración de `feature/05-subscriptions` (PR #21)
Comandos: verificación de rutas de Testing (hashes) → OK; `git diff --cached` → sin secretos ni `.env*` (solo menciones documentales de `service_role` y el valor ficticio preexistente); commit `4b06c3c` «feat: gestión de suscripciones (etapa 5)» (`Closes #20`); `git push -u origin feature/05-subscriptions` → OK; PR #21 → `develop`; CI run 47133117788 sobre `4b06c3c` → success (quality ✓; integración ✓ con pgTAP PASS; E2E ✓: 86 passed, log del servidor 0 errores, 14 avisos esperados; `test:dev` ✓: 4 passed, log de `next dev` 0 errores/insights; 0 claves ni contraseñas en los logs). Esta entrada se añade a la rama antes del merge; el merge del PR #21 cierra la issue #20 a mano. `main` sigue en `04cda6f`.

### 2026-12-03 · Orchestrator · Integración de `feature/05-subscriptions` (PR #21, merge)
Comandos: CI run 47134289011 sobre `3a43759` (con la entrada del log) → success; `gh pr merge 21 --merge` → `102c87e`; issue #20 cerrada a mano. Sin issues ni PRs abiertos; `main` = `04cda6f`.

### 2026-12-03 · Orchestrator · Etapa 6 — preparación
Comandos: `git status` → limpio; `git fetch` → `develop` = `origin/develop` = `102c87e` (etapa 5 integrada); `gh issue list`/`gh pr list` → ninguno abierto; revisión de `payments` (migración inicial: `grant select, insert, update, delete` a `authenticated`, 4 políticas RLS, `unique (subscription_id, billing_period)`, checks de importe y notas); issue #22 «Etapa 6: gestión e historial de pagos» creada; `git switch -c feature/06-payments develop` → OK.
Notas (decisiones del Orchestrator): (1) la escritura de pagos pasa solo por la función `public.register_subscription_payment` (`SECURITY DEFINER`, `search_path` vacío, `EXECUTE` solo para `authenticated`; segunda excepción a D9, justificada porque con `SECURITY INVOKER` el usuario necesitaría `INSERT` directo en `payments` y podría registrar pagos sin avanzar la renovación); `authenticated` queda solo con `SELECT` en `payments`; (2) sin edición ni eliminación de pagos en el MVP: sustituye a RF-04.4 y al criterio «Eliminar pago con confirmación» del ROADMAP; una suscripción con pagos solo puede cancelarse; (3) los tests que insertaban pagos directamente pasan a usar la RPC (los de Testing los adapta Testing).

### 2026-12-03 · Tarea 6.1 · Develop · Iteración 1 · Rama `feature/06-payments`
Resultado: LISTO PARA REVISIÓN.
Comandos: lint/typecheck/format:check → OK; `npm run test` → 46 archivos, 1183 passed; `test:coverage` → 100 % líneas; `db reset` → OK; `db lint --schema public --fail-on warning` → sin errores (también `private`); `test:db` → 3 archivos, 111 tests, PASS; `db:types` ×2 → idénticos; `test:integration` → 297: 274 passed / 23 failed (todos en `testing-adversarial.test.ts` de Testing, cuyo `beforeEach` borraba pagos, ahora 42501 por D18); `test:e2e` (3201) → 101 passed, log 0 errores; `test:dev` → 5 passed; `build` → OK.
Notas: migración `20261205120000_register_subscription_payment.sql` (`private.add_billing_period` y `public.register_subscription_payment`, `SECURITY DEFINER`, D17; `payments` solo `SELECT` para `authenticated`, D18); pgTAP `payments_register.test.sql` (31, con rollback por trigger temporal); dominio `payments.ts` y `nextBillingDateAfter`; módulo `src/features/payments/`; `/payments`, `/payments/[id]`, historial en `/subscriptions/[id]`; fixture de paridad `tests/fixtures/renewal-parity.ts`; tests de concurrencia (4 clientes × 5 rondas). Incidencia: `git add -N .` accidental, deshecho con `git restore --staged` sin tocar el árbol (comprobado por el Orchestrator: nada en stage).

### 2026-12-03 · Tarea 6.1 · Testing · Iteración 1 · Rama `feature/06-payments`
Resultado: FAIL (H1 mayor: `/payments` y su resumen truncados a 1000 pagos por `max_rows`; menores: H2 avisos de `notFound()` en `next dev`, preexistente; H3 criterios del ROADMAP desfasados; H4 cambios de Develop en TESTING_GUIDELINES; H5 recorte de notas distinto entre BD y Zod; H6 «hoy» del diálogo desde el reloj del navegador).
Comandos: verificaciones Git → OK (`main` = `04cda6f`); secretos → ninguno; `db reset`/`db lint` → OK; `test:db` → 111 PASS; `db:types` ×2 → idénticos; lint/typecheck/format:check → OK; `npm run test` → 47 archivos, 1214 passed; `test:coverage` → 100 % líneas; `test:integration` con su archivo adaptado → 297/297; final → 332 passed / 1 failed (regresión de H1); `test:e2e` (3201) → 105 passed, log 0 errores; `test:dev` → 5 passed; `build` → OK.
Informe: docs/test-reports/etapa-06-pagos-iter-1.md
Notas: Testing adaptó `testing-adversarial.test.ts` y añadió `testing-payments-adversarial.test.ts` (33: entradas hostiles, D18, concurrencia 8 sesiones × 6 rondas, carrera con pausa, paridad por fuerza bruta con >8.000 combinaciones sin discrepancias), `testing-payments-history-limit.test.ts` (3), `tests/unit/testing-payments-domain.test.ts` (31) y `tests/e2e/testing-payments.spec.ts` (4). Decisiones del Orchestrator: H2 → issue #23; H3 → ROADMAP actualizado por el Orchestrator; H4 aceptado (autorizado en el brief); H1, H5 y H6 → Develop. Verificación del Orchestrator: comparación de hashes → Testing solo modificó su archivo y añadió sus tests y su informe.

### 2026-12-03 · Tarea 6.1 · Develop · Iteración 2 · Rama `feature/06-payments`
Resultado: LISTO PARA REVISIÓN (tras reanudarse por el límite de uso de la sesión; al retomarla no había ninguna corrección aplicada).
Comandos: lint/typecheck/format:check → OK; `npm run test` → 48 archivos, 1226 passed; `test:coverage` → 100 % líneas; `db reset`/`db lint` → OK; `test:db` → 111 PASS; `db:types` ×2 → idénticos; `test:integration` → 14 archivos, 335 passed (incluidos los de Testing sin modificar); `test:e2e` (3201) → 106 passed, log 0 errores; `test:dev` → 5 passed; `build` → OK.
Notas: H1 `src/lib/supabase/fetch-all.ts` (`fetchAllRows` con `count: "exact"` y `.range()`), aplicado a pagos y también a los listados de suscripciones y categorías, que tenían el mismo límite; H5 recorte de notas en la migración alineado con `trim()` de JS; H6 `today` del servidor en los tres puntos de entrada del diálogo.

### 2026-12-03 · Tarea 6.1 · Testing · Iteración 2 · Rama `feature/06-payments`
Resultado: PASS (1 hallazgo menor nuevo, H7: `fetchAllRows` puede duplicar u omitir filas si hay escrituras entre páginas → issue #24).
Comandos: verificaciones Git → OK (`main` = `04cda6f`); secretos → ninguno; `db reset`/`db lint` → OK; `test:db` → 111 PASS; `db:types` ×2 → idénticos; lint/typecheck/format:check → OK; `npm run test` → 48 archivos, 1226 passed; `test:coverage` → 100 % líneas; `test:integration` → 14 archivos, 335/335; `test:e2e` (3201) → 106 passed, log 0 errores; `test:dev` → 5 passed; `build` → OK.
Informe: docs/test-reports/etapa-06-pagos-iter-2.md
Notas: Testing usó una sonda temporal (`testing-fetch-all-probe.test.ts`) y la borró. Verificación del Orchestrator: comparación de hashes → Testing solo añadió su informe.

### 2026-12-03 · Orchestrator · Integración de `feature/06-payments` (PR #25)
Comandos: issues #23 (avisos de `notFound()` en `next dev`, H2) y #24 (paginación de `fetchAllRows` ante escrituras concurrentes, H7) creadas; ROADMAP etapa 6 actualizado (criterios según D17/D18 y estado «Completada»); verificación de rutas de Testing (hashes) → OK; `git diff --cached` → sin secretos ni `.env*`; commit `37da95e` «feat: registro e historial de pagos (etapa 6)» (`Closes #22`); `git push -u origin feature/06-payments` → OK; PR #25 → `develop`; CI run 47225563753 sobre `37da95e` → success (quality ✓; integración ✓ con pgTAP PASS; E2E ✓: 106 passed, log del servidor 0 errores, 20 avisos esperados; `test:dev` ✓: 5 passed, log de `next dev` 0 errores/insights; 0 claves ni contraseñas en los logs). Esta entrada se añade a la rama antes del merge; el merge del PR #25 cierra la issue #22 a mano. `main` sigue en `04cda6f`.

### 2026-12-04 · Orchestrator · Integración de `feature/06-payments` (PR #25, merge)
Comandos: CI run 47226546153 sobre `50455a0` (con la entrada del log) → success; `gh pr merge 25 --merge` → `2c90832`; issue #22 cerrada a mano. Abiertas: #23 y #24 (menores); `main` = `04cda6f`.

### 2026-12-04 · Orchestrator · Rama `fix/dev-notfound-and-pagination` (issues #23 y #24)
Comandos: `git switch -c fix/dev-notfound-and-pagination develop` → OK (base `2c90832`), a petición del usuario para resolver #23 y #24. Ambas se tratan en una sola rama y un solo PR porque son menores e independientes (tareas F.4 y F.5).

### 2026-12-04 · Hallazgos menores · Tareas F.4 y F.5 · Develop · Iteración 1 · Rama `fix/dev-notfound-and-pagination`
Resultado: LISTO PARA REVISIÓN.
Comandos: lint/typecheck/format:check → OK; `npm run test` → 48 archivos, 1254 passed; `test:coverage` → exit 0 (`fetch-all.ts` 100 % líneas); `test:integration` → 15 archivos, 341 passed; `test:e2e` (3201) → 106 passed, log 0 errores; `DEV_CHECK_PORT=3150 npm run test:dev` → 6 passed, log 0 errores/insights; `build` → OK.
Notas: #23 — dos causas: (a) aviso «Encountered a script tag…» del script de `next-themes` cuando Next pinta en el cliente el documento de error de dev (`createRoot`), corregido con `scriptProps={{ type: "text/plain" }}` solo en el cliente (`theme-provider.tsx`; refs. next-themes #385/#397); (b) el «Failed to load resource 404» es el estado HTTP del propio documento not-found en `next dev`, tratado como excepción acotada; páginas not-found añadidas al recorrido de `test:dev`. #24 — `fetchAllRows` pasa a keyset (`keysetFilter`) con deduplicación por `id`, en pagos, suscripciones y categorías; test de integración que reproduce el duplicado con `.range()` y lo descarta con keyset.

### 2026-12-04 · Hallazgos menores · Tareas F.4 y F.5 · Testing · Iteración 1 · Rama `fix/dev-notfound-and-pagination`
Resultado: PASS (menores: H1 el 404 global no se recorría en `test:dev`; H2 la excepción del 404 del documento era global; H3 `count: "exact"` en cada página, sin acción; H4 cambios de Develop en TESTING_GUIDELINES, aceptado).
Comandos: verificaciones Git → OK (`main` = `04cda6f`); secretos → ninguno; lint/typecheck/format:check → OK; `npm run test` → 1254 passed; `test:coverage` → OK; `db reset` → OK; `test:db` → 111 PASS; `test:integration` → 16 archivos, 347 passed; `test:e2e` (3201) → 111 passed, log 0 errores; `test:dev` (3100) → 6 passed, 0 errores/insights; `build` → OK.
Informe: docs/test-reports/issues-23-24-iter-1.md
Notas: tests añadidos por Testing: `tests/integration/testing-fetch-all-keyset-adversarial.test.ts` (6, 15 nombres hostiles contra el filtro keyset) y `tests/e2e/testing-theme-script.spec.ts` (5, script del tema ejecutable en SSR y sin parpadeo con JS bloqueado); comentario actualizado en `testing-payments.spec.ts`. Decisión del Orchestrator: corregir H1 y H2 en una iteración 2 para cerrar #23 sin huecos. Verificación del Orchestrator: comparación de hashes → Testing solo modificó sus archivos y añadió su informe.

### 2026-12-04 · Hallazgos menores · Tareas F.4 y F.5 · Develop · Iteración 2 · Rama `fix/dev-notfound-and-pagination`
Resultado: LISTO PARA REVISIÓN.
Comandos: lint/typecheck/format:check → OK; `npm run test` → 1257 passed; `test:coverage` → exit 0; `test:integration` → 16 archivos, 347 passed; `test:e2e` (3201) → 111 passed, log 0 errores; `test:dev` (3100) → 8 passed, 0 errores/insights; `build` → OK.
Notas: H1 — recorrido del 404 global en carga directa (`/ruta-que-no-existe` con y sin sesión, `/subscriptions/x/y`; HTTP 404, «404» y `noindex`); la navegación cliente queda fuera (su carga `?_rsc=` también da 404 y no se excusa; documentado en §11.8). H2 — `EXPECTED_BROWSER_CONSOLE_ERRORS` vuelve a estar vacía; `notFoundDocumentError(url)` por URL exacta, activada solo con `expectNotFoundDocument` del fixture `consoleWatch` en los tests not-found; test estricto que demuestra que sin ella el 404 cuenta como fallo.

### 2026-12-04 · Hallazgos menores · Tareas F.4 y F.5 · Testing · Iteración 2 · Rama `fix/dev-notfound-and-pagination`
Resultado: PASS (menores sin acción: H5 omisión aceptable de la navegación cliente al 404 global; H6 las excepciones de `expectNotFoundDocument` se acumulan dentro de un mismo test, riesgo mínimo).
Comandos: verificaciones Git → OK (`main` = `04cda6f`); secretos → ninguno; lint/typecheck/format:check → OK; `npm run test` → 1257 passed; `test:coverage` → 99,86 % líneas; `db reset` → OK; `test:db` → 111 PASS; `test:integration` → 347 passed; `test:e2e` (3201) → 111 passed, log 0 errores; `test:dev` (3100) → 8 passed, 0 errores/insights; `build` → OK.
Informe: docs/test-reports/issues-23-24-iter-2.md
Notas: verificación del Orchestrator: comparación de hashes → Testing solo añadió su informe.

### 2026-12-04 · Orchestrator · Integración de `fix/dev-notfound-and-pagination` (PR #26)
Comandos: verificación de rutas de Testing (hashes) → OK; `git diff --cached` → sin secretos ni `.env*`; ROADMAP: #23 y #24 marcados como resueltos; commit `17c65ef` (`Closes #23`, `Closes #24`); `git push -u origin fix/dev-notfound-and-pagination` → OK; PR #26 → `develop`; CI run 47309531048 sobre `17c65ef`, intento 1 → failure solo en `integration` por infraestructura del runner (`supabase start`: «failed to bind host port 0.0.0.0:54324/tcp: address already in use» al arrancar Mailpit; ningún test llegó a ejecutarse); quality ✓; E2E ✓: 111 passed, log del servidor 0 errores, 17 avisos esperados; `test:dev` ✓: 8 passed, log de `next dev` 0 errores/insights; 0 claves ni contraseñas en los logs. `gh run rerun 47309531048 --failed` → intento 2 → success (integración ✓ con pgTAP PASS). Esta entrada se añade a la rama antes del merge; el merge del PR #26 cierra #23 y #24 a mano.

### 2026-12-04 · Orchestrator · Integración de `fix/dev-notfound-and-pagination` (PR #26, merge)
Comandos: CI run 47310953474 sobre `65281ce` (con la entrada del log) → success; `gh pr merge 26 --merge` → `9505fa7`; issues #23 y #24 cerradas a mano. Sin issues ni PRs abiertos; `main` = `04cda6f`.

### 2026-12-04 · Orchestrator · Etapa 7 — preparación
Comandos: `git status` → limpio; `git fetch` → `develop` = `origin/develop` = `9505fa7` (etapa 6 y fixes #23/#24 integrados); `gh issue list`/`gh pr list` → ninguno abierto; revisión de revalidaciones: `payments/actions.ts` ya revalida `/dashboard`, `subscriptions/actions.ts` y `categories/actions.ts` no (a corregir en la etapa); issue #27 «Etapa 7: dashboard y estadísticas» creada; `git switch -c feature/07-dashboard develop` → OK.
Notas (decisiones del Orchestrator): agregaciones en TypeScript puro sobre las consultas existentes (sin RPC, vistas ni tablas nuevas: el volumen es personal y `fetchAllRows` garantiza que no se omiten filas); pagos del dashboard limitados al rango necesario (12 meses naturales, que incluyen el año en curso) y una consulta aparte con `limit 5` para los últimos pagos; el selector 6/12 meses es estado de cliente y no altera los indicadores; «próximas renovaciones» = activas con `next_billing_date` entre hoy y hoy+30 (ambos incluidos, RF-05.4) usando solo la fecha pendiente registrada; «vencidas» = activas con `next_billing_date` < hoy.

### 2026-12-04 · Etapa 7 · Tarea 7.1 · Develop · Iteración 1 · Rama `feature/07-dashboard`
Resultado: LISTO PARA REVISIÓN.
Comandos: lint/typecheck/format:check → OK; `npm run test` → 1325 passed; `test:coverage` → 100 % líneas; `db reset` → OK; `test:db` → 111 PASS; `test:integration` → 364 passed; `test:e2e` (3201) → 123 passed, log 0 errores; `test:dev` (3100) → 9 passed, 0 errores/insights; `build` → OK.
Notas: dominio puro `src/lib/domain/dashboard.ts` (resumen, gasto por categoría, serie mensual de pagos, próximas, vencidas, distribución por estado, últimos pagos, `formatPercent`); `src/features/dashboard/` (modelo, 4 consultas en paralelo, componentes con dona y barras Recharts más tablas accesibles, skeleton y error con reintento); `revalidatePath("/dashboard")` añadido en acciones de suscripciones y categorías; ARCHITECTURE §13, notas RF-05 y TESTING_GUIDELINES actualizados.

### 2026-12-04 · Etapa 7 · Tarea 7.1 · Testing · Iteración 1 · Rama `feature/07-dashboard`
Resultado: FAIL (H1 mayor: `latestPayments` desempataba `created_at` con `Date.parse`, truncando a milisegundos frente a los microsegundos de la BD; H2 menor: faltaba la columna «Anual» en la tabla por categoría (RF-05.5, ARCHITECTURE §13.6); H3 menor: edición de TESTING_GUIDELINES por Develop, aceptada).
Comandos: verificaciones Git → OK (`main` = `04cda6f`); secretos → ninguno; lint/typecheck/format:check → OK; `npm run test` → 1325 passed con la entrega de Develop, 1536/1537 con la regresión H1 de Testing; `test:coverage` → 100 % líneas; `db reset` → OK; `test:db` → 111 PASS; `test:integration` → 364 passed; `test:e2e` (3201) → 131 passed, log 0 errores; `test:dev` (3100) → 9 passed; `build` → OK.
Informe: docs/test-reports/etapa-07-dashboard-iter-1.md
Notas: tests añadidos `tests/unit/testing-dashboard-domain.test.ts` (referencia independiente con 200 escenarios, límites de Madrid, ventanas 30/31 días, seed de Ana) y `tests/e2e/testing-dashboard.spec.ts` (revalidación, conflicto de pago, `<Activity>`, responsive, tema oscuro, selector por teclado). Decisión del Orchestrator: añadir la columna «Anual» (H2). Verificación del Orchestrator: comparación de hashes → Testing solo añadió sus 3 archivos.

### 2026-12-04 · Etapa 7 · Tarea 7.1 · Develop · Iteración 2 · Rama `feature/07-dashboard`
Resultado: LISTO PARA REVISIÓN.
Comandos: lint/typecheck/format:check → OK; `npm run test` → 1537 passed (incluida la regresión H1 sin modificar); `test:coverage` → 100 % líneas; `test:integration` → 364 passed; `test:e2e` (3201) → 131 passed, log 0 errores; `test:dev` → 9 passed, 0 errores/insights; `build` → OK. `db reset`/`test:db` no ejecutados (sin cambios SQL).
Notas: H1 — comparación de `created_at` e `id` como texto, igual que `/payments`; H2 — columna «Anual» en filas y total, con tests unitario y E2E. Verificación del Orchestrator: hashes → Develop solo tocó los 4 archivos declarados.

### 2026-12-04 · Etapa 7 · Tarea 7.1 · Testing · Iteración 2 · Rama `feature/07-dashboard`
Resultado: PASS (H4 menor sin acción: con importes cercanos al máximo, la tabla por categoría necesita scroll interno de 37 px a 375 px, contenido en su contenedor).
Comandos: verificaciones Git → OK (`main` = `04cda6f`); secretos → ninguno; lint/typecheck/format:check → OK; `npm run test` → 1538 passed; `test:coverage` → 100 % líneas; `db reset` → OK; `test:db` → 111 PASS; `test:integration` → 364 passed; `test:e2e` (3201) → 133 passed, log 0 errores; `test:dev` (3100) → 9 passed, 0 errores/insights; `build` → OK.
Informe: docs/test-reports/etapa-07-dashboard-iter-2.md
Notas: regresión añadida para fracciones de `created_at` de distinta longitud y 2 E2E de la tabla a 375 px. Verificación del Orchestrator: comparación de hashes → Testing solo modificó sus tests y añadió su informe.

### 2026-12-04 · Orchestrator · Integración de `feature/07-dashboard` (PR #28)
Comandos: verificación de rutas de Testing (hashes) → OK; `git diff --cached` → sin secretos ni `.env*`; ROADMAP etapa 7 → «Completada»; commit `b5ffa57` «feat: dashboard y estadísticas (etapa 7)» (`Closes #27`); `git push -u origin feature/07-dashboard` → OK; PR #28 → `develop`; CI run 47334051417 sobre `b5ffa57` → failure solo en E2E: 132 passed y 1 fallo en `tests/e2e/testing-dashboard.spec.ts:284` (la aserción «la tabla por categoría cabe entera a 375 px» depende de las métricas de fuente: en Ubuntu la tabla desborda y se desplaza dentro de su contenedor, comportamiento aceptado en H4); quality ✓; integración ✓; log del servidor E2E 0 errores, 20 avisos esperados.

### 2026-12-04 · Etapa 7 · Tarea 7.1 · Testing · Corrección del test frágil en CI · Rama `feature/07-dashboard`
Resultado: corregido (solo tests de Testing y adenda del informe).
Comandos: lint/typecheck/format:check → OK; `test:e2e` (3201, suite completa) → 133 passed, log 0 errores.
Notas: los 2 tests de 375 px usan `expectReachable` (sin scroll horizontal de la página, contenedor `overflow-x` auto/scroll si desborda, cabeceras e importes alcanzables con `scrollIntoViewIfNeeded`); independencia de fuente comprobada forzando el desbordamiento con `letter-spacing` temporal. Adenda en docs/test-reports/etapa-07-dashboard-iter-2.md.

### 2026-12-04 · Orchestrator · Integración de `feature/07-dashboard` (PR #28, merge)
Comandos: CI run 47336175187 sobre `620b71d` → success (quality ✓; integración ✓ con pgTAP PASS; E2E ✓: 133 passed, log del servidor 0 errores, 20 avisos esperados; `test:dev` ✓: 9 passed); `gh pr merge 28 --merge` → `9c1e45e`; issue #27 cerrada a mano. `main` = `04cda6f`.

### 2026-12-04 · Orchestrator · Etapa 8 — preparación
Comandos: `git status` → limpio; `git fetch` → `develop` = `origin/develop` = `9c1e45e` (etapa 7 integrada); `gh issue list`/`gh pr list` → ninguno abierto; hallazgos pendientes de etapas anteriores → ninguno bloqueante (H4 de la etapa 7, scroll interno de la tabla por categoría con importes extremos, sin acción); revisión inicial: `next-themes` ya instalado (ThemeProvider con tema del sistema) pero sin selector de tema en la interfaz; sin sistema de notificaciones (toasts); sin `public/` ni identidad de marca más allá de `favicon.ico`; issue #29 «Etapa 8: experiencia de usuario y diseño visual» creada; `git switch -c feature/08-user-experience develop` → OK.
Notas (decisiones del Orchestrator): se perfecciona la identidad existente en lugar de sustituirla (la paleta del usuario es orientativa); notificaciones con Sonner (compatible con shadcn/ui); pruebas de accesibilidad automatizadas con `@axe-core/playwright` sobre los flujos principales; sin servicios externos para iconos de servicios (la maqueta usa favicons de terceros: se sustituyen por iniciales/icono con el color de la categoría); sidebar colapsable solo si no añade complejidad; capturas antes/después con Playwright y datos deterministas del seed, sin datos personales reales.

### 2026-12-04 · Etapa 8 · Tarea 8.1 · Develop · Iteración 1 · Rama `feature/08-user-experience`
Resultado: LISTO PARA REVISIÓN.
Comandos: lint/typecheck/format:check → OK; `npm run test` → 1556 passed; `test:coverage` → 100 % líneas; `db reset` → OK; `test:db` → 111 PASS; `test:integration` → 364 passed; `test:e2e` (3201) → 154 passed, log 0 errores; `test:dev` → 9 passed, 0 errores/insights; `build` → OK.
Notas: auditoría inicial `docs/UX_AUDIT.md` (18 hallazgos reales; P2, formato de `input[type=date]` del navegador, documentado como limitación); `docs/DESIGN_SYSTEM.md`; capturas antes/después (20 + 20) en `docs/screenshots/` con script `npm run screenshots` fuera de las suites; tokens índigo/slate (primario claro `#4f46e5` porque `#6366f1` da 4,47:1 sobre blanco), selector de tema, marca y `icon.svg` (sustituye a `favicon.ico`), `not-found`/`error`/`global-error`, Sonner, avatares por iniciales, `@axe-core/playwright`; medición de bundles del build (Recharts solo en `/dashboard`); Lighthouse no medido. Dependencias: `sonner`, `@axe-core/playwright` (dev).

### 2026-12-04 · Etapa 8 · Tarea 8.1 · Testing · Iteración 1 · Rama `feature/08-user-experience`
Resultado: FAIL (H1 mayor: un rechazo de la Server Action por red llegaba a `(app)/error.tsx`, cerraba el diálogo y perdía lo escrito; H2 menor: `ActionStatus` con `role="status"` y `aria-live="off"` oculto; H3 menor: anillo de foco por debajo de 3:1; H4 menor, previo: el foco salía un instante del menú móvil; H5 menor: `notificationForOutcome` sin uso).
Comandos: verificaciones Git → OK (`main` = `04cda6f`; dominio, acciones, consultas, `supabase/` y `proxy` sin cambios); secretos → ninguno; PNG → solo datos del seed; lint/typecheck/format:check → OK; `npm run test` → 1556 passed; `test:coverage` → 100 % líneas; `db reset` → OK; `test:db` → 111 PASS; `test:integration` → 364 passed; `test:e2e` (3201) → 162 passed (antes de añadir la regresión H1), regresión H1 → 1 failed (esperado); `test:dev` → 9 passed; `build` → OK.
Informe: docs/test-reports/etapa-08-user-experience-iter-1.md
Notas: test añadido `tests/e2e/testing-ux.spec.ts` (tema sin parpadeo, axe en más pantallas y ambos temas, metadata sin datos privados, objetivos táctiles, menú móvil a 320 px, regresión H1). Decisión del Orchestrator: eliminar `ActionStatus` (el éxito solo por toast) y que Testing actualice sus propios selectores. Verificación del Orchestrator: hashes → Testing solo añadió sus 3 archivos.

### 2026-12-04 · Etapa 8 · Tarea 8.1 · Develop · Iteración 2 · Rama `feature/08-user-experience`
Resultado: LISTO PARA REVISIÓN.
Comandos: lint/typecheck/format:check → OK; `npm run test` → 1559 passed; `test:coverage` → 100 % líneas; `test:integration` → 364 passed; `test:e2e` (3201) → 161 passed, 2 failed (ambos de Testing: `testing-payments.spec.ts:96` por la eliminación de `ActionStatus`, y la regresión H1 por buscar el h1 mientras el modal lo oculta con `aria-hidden`); `test:dev` → 9 passed; `build` → OK.
Notas: H1 — `src/lib/call-action.ts` (`callAction`, mensaje genérico en línea, `unstable_rethrow` para `redirect`/`notFound`) en los 6 diálogos; H2 — `ActionStatus` eliminado, selectores de Develop a la región «Notificaciones»; H3 — `ring-ring`/`outline-ring` opacos (3,75:1–6,31:1); H4 — `keepTabFocusInside` en `SheetContent`; H5 — `notificationForOutcome` eliminada. Verificación del Orchestrator: hashes → Develop no tocó archivos `testing-*`.

### 2026-12-04 · Etapa 8 · Tarea 8.1 · Testing · Iteración 2 · Rama `feature/08-user-experience`
Resultado: PASS.
Comandos: verificaciones Git → OK (`main` = `04cda6f`); secretos → ninguno; lint/typecheck/format:check → OK; `npm run test` → 1559 passed; `test:coverage` → 100 % líneas; `db reset` → OK; `test:db` → 111 PASS; `test:integration` → 364 passed; `test:e2e` (3201) → 168 passed, 0 fallos, log 0 errores; `test:dev` → 9 passed, 0 errores/insights; `build` → OK.
Informe: docs/test-reports/etapa-08-user-experience-iter-2.md
Notas: Testing verificó de forma independiente que el modal oculta el h1 con `aria-hidden`/`inert` y ajustó su regresión (`includeHidden` mientras el modal está abierto, h1 accesible tras cerrarlo); H1 probado sin red en los seis diálogos (abort y HTTP 500), sin cambios en la BD y con reintento correcto; contraste del foco recalculado; foco del menú móvil sin tolerancia; selector de éxito de `testing-payments.spec.ts` a la región «Notificaciones» conservando la intención. Verificación del Orchestrator: hashes → Testing solo modificó sus 2 specs y añadió su informe.

### 2026-12-04 · Orchestrator · Integración de `feature/08-user-experience` (PR #30)
Comandos: verificación de rutas de Testing (hashes) → OK; `git diff --cached` → sin secretos ni `.env*` (PNG solo con datos del seed); ROADMAP etapa 8 → «Completada»; commit `b042b0b` «feat: experiencia de usuario y diseño visual (etapa 8)» (`Closes #29`); `git push -u origin feature/08-user-experience` → OK; PR #30 → `develop`; CI run 47379113425 sobre `b042b0b` → success (quality ✓; integración ✓ con pgTAP PASS; E2E ✓: 168 passed, log del servidor 0 errores, 8 avisos esperados; `test:dev` ✓: 9 passed, log de `next dev` 0 errores/insights). Esta entrada se añade a la rama antes del merge; el merge del PR #30 cierra la issue #29 a mano.

### 2026-12-04 · Orchestrator · Integración de `feature/08-user-experience` (PR #30, merge)
Comandos: CI run 47380910116 sobre `2660a54` (con la entrada del log) → success; `gh pr merge 30 --merge` → `2a18313`; issue #29 cerrada a mano. Sin issues ni PRs abiertos; `main` = `04cda6f`.

### 2026-12-05 · Orchestrator · Etapa 9 — preparación
Comandos: `git status` → limpio; `git fetch` → `develop` = `origin/develop` = `2a18313` (etapa 8 integrada); `gh issue list` → ninguno abierto; `gh run list --branch develop` → últimas 3 ejecuciones en `develop` success (`2a18313`, `9c1e45e`, `9505fa7`); migraciones: 6 en `supabase/migrations` (sin cambios desde la etapa 6); `package.json` versión `0.1.0`; `gitleaks` no instalado localmente (Docker disponible); CI en push a `develop`/`main` y en PR, sin `continue-on-error` a revisar por Testing; issue #31 «Etapa 9: auditoría integral de calidad, seguridad y regresión» creada; `git switch -c feature/09-quality-security-audit develop` → OK; ROADMAP: nombre de rama de la etapa 9 actualizado al indicado por el usuario.
Notas (decisiones del Orchestrator): en esta etapa Testing hace primero la auditoría independiente y Develop solo corrige; se amplían las rutas de escritura de Testing a la documentación de auditoría (`docs/QA_REPORT.md`, `docs/SECURITY_REVIEW.md`, `docs/REQUIREMENTS_TRACEABILITY.md`), que son documentación de pruebas; detección de secretos con la imagen oficial de Gitleaks en Docker (sin añadir dependencias) y Lighthouse vía `npx` contra el build local si es viable; versión `1.0.0-rc.1` en `package.json` a cargo de Develop.

### 2026-12-05 · Etapa 9 · Auditoría inicial · Testing · Iteración 1 · Rama `feature/09-quality-security-audit`
Resultado: FAIL (QA-001 HIGH: una edición obsoleta de la suscripción devuelve `next_billing_date` a un periodo ya pagado; QA-002 MEDIUM: se puede fijar como renovación un periodo ya abonado; QA-003 MEDIUM: se puede mover `start_date` después de pagos registrados; QA-004 MEDIUM: sin cabeceras de seguridad HTTP; QA-013 MEDIUM: TBT alto en `/dashboard` y LCP lento en `/payments` en Lighthouse móvil; QA-005 a QA-012 LOW: `X-Powered-By`, README, ARCHITECTURE, TESTING_GUIDELINES y espera fija en el script de capturas, AGENT_WORKFLOW, umbral de cobertura global, acciones por etiqueta, navegadores solo Chromium).
Comandos: `npm ci` → 0 (638 paquetes); lint/typecheck/format:check → 0; `npm run test` → 1559 passed (1570 con la nueva prueba de Testing); `test:coverage` → 99,77 % sentencias, 97,52 % ramas, 100 % funciones, 100 % líneas; `npx supabase db reset` → 0; `supabase db lint --schema public --fail-on warning` → 0; `test:db` → 111 PASS; `test:integration` → 4 ejecuciones sin fallos (364/367/367/367); tipos generados en %TEMP% vs `src/types/database.ts` → sin diferencias; `build` → 0; `test:e2e` (3201) → 174/176 (fallan las regresiones de QA-002 y QA-003; la de QA-001 se corrigió después para que falle); `test:dev` → 9 passed (primer intento invalidado por un `next build` de depuración en paralelo); estabilidad: E2E críticos 2 ejecuciones idénticas sin flaky, sin `skip`/`only`/`fixme`, `retries` solo en CI con `failOnFlakyTests`; `npm audit` y `npm audit --omit=dev` → 0 vulnerabilidades; `npm outdated` → solo versiones nuevas; Gitleaks (Docker, modos `git` y `dir`) → solo un falso positivo versionado (contraseña ficticia de un test) y archivos ignorados nunca versionados; búsqueda manual `git log -p --all` → solo valores ficticios; CI: último run de `develop` (47382426113) en verde, sin secretos ni `continue-on-error`; Lighthouse 13.7.0 móvil (Chrome del sistema): `/login` 92/100/100, `/dashboard` 77–79/100/100, `/subscriptions` 93/100/100, `/payments` 74–78/100/100, CLS 0; 5 escenarios E2E de §15 en verde en 3 ejecuciones.
Informe: docs/test-reports/etapa-09-audit-iter-1.md; documentos de auditoría: docs/QA_REPORT.md, docs/SECURITY_REVIEW.md, docs/REQUIREMENTS_TRACEABILITY.md.
Notas: pruebas añadidas `tests/e2e/testing-audit-scenarios.spec.ts`, `testing-audit-integrity.spec.ts`, `testing-audit-security-headers.spec.ts`, `tests/integration/testing-audit-concurrency-and-api.test.ts`, `tests/unit/testing-audit-finance-dates.test.ts`. Verificación del Orchestrator: hashes → Testing solo creó esos 5 tests, los 3 documentos de auditoría autorizados y su informe.

### 2026-12-05 · Etapa 9 · Orchestrator · Priorización de hallazgos
Decisiones: tarea 9.1 a Develop con QA-001 a QA-005 y QA-013 (bloqueantes o de bajo coste), QA-006, QA-007, QA-008, QA-010 y QA-012 (documentar la limitación de navegadores) y la versión `1.0.0-rc.1`; QA-002/QA-003 se garantizan también en la BD con una migración nueva (trigger `BEFORE UPDATE`), porque un usuario puede actualizar su fila por la API sin pasar por la Server Action; QA-013 se corrige solo si la mejora es medible, y si no queda DEFERRED justificado; QA-009 corregido por el Orchestrator en `docs/AGENT_WORKFLOW.md` (registro de la integración por PR y ampliación de rutas de Testing por brief); QA-011 DEFERRED: fijar acciones por SHA aporta poco en un repositorio personal con acciones oficiales de GitHub/Supabase y complica el mantenimiento; se documenta como riesgo residual bajo.

### 2026-12-05 · Etapa 9 · Tarea 9.1 · Develop · Iteración 1 · Rama `feature/09-quality-security-audit`
Resultado: LISTO PARA REVISIÓN.
Comandos: lint/typecheck/format:check → 0; `npm run test` → 57 archivos, 1610 passed; `test:coverage` → 99,78 % sentencias, 97,61 % ramas, 100 % funciones, 100 % líneas; `npx supabase db reset` → 0 (7 migraciones); `db lint` → 0; `test:db` → 133 PASS; `test:integration` → 377 passed; `test:e2e` (3201) → 180 passed, log 0 errores; `test:dev` → 9 passed; `build` → 0; `npm audit --omit=dev` → 0 vulnerabilidades; Lighthouse móvil antes/después en `/dashboard`, `/payments` y `/subscriptions` (DESIGN_SYSTEM §10.1).
Notas: QA-001 — concurrencia optimista por `updated_at` en `updateSubscription` (conflicto con mensaje y `router.refresh()`), `next_billing_date` solo si cambia; QA-002/QA-003 — comprobaciones en la Server Action y migración `20261206120000_subscriptions_paid_periods_guard.sql` (trigger `BEFORE UPDATE`, SECURITY INVOKER, `search_path=''`, 22 pruebas pgTAP); QA-004/QA-005 — `headers()` en `next.config.ts` (CSP con `'unsafe-inline'` sin nonce por PPR, XFO DENY, nosniff, `Referrer-Policy`, `Permissions-Policy`) y `poweredByHeader: false`; QA-006/007/008/010/012 — documentación, espera por condición en `capture.mts`, umbral por módulo; versión `1.0.0-rc.1`. QA-013 no corregido: diferir Recharts no redujo el TBT y aumentó el JS (424 → 495 KiB); revertido. Verificación del Orchestrator: hashes → Develop no tocó archivos de Testing.

### 2026-12-05 · Etapa 9 · Orchestrator · Decisión sobre QA-013
Decisión: QA-013 DEFERRED (el TBT procede de la hidratación del árbol cliente del dashboard y reducirlo exige reestructurarlo en islas, cambio arquitectónico fuera del alcance de la etapa; el LCP de `/payments` varía entre 1 y 4 s con el mismo build por la simulación de Lighthouse; no incumple RNF-04 según Testing).

### 2026-12-05 · Etapa 9 · Verificación · Testing · Iteración 2 · Rama `feature/09-quality-security-audit`
Resultado: FAIL (QA-014 MEDIUM nuevo: la CSP de producción registra una violación `script-src eval` en cada página por la comprobación JIT de Zod 4 con `Function("")`; no detectado por `test:dev`, que permite `'unsafe-eval'`, ni por los mensajes de consola de Playwright). VERIFIED: QA-001, QA-002, QA-003, QA-005, QA-006 a QA-010, QA-012; DEFERRED: QA-011, QA-013; QA-004 FIXED pendiente de QA-014.
Comandos: `npm ci` → 0; lint → 0; typecheck/format:check/build → primera ejecución invalidada por un archivo temporal de Testing en `tests/` (comprobación de QA-010), repetidas → 0; `npm run test` → 1610 passed; `test:coverage` → 99,78/97,61/100/100; umbral de dominio forzado al 99,99 % → 1 (esperado, el umbral por módulo se aplica); `db reset` → 0 (7 migraciones); `db lint` → 0; `test:db` → 133 PASS; `test:integration` ×3 → 388 passed cada una; tipos generados → idénticos; `test:e2e` (3201) → 1 (185/186, QA-014); `test:dev` → 9 passed; estabilidad ×2 de 6 specs críticas → 32/33 en ambas, mismo fallo, sin flaky; `npm audit` y `--omit=dev` → 0; Gitleaks → solo el falso positivo conocido; Lighthouse `/login` → buenas prácticas 96.
Informe: docs/test-reports/etapa-09-audit-iter-2.md
Notas: carreras pago/edición con dos sesiones (20 rondas) sin duplicados; el trigger no se pudo saltar (UPDATE masivo, upsert, ambas fechas, RPC, anónimo, otro usuario) y no bloquea operaciones legítimas; `'unsafe-inline'` en `script-src` aceptado (scripts en línea variables por petición, nonce incompatible con PPR); pruebas añadidas `tests/integration/testing-paid-periods-guard.test.ts` y `tests/e2e/testing-iter2-edit-and-csp.spec.ts`; QA_REPORT, SECURITY_REVIEW y TRACEABILITY actualizados. Verificación del Orchestrator: hashes → Testing solo tocó rutas autorizadas.

### 2026-12-05 · Etapa 9 · Tarea 9.1 · Develop · Iteración 2 · Rama `feature/09-quality-security-audit`
Resultado: LISTO PARA REVISIÓN.
Comandos: lint/typecheck/format:check → 0; `npm run test` → 58 archivos, 1613 passed; `test:coverage` → 99,78/97,61/100/100 (umbrales global y de dominio); `test:integration` → 20 archivos, 388 passed; `test:e2e` (3201) → 186 passed (incluida la spec de CSP de Testing sin modificar), log 0 errores; `test:dev` → 9 passed; `build` → 0; `npm audit --omit=dev` → 0; Lighthouse buenas prácticas → 100 en `/login`, `/dashboard`, `/subscriptions` y `/payments` (2 ejecuciones cada una, `inspector-issues` superada).
Notas: QA-014 — `src/lib/zod.ts` como único punto de entrada de Zod en runtime con `z.config({ jitless: true })` (los 4 `schemas.ts` importan de ahí); `tests/unit/zod-entry.test.ts` impide importaciones directas y comprueba que no se llama a `Function`; sin `'unsafe-eval'` en producción; corregidas las afirmaciones no medidas de ARCHITECTURE §14.1 y DESIGN_SYSTEM §10.1. Verificación del Orchestrator: hashes → Develop solo tocó los archivos declarados.

### 2026-12-05 · Etapa 9 · Verificación final · Testing · Iteración 3 · Rama `feature/09-quality-security-audit`
Resultado: PASS (veredicto final). VERIFIED: QA-001 a QA-010, QA-012, QA-014; DEFERRED: QA-011, QA-013; sin hallazgos CRITICAL, HIGH ni MEDIUM abiertos.
Comandos: `npm ci` → 0; lint/typecheck/format:check → 0; `npm run test` → 1628 passed; `test:coverage` → 99,78 % sentencias, 97,75 % ramas, 100 % funciones, 100 % líneas; `npx supabase db reset` → 0 (7 migraciones); `db lint` → 0; `test:db` → 133 PASS; `test:integration` ×2 → 388/388; `build` → 0; `test:e2e` (3201) → primera ejecución 184/186 (las 2 pruebas fallidas duraron ~45 min reales con timeout de 30 s: suspensión del equipo durante la ejecución), repetida → 186/186, código 0; estabilidad ×2 (`testing-ux` y specs de auditoría) → 25/25; `test:dev` → 9 passed; `npm audit` y `--omit=dev` → 0 vulnerabilidades; Gitleaks (`git`, `dir`) → solo el falso positivo conocido; tipos generados → idénticos; `curl -I` → 5 cabeceras, sin `X-Powered-By`; Lighthouse buenas prácticas/accesibilidad → 100/100 en `/login`, `/dashboard`, `/subscriptions` y `/payments`.
Informe: docs/test-reports/etapa-09-audit-iter-3.md
Notas: QA-014 verificado (spec de CSP sin modificar, sin `eval(` en los chunks, `jitless` activo); paridad de validación con y sin `jitless` en los 14 esquemas de objeto (`tests/unit/testing-zod-jitless-parity.test.ts`, 15 pruebas); observación sin severidad en QA_REPORT §9.1 (los esquemas de suscripción lanzan `TypeError` con entrada no objeto, inalcanzable desde la app). Verificación del Orchestrator: hashes → Testing solo tocó rutas autorizadas.

### 2026-12-05 · Orchestrator · Integración de `feature/09-quality-security-audit` (PR #32)
Comandos: verificación de rutas de Testing (hashes) → OK en las 3 iteraciones; `git diff --cached` → sin secretos ni `.env*` (solo valores ficticios citados en los informes de auditoría); ROADMAP etapa 9 → «Completada»; commit `e8bccfd` «fix: auditoría integral de calidad y seguridad (etapa 9)» (`Closes #31`); `git push -u origin feature/09-quality-security-audit` → OK; PR #32 → `develop`; CI run 47533608327 sobre `e8bccfd` → success (quality ✓; integración ✓ con pgTAP PASS; E2E ✓: 186 passed, log del servidor 0 errores, 8 avisos esperados; `test:dev` ✓: 9 passed). Esta entrada se añade a la rama antes del merge; el merge del PR #32 cierra la issue #31 a mano. Versión `1.0.0-rc.1` en `package.json`, sin tag ni release.

### 2026-12-05 · Orchestrator · Integración de `feature/09-quality-security-audit` (PR #32, merge)
Comandos: CI run 47534499913 sobre `015be13` (con la entrada del log) → success; `gh pr merge 32 --merge` → `73db38a`; issue #31 cerrada a mano. Sin issues ni PRs abiertos; `main` = `04cda6f`.

### 2026-12-05 · Orchestrator · Etapa 10 — preparación y comprobación de herramientas
Comandos: `git status` → limpio; `git fetch` → `develop` = `origin/develop` = `73db38a` (etapa 9 integrada, versión `1.0.0-rc.1`); QA_REPORT → sin hallazgos CRITICAL/HIGH/MEDIUM abiertos (QA-011 y QA-013 DEFERRED); herramientas: git 2.53.0, Node 24.14.1, npm 11.11.0, gh 2.92.0 (sesión `ncoluccio`, scopes `repo`, `workflow`), Supabase CLI 3.5.0 vía `npx` (sin sesión: `AccessTokenRequiredError`), Vercel CLI no instalada (se usará `npx vercel`), Docker 29.7.2; `gh repo view` → repositorio **público**, rama por defecto `main`; `main` sin reglas de protección; issue #33 «Etapa 10: publicación en GitHub, Supabase y Vercel» creada; `git switch -c feature/10-production-deployment develop` → OK; ROADMAP: nombre de rama de la etapa 10 actualizado al indicado por el usuario.
Notas (decisiones del Orchestrator): región europea Frankfurt (Supabase `eu-central-1`, funciones de Vercel `fra1` si el plan lo permite); sin proyecto Supabase remoto aislado para previews (el plan Free admite pocos proyectos y no se comparte producción con previews): los despliegues de preview se deshabilitan y solo despliega `main`; la cuenta demo la crea el usuario en el panel de Supabase (confirmada, contraseña generada y guardada por él en privado), y los datos de demostración se cargan con un script SQL idempotente y relativo a la fecha de ejecución, preparado por Develop y probado en el entorno aislado; el SMTP por defecto de Supabase solo envía a miembros del equipo: limitación del registro y la recuperación públicos documentada, sin contratar SMTP de pago; acciones con credenciales (login de CLIs, contraseña de BD, contraseña demo) las realiza el usuario en su terminal o en los paneles.

### 2026-12-05 · Etapa 10 · Tarea 10.1 · Develop · Iteración 1 · Rama `feature/10-production-deployment`
Resultado: LISTO PARA REVISIÓN.
Comandos: lint/typecheck/format:check → 0; `npm run test` → 62 archivos, 1666 passed; `test:coverage` → 100 % líneas; `npx supabase db reset` → 0; `test:db` → 133 PASS; `test:integration` → 21 archivos, 400 passed; `test:e2e` (3201) → 1.ª ejecución exit 1 (185/186, fallo en `testing-iter2-edit-and-csp.spec.ts:86`; con 2 workers y `--repeat-each 3` falló 4 veces, con 1 worker 18/18), 2.ª ejecución → 186/186, log 0 errores; `test:dev` → 9 passed; `build` → 0; build simulando Vercel con variables inválidas → falla con `ProductionEnvError`; `npm audit --omit=dev` → 0; `test:smoke` local → 5 passed, 2 skipped (HTTPS y cuenta demo); script demo a mano en local → `creado|…|1|9|33` y después `omitido`.
Notas: sin operaciones remotas; `vercel.json` (`git.deploymentEnabled`: `"**": false`, `"main": true`); `src/lib/production-env.ts` (validación de variables solo con `VERCEL_ENV=production`); `supabase/demo/seed-demo.sql` (idempotente, relativo a la fecha, pagos mediante la RPC); smoke no destructiva (`tests/smoke/`, `playwright.smoke.config.ts`, `test:smoke`); `docs/DEPLOYMENT.md`, `docs/PRODUCTION_CHECKLIST.md`, `CHANGELOG.md`; `engines.node` `24.x` (aceptado por el Orchestrator: alinea Vercel con la CI). El test intermitente se deriva a Testing para diagnosticar la causa.

### 2026-12-05 · Etapa 10 · Tarea 10.1 · Testing · Iteración 1 · Rama `feature/10-production-deployment`
Veredicto: **FAIL** (informe: `docs/test-reports/etapa-10-deployment-iter-1.md`).
Comandos: `npm ci` → 0, 0 vulnerabilidades; lint/typecheck/format:check → 0; `npm run test` → 1666 passed; `test:coverage` → 100 % líneas; `npx supabase db reset` / `test:db` → 0 / 133 PASS; `test:integration` → 403 passed (con 3 tests nuevos de Testing); `test:e2e` (3201, 2 workers) → exit 1 (185 OK, 2 fallos: `testing-iter2-edit-and-csp.spec.ts:86` y la nueva regresión); `:86` con `--repeat-each 6` → 4/6 fallos; `test:dev` → 9 passed; `build` → 0; build con `VERCEL_ENV=production` sin variables → falla con `ProductionEnvError` sin valores; `npm audit` → 0; smoke local sin y con cuenta demo local → 5 passed/2 skipped y 6 passed/1 skipped, sin escrituras; Gitleaks git/dir → solo el falso positivo conocido y archivos ignorados; script demo con 1070 fechas simuladas → 1070/1070 OK; concurrencia del script → 1 «creado», resto «omitido».
Hallazgos: H1 [mayor] falso conflicto al editar justo después de otra operación (el diálogo usa la copia anterior de la suscripción con `updated_at` obsoleto mientras llega la página revalidada; defecto de la aplicación, no del test); H2 [menor] añadir a la checklist la comprobación real en Vercel de que la guardia del build actúa (`VERCEL_ENV` en build); H3 [menor] `subscriptionhub.demo_email` queda fijado en la sesión si el script falla.
Tests añadidos por Testing: `tests/e2e/testing-stage10-stale-edit.spec.ts`, `tests/integration/testing-demo-seed-robustness.test.ts`.

### 2026-12-05 · Orchestrator · Verificación de rutas de Testing (etapa 10, iteración 1)
Comandos: hashes antes/después de la revisión → solo cambian `docs/test-reports/etapa-10-deployment-iter-1.md`, `tests/e2e/testing-stage10-stale-edit.spec.ts` y `tests/integration/testing-demo-seed-robustness.test.ts` (más `docs/DEVELOPMENT_LOG.md`, editado por el Orchestrator) → OK. Hallazgos H1–H3 reenviados a Develop (iteración 2).

### 2026-12-05 · Etapa 10 · Tarea 10.1 · Develop · Iteración 2 · Rama `feature/10-production-deployment`
Resultado: BLOQUEADO en el criterio de cierre de H1 (H1–H3 corregidos).
Comandos: lint/typecheck/format:check → 0; `npm run test` → 63 archivos, 1676 passed; `test:coverage` → 0 (99.79 % líneas; `lib/domain` 99.16 %); `npx supabase db reset` → 0; `test:db` → 133 PASS; `test:integration` → 22 archivos, 404 passed; `test:e2e` (3201, suite completa) → 187 passed, log 0 errores; `:86` + `testing-stage10-stale-edit.spec.ts` con `--repeat-each 5 --workers 2` → exit 1 en 4 ejecuciones (7/3, 4/6 y 6/4 contaminadas, 5/5), todos los fallos por espera de 10 s con la acción pendiente y 0 con el aviso de conflicto; `testing-stage10-stale-edit.spec.ts --repeat-each 3 --workers 1` → 3/3; `test:dev` → 9 passed; `build` → 0; builds simulando Vercel → 0 con la línea de validación (sin valores) / 1 con `ProductionEnvError`; `test:smoke` local → 5 passed, 2 skipped.
Notas: H1 con la opción 2 (las acciones devuelven la suscripción actualizada; `src/features/subscriptions/latest.ts` usa la versión más reciente por `updated_at`); H2 línea «Variables de producción validadas» en el log del build y comprobación en la checklist §2; H3 uso documentado con `set local` y `--single-transaction` + test de integración. Medición de Develop: con 60 GET autenticados simultáneos (dos workers cargando a la vez) el servidor Next local tarda 17–21 s en responder, también sin la corrección (línea base, que además reproduce el falso conflicto). El Orchestrator deriva a Testing la evaluación del diseño de carga de su regresión.

### 2026-12-05 · Etapa 10 · Tarea 10.1 · Testing · Iteración 2 · Rama `feature/10-production-deployment`
Veredicto: **PASS** (informe: `docs/test-reports/etapa-10-deployment-iter-2.md`).
Comandos: lint/typecheck/format:check → 0; `npm run test` → 1676 passed; `test:coverage` → 100 % líneas; `db reset` / `test:db` → 0 / 133 PASS; `test:integration` → 404 passed; `test:e2e` (3201, 2 workers) → 188/188; `:86` + `testing-stage10-stale-edit.spec.ts` con `--repeat-each 5 --workers 2` → 15/15; misma ejecución contra una copia sin la corrección (3203) → 7/15 fallos, todos con el aviso de conflicto; `test:dev` → 9/9; `build` → 0; builds simulando Vercel → `http` falla, `https` ficticio pasa con la línea de validación sin valores, clave `sb_secret_` falla sin mostrar el valor; `npm audit` → 0; psql documentado (`--single-transaction` + `set local`) → `creado`; smoke local → 5/2 skipped sin cuenta demo, 6/1 con cuenta demo local, sin escrituras; Gitleaks → solo el falso positivo conocido y archivos ignorados.
Notas: confirma el diagnóstico de Develop (los timeouts los provocaba la carga sostenida de la propia regresión, no H1); Testing reduce la carga de su regresión a 1 ronda (sigue fallando en la línea base) y añade un test de dos pestañas. H4 [menor, no bloqueante]: `latest.ts` compara `updated_at` con precisión de milisegundos → issue #34.

### 2026-12-05 · Orchestrator · Verificación de rutas de Testing (etapa 10, iteración 2)
Comandos: hashes antes/después → solo `docs/test-reports/etapa-10-deployment-iter-2.md` y `tests/e2e/testing-stage10-stale-edit.spec.ts` → OK; `gh issue create` → #34 (H4); ROADMAP etapa 10 → «en curso», fase A en PASS.

### 2026-12-05 · Orchestrator · Integración de `feature/10-production-deployment` (fase A, PR #35)
Comandos: `git diff --cached` → sin secretos ni `.env*.local` (solo la plantilla `.env.example`); Gitleaks `--staged` → no leaks found; commit `c9e40e7` «feat: preparar el despliegue de producción (etapa 10, fase A)» (`Refs #33`); `git push -u origin feature/10-production-deployment` → OK; PR #35 → `develop`; CI run 47570708918 sobre `c9e40e7` → success (quality ✓; integración ✓; E2E ✓: 188 passed, log del servidor 0 errores, 14 avisos esperados; `test:dev` ✓: 9 passed). Issue #33 sigue abierta hasta completar las fases B y C.

### 2026-12-05 · Orchestrator · Integración de `feature/10-production-deployment` (PR #35, merge)
Comandos: CI run 47571745080 sobre `ed339a2` (con la entrada del log) → success; `gh pr merge 35 --merge` → `d0d04ac`. Issue #33 abierta (fases B y C pendientes); issue #34 abierta (H4, menor).

### 2026-12-07 · Orchestrator · Etapa 10 · Fase B — Supabase de producción
Rama: `feature/10-production-release` (desde `develop` = `d0d04ac`), para la documentación de las fases B y C.
Acciones del usuario: creó el proyecto `subscriptionhub-production` (Free, `eu-central-1`) en el panel y completó `npx supabase login` en su terminal; la contraseña de la BD la guarda él (no se ha compartido).
Comandos: `npx supabase projects list` → `subscriptionhub-production`, `eu-central-1`, `ACTIVE_HEALTHY`; `npx supabase link --project-ref <ref>` (lanzado en la terminal del usuario) → «Finished supabase link» (solo `supabase/.temp`, ignorado por git); `migration list --remote=<ref>` → 7 locales, 0 remotas; `db push --remote=<ref> --dry-run` → las 7 migraciones, sin seeds ni roles; **autorización explícita del usuario** («Sí, aplícalas»); `db push --remote=<ref> --yes` → 7 migraciones aplicadas; `migration list --remote=<ref>` → 7/7 en local y remoto; `db lint --remote=<ref>` → «No schema errors found»; `db query --remote=<ref> --read-only` → `categories`, `subscriptions` y `payments` con RLS y 4 políticas cada una, sin `select` para `anon`; triggers `categories_set_updated_at`, `subscriptions_set_updated_at`, `subscriptions_guard_paid_periods` y `on_auth_user_created_default_categories`; 0 usuarios y 0 suscripciones. Sin `db reset`, sin seed.

### 2026-12-07 · Orchestrator · Etapa 10 · Fase B — proyecto de Vercel
Acciones del usuario: `npx vercel login` en su terminal (sesión `ncoluccio`); **autorización explícita** para crear el proyecto `subscriptionhub-app` y sus variables.
Comandos: `curl` a `subscriptionhub.vercel.app` y `subscription-hub.vercel.app` → 200 (ocupados por terceros); `subscriptionhub-app.vercel.app` → 404 (libre); `npx vercel project add subscriptionhub-app` → creado; `npx vercel link --yes --project subscriptionhub-app` → vinculado (`.vercel/`, ignorado). Incidencia: `vercel link` añadió `.env*` a `.gitignore` (habría ignorado `.env.example`) y un `VERCEL_OIDC_TOKEN` a `.env.local`; ambos cambios revertidos de inmediato (`git checkout -- .gitignore`; eliminadas solo las líneas añadidas por la CLI en `.env.local`, sin leer valores). `npx vercel git connect --yes` → error (la app de Vercel no tiene acceso al repositorio; pendiente de conectar en el panel por el usuario). `npx vercel env add` ×3, solo **Production**: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (clave publicable leída con `supabase projects api-keys` y pasada por tubería, sin mostrarla) y `NEXT_PUBLIC_SITE_URL=https://subscriptionhub-app.vercel.app`; `npx vercel env ls` → 3 variables, Production; `vercel env pull` a un archivo temporal → URL y Site URL exactas, clave `sb_publishable_…`, `VERCEL_ENV` expuesta; archivo borrado. Sin despliegues.

### 2026-12-07 · Orchestrator · Etapa 10 · Fase B — ajustes del proyecto de Vercel
Acción del usuario: conectó el repositorio `ncoluccio/SubscriptionHub` al proyecto desde el panel de Vercel y pidió que el resto de ajustes se hiciera por comandos.
Comandos: `npx vercel api /v9/projects/subscriptionhub-app` (GET) → Git `github` `ncoluccio/SubscriptionHub`, `productionBranch: main`, región `iad1`, `nodeVersion: 26.x`, `framework: null`, `ssoProtection.deploymentType: all_except_custom_domains`, `autoExposeSystemEnvs: true`; `npx vercel api … -X PATCH` con `{"framework":"nextjs","nodeVersion":"24.x","resourceConfig":{"functionDefaultRegions":["fra1"]}}` → `framework: nextjs`, `nodeVersion: 24.x`, región `fra1`. Documentación oficial (https://vercel.com/docs/deployment-protection): Standard Protection «protects all domains except production domains»; el acceso público a la URL de producción se verificará tras el primer despliegue. `npx supabase config diff --remote=<ref>` (solo lectura) → Auth remoto sin configurar (Redirect URLs vacías, asuntos por defecto, `minimum_password_length` 6).

### 2026-12-07 · Orchestrator · Etapa 10 · Fase B — Supabase Auth de producción
Acción del usuario: **autorización explícita** para aplicar la configuración de Auth por comandos.
Comandos: `npx supabase config push --remote=<ref> --yes` desde una carpeta temporal con un `config.jsonc` mínimo (solo `site_url`, `additional_redirect_urls`, `minimum_password_length`, `email.enable_confirmations` y las 2 plantillas; las propiedades no declaradas no se modifican según `config push --help`) → **error 400 `entitlement_required` (`auth.email_templates`)**: el plan Free con el proveedor de correo por defecto no permite modificar plantillas; no se aplicó nada. Reintento sin plantillas → `auth` actualizado: `site_url=https://subscriptionhub-app.vercel.app`, `additional_redirect_urls=["https://subscriptionhub-app.vercel.app/auth/confirm"]`, `minimum_password_length=8` (`enable_confirmations` ya era `true`); `config diff` → 0 actualizaciones pendientes en lo declarado. Carpeta temporal borrada.
Limitación detectada: con las plantillas por defecto el enlace del correo no lleva `token_hash` y `/auth/confirm` solo acepta `token_hash`, de modo que la confirmación de registro y la recuperación de contraseña por correo no funcionan en producción mientras no haya SMTP propio (que además es necesario para enviar a direcciones externas). La cuenta demo se crea confirmada desde el panel y no depende del correo.
Decisión del usuario (2026-12-07): **documentar la limitación** del correo (sin SMTP propio): registro público y recuperación por correo no operativos en producción; se delega a Develop la actualización de `DEPLOYMENT.md`/`README.md`/checklist en la tarea de cierre de la etapa.

### 2026-12-07 · Orchestrator · Etapa 10 · Fase B — integración en `main` y primer despliegue
Acción del usuario: **autorización explícita** para el PR `develop → main` y su merge.
Comandos: `gh pr create --base main --head develop` → PR #36; no se generó un run `pull_request` propio (solo el run `push` 47572749730 sobre `d0d04ac`, success: quality ✓, integración ✓, E2E 188 passed, `test:dev` 9 passed); `git merge-tree --write-tree origin/main origin/develop` → `dc715d8` = árbol de `develop` (`main` solo tenía el merge commit de la etapa 1, sin contenido propio), es decir, el código integrado es exactamente el validado por ese run; `gh pr merge 36 --merge` → `main` = `d28a362`.
Vercel: despliegue de producción automático → `● Ready` en 58 s, alias `https://subscriptionhub-app.vercel.app`; log del build: «Detected Next.js version: 16.4.6» y la línea «[configuración] Variables de producción validadas (VERCEL_ENV=production): …» (solo nombres), «Build Completed». Comprobaciones anónimas con `curl` (sin sesión de Vercel): `/` → 307 a `/login`; `/login` y `/register` → 200 (título «Iniciar sesión · SubscriptionHub»); `/dashboard` → 307 a `/login`; ruta inexistente → 404; cabeceras CSP (con `connect-src 'self' https://<ref>.supabase.co`), `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, HSTS, sin `X-Powered-By`; URL generada del despliegue → 302 al login de Vercel (Standard Protection: producción pública, URLs de despliegue protegidas).

### 2026-12-07 · Orchestrator · Etapa 10 · Fase C — cuenta y datos de demostración
Acciones del usuario: eligió un email ficticio (dominio `.test`, sin buzón real; no se registra aquí); creó la cuenta en Authentication → Users con «Auto Confirm User» y contraseña generada y guardada por él (no compartida); ejecutó `supabase/demo/seed-demo.sql` en el SQL Editor con `set local` → `creado`, 0 categorías nuevas, 9 suscripciones, 33 pagos.
Comandos: `npx supabase db query --remote=<ref> --read-only` → 1 usuario (confirmado), 10 categorías (las por defecto), 9 suscripciones (7 activas), 33 pagos.

### 2026-12-07 · Orchestrator · Etapa 10 · Fase C — smoke de producción
Comandos: `SMOKE_BASE_URL=https://subscriptionhub-app.vercel.app npm run test:smoke` (entorno del Orchestrator, sin cuenta demo) → 6 passed, 1 skipped. En la terminal del usuario: 1.ª y 2.ª ejecución → 5 failed / 2 passed por `browserType.launch: Executable doesn't exist` (faltaba el navegador de Playwright en su perfil; la instalación hecha desde el entorno aislado del Orchestrator no llegó a su disco); `npx playwright install chromium` en su terminal → OK; script temporal (fuera del repositorio) que pide la contraseña con `Read-Host -AsSecureString`, define `SMOKE_BASE_URL`/`SMOKE_DEMO_EMAIL`/`SMOKE_DEMO_PASSWORD` solo en ese proceso y los borra al terminar → `npm run test:smoke` → **7 passed (17.0 s)**, `smoke exit=0` (incluye «dashboard, listados, persistencia de la sesión y cierre de sesión» con la cuenta demo, solo lectura). La contraseña no aparece en la salida ni en archivos.
Después de la smoke: `db query --read-only` → 1 usuario, 10 categorías, 9 suscripciones, 33 pagos; última modificación de suscripciones = hora de carga del script demo (la smoke no escribió nada).

### 2026-12-07 · Etapa 10 · Tarea 10.2 · Develop · Iteración 1 · Rama `feature/10-production-release`
Resultado: LISTO PARA REVISIÓN.
Comandos: lint/typecheck/format:check → 0; `npm run test` → 63 archivos, 1676 passed; `build` → 0; `npm version 1.0.0 --no-git-tag-version`; `git tag --list "v1*"` → vacío; tras los ajustes pedidos por el Orchestrator: `npx supabase config validate` → valid, `format:check` y `lint` → 0.
Notas: `DEPLOYMENT.md` (estado real, Auth con config mínima, §5.3 limitación del correo, incidencias de la CLI de Vercel, nota de Playwright en Windows), `PRODUCTION_CHECKLIST.md` (estado real con pendientes justificados; veredicto pendiente de Testing), `README.md` (URL, cuenta demo sin credenciales, limitación), `CHANGELOG.md` `[1.0.0] - 2026-12-07`, `ARCHITECTURE.md` §4.6/§14.1, comentario de `supabase/config.jsonc`; versión `1.0.0`.

### 2026-12-07 · Etapa 10 · Tarea 10.2 · Testing · Iteración 1 · Rama `feature/10-production-release`
Veredicto: **PASS** con 5 hallazgos menores (informe: `docs/test-reports/etapa-10-release-iter-1.md`).
Comandos: lint/typecheck/format:check → 0; `npm run test` → 1676 passed; `build` → 0; `SMOKE_BASE_URL=<producción> npm run test:smoke` (sin cuenta demo) → 7 passed, 1 skipped (con su test nuevo); `curl` → HSTS, CSP, XFO, nosniff, Referrer-Policy, Permissions-Policy, sin `X-Powered-By`; HTTP → 308 a https; `/` y privadas → 307 a `/login`; 404 propio; URL de despliegue → 302 al SSO de Vercel; consola de `/login`, `/register`, `/forgot-password` y cambio de tema → 0 violaciones de CSP y 0 errores; `npx vercel api /v9/projects/subscriptionhub-app` → nextjs, 24.x, `fra1`, `main`, Standard Protection, 3 variables solo Production; `npx vercel ls` → un único despliegue (producción, `main`, `d28a362`); `gh run view 47904672184` → success; `gh repo view` → PUBLIC; `supabase db query --read-only` → RLS + FORCE, 4 políticas por tabla, `anon`/`service_role` sin privilegios, 4 triggers, `search_path` vacío, 7 migraciones, 1 usuario confirmado, 9 suscripciones, 33 pagos; `db lint --remote --fail-on warning` → 0; `config diff --remote` (Auth declarado) → 0 actualizaciones; Gitleaks git/dir → solo el falso positivo conocido.
Hallazgos: R1 checklist §4 CI del push a `main` → OK; R2 checklist §8 repositorio público sin secretos → OK; R3 checklist §5 consola sin CSP → OK parcial; R4 DEPLOYMENT §6.1/§6.4 la región se fijó por la API, no en el panel; R5 checklist §6/§3 evidencias adicionales.
Test añadido: `tests/smoke/testing-console.spec.ts`.

### 2026-12-07 · Orchestrator · Verificación de rutas de Testing (tarea 10.2, iteración 1)
Comandos: hashes antes/después → solo `docs/test-reports/etapa-10-release-iter-1.md` y `tests/smoke/testing-console.spec.ts` → OK. Hallazgos menores R1–R5 reenviados a Develop para dejar la checklist exacta antes de integrar.

### 2026-12-07 · Etapa 10 · Tarea 10.2 · Develop · Iteración 2 · Rama `feature/10-production-release`
Resultado: LISTO PARA REVISIÓN. R1–R5 corregidos solo en documentación (checklist §3, §4, §5, §6, §8, §10; DEPLOYMENT §6.1, §6.4, §10; README sin cifra concreta de la smoke).
Comandos: `format:check` → 0; `lint` → 0.

### 2026-12-07 · Etapa 10 · Tarea 10.2 · Testing · Iteración 2 · Rama `feature/10-production-release`
Veredicto: **FAIL** (informe: `docs/test-reports/etapa-10-release-iter-2.md`). R1–R5 correctos; `format:check`, `lint`, `typecheck` → 0; `test` → 1676 passed; diff sin secretos.
Hallazgos: H1 [mayor] la checklist §4 afirma que no hubo run `pull_request` para el PR #36, y sí lo hubo: run 47904352749 (`pull_request`, `d0d04ac`), creado a las 19:51:32Z, después del merge (19:49:31Z), y cancelado (quality success; integración y E2E cancelados). H2 [menor] §11 lista §4 entre las comprobaciones pendientes.
Corrección del Orchestrator: la afirmación errónea procedía de la entrada «integración en `main` y primer despliegue» de este log (y del brief a Develop). En el momento del merge no existía ningún run `pull_request` (`gh run list` y la API no lo mostraban); GitHub lo creó con retraso, tras el merge, y quedó cancelado. La validación del código integrado sigue siendo el run `push` 47572749730 sobre el mismo commit.
Verificación de rutas de Testing: hashes → solo `docs/test-reports/etapa-10-release-iter-2.md` → OK.

### 2026-12-07 · Etapa 10 · Tarea 10.2 · Develop · Iteración 3 · Rama `feature/10-production-release`
Resultado: LISTO PARA REVISIÓN. H1 (checklist §4: run `pull_request` 47904352749 cancelado tras el merge; validación = run `push` 47572749730) y H2 (§11 sin §4) corregidos; sin otras menciones en el diff.
Comandos: `format:check` → 0; `lint` → 0.

### 2026-12-07 · Etapa 10 · Tarea 10.2 · Testing · Iteración 3 · Rama `feature/10-production-release`
Veredicto: **PASS** (informe: `docs/test-reports/etapa-10-release-iter-3.md`). H1 y H2 corregidos; ninguna repetición de la afirmación errónea; `format:check`, `lint`, `typecheck` → 0; `test` → 1676 passed; diff completo sin secretos ni credenciales demo.

### 2026-12-07 · Orchestrator · Verificación de rutas de Testing (tarea 10.2, iteración 3) y ROADMAP
Comandos: hashes → solo `docs/test-reports/etapa-10-release-iter-3.md` → OK; ROADMAP etapa 10 → criterios marcados, pendientes la integración de la release en `main` y el tag `v1.0.0`.

### 2026-12-07 · Orchestrator · Integración de `feature/10-production-release` (PR #37)
Comandos: `git diff --cached` → sin secretos, credenciales demo ni ref del proyecto; Gitleaks `--staged` → no leaks found; commit `f8c8e94` «docs: documentar producción y publicar la versión 1.0.0 (etapa 10)» (`Refs #33`); `git push -u origin feature/10-production-release` → OK; PR #37 → `develop`; CI run 47914492362 sobre `f8c8e94` → success (quality ✓; integración ✓; E2E ✓ 188 passed). «Solo `main` despliega» verificado: tras el push de la rama, `npx vercel ls subscriptionhub-app` sigue mostrando un único despliegue (producción, de `main`); `vercel.json` impide los despliegues de otras ramas.

### 2026-12-07 · Orchestrator · Integración de `feature/10-production-release` (PR #37, merge) y release 1.0.0
Comandos: CI run 47916663948 sobre `1859fcd` (con la entrada del log) → success; `gh pr merge 37 --merge` → `develop` = `c0e676e`. **Autorización explícita del usuario** para el PR `develop → main` y el tag: PR #38; CI `pull_request` run 47923917714 sobre `c0e676e` → success (3 jobs) y CI `push` run 47918768842 sobre `develop` → success; `gh pr merge 38 --merge` → `main` = `12a8f43`. Vercel: nuevo despliegue de producción `● Ready` (23 s) con alias `subscriptionhub-app.vercel.app` y la línea de validación de variables en el log; `SMOKE_BASE_URL=<producción> npm run test:smoke` → 7 passed, 1 skipped (sin cuenta demo). `git tag -a v1.0.0 12a8f43` (versión 1.0.0 en `package.json`) y `git push origin v1.0.0` → publicado. Issue #33 cerrada con comentario. Issue #34 (H4, menor) abierta.

### 2026-12-07 · Orchestrator · Etapa 11 — preparación
Comandos: `git status` → limpio; `git fetch --tags` → `origin/main` = `12a8f43` (tag `v1.0.0`), `origin/develop` = `c0e676e`; `git log origin/develop..origin/main` → solo los merge commits de integración en `main` (`04cda6f`, `d28a362`, `12a8f43`), `git diff --stat origin/develop origin/main` → vacío (mismo contenido); PRs abiertos: ninguno; issues abiertas: #34 (menor). `git switch -c feature/11-final-delivery develop`; `git merge --no-ff origin/main` → merge sin cambios de contenido que incorpora a la rama la historia de `main` (sincronización segura, sin force push ni reescritura).

### 2026-12-07 · Etapa 11 · Tarea 11.2 · Testing · Iteración 1 · Rama `feature/11-final-delivery`
Veredicto (auditoría de requisitos): **PASS** (informe: `docs/test-reports/etapa-11-audit-iter-1.md`). Ejecutada en paralelo con Develop (tarea 11.1), sin `build`, E2E, integración ni `db reset` para no interferir.
Comandos: `gh repo view` → PUBLIC; `gh run view` 47904672184, 47923917714 (PR #38) y 47927900509 (push a `main` `12a8f43`) → success (1676 unitarias, cobertura 99,79 % líneas, pgTAP 133, integración 404, E2E 188, `test:dev` 9, 0 vulnerabilidades); `curl` anónimo a producción y a GitHub (repo y Markdown de agentes → 200); `vercel api` (GET) → nextjs, 24.x, `fra1`, plan hobby; `supabase projects list` / `db query --read-only` → cuenta demo confirmada, 10/9/33; Gitleaks git/dir → solo el falso positivo conocido; `typecheck` → 0; `test:smoke` sin cuenta demo → 7 passed, 10 skipped.
Resultado: `REQUIREMENTS_TRACEABILITY.md` §1–§3 (R01–R17: 15 PASS, 0 FAIL, 3 PENDING justificados: R15 login demo, R17 formulario, R-DOC README final); `QA_REPORT.md` §0 resumen ejecutivo (local/CI/producción); nuevo `tests/smoke/testing-demo-tour.spec.ts` (9 pruebas de solo lectura con la cuenta demo).
Hallazgos menores: H1 spec demo no ejecutado con sesión; H2 plan Free de Supabase sin confirmación por CLI (evidencia indirecta `entitlement_required`); H3 cambios de Develop fuera del alcance listado (`src/lib/supabase/env.ts`, `supabase/seed.sql`, `.env.example`) a revisar; H4 `main` local desactualizado → `git fetch origin main:main` → `12a8f43`.

### 2026-12-07 · Etapa 11 · Tarea 11.1 · Develop · Iteración 1 · Rama `feature/11-final-delivery`
Resultado: LISTO PARA REVISIÓN.
Comandos: lint/typecheck/format:check → 0; `npm run test` → 63 archivos, 1676 passed; `test:coverage` → 0 (99,79 % líneas); `build` → 0; script de capturas sin variables → falla limpio («Falta SMOKE_BASE_URL…»); listas de E2E/smoke/dev sin el script de capturas. No ejecutados: `test:integration`, `test:e2e`, `test:db`, `test:dev` (para no interferir con Testing en paralelo; quedan para la revisión final).
Notas: README reescrito (agentes con Mermaid, arquitectura, ER, testing con origen de cada cifra, credenciales en privado); `docs/LOCAL_DEVELOPMENT.md` (contenido detallado del README anterior); `AGENT_WORKFLOW.md` revisado (§3 uso real de subagentes); nuevos `AGENT_EVIDENCE.md` (5 casos reales: etapa 3 H1, etapa 6 H1, etapa 9 QA-001 y QA-014, etapa 10 H1), `PROJECT_SUMMARY.md`, `ARCHITECTURAL_DECISIONS.md` (14), `INTERVIEW_GUIDE.md`, `DELIVERY.md`; script de capturas de solo lectura (`playwright.screenshots.config.ts`, `tests/screenshots/capture-production.spec.ts`, `npm run screenshots:production`); ajustes menores en ARCHITECTURE, DESIGN_SYSTEM, `.env.example` (comentario), `src/lib/supabase/env.ts` (texto del mensaje de error) y comentario de `supabase/seed.sql`. Orchestrator: ROADMAP etapa 11 → rama `feature/11-final-delivery`.

### 2026-12-07 · Orchestrator · Etapa 11 — capturas reales y recorrido de la cuenta demo en producción
Acciones del usuario: ejecutó en su terminal un script temporal (fuera del repositorio) que pide la contraseña demo con `Read-Host -AsSecureString` y define las variables `SMOKE_*` solo en ese proceso.
Comandos: `npm run screenshots:production` → 1 passed, 8 PNG en `docs/screenshots/production/` (33–161 KB); `npm run test:smoke` con la cuenta demo → **17 passed (28.9 s)** (incluye `tests/smoke/testing-demo-tour.spec.ts`: URL de producción, dashboard, suscripciones, categorías, pagos, consola sin CSP en privadas, modo oscuro, móvil 390 px, cierre de sesión y rutas protegidas). `db query --read-only` → 1 usuario, 10 categorías, 9 suscripciones, 33 pagos, última modificación = carga del script demo (sin escrituras).
Ajuste: `07-register-payment-dialog.png` mostraba la fecha del `<input type="date">` en formato en-US (Chromium usa el idioma de la interfaz, no el `locale` del contexto); Develop añadió `--lang=es-ES` a `playwright.screenshots.config.ts` (typecheck/lint/format → 0; README: 93 enlaces relativos sin roturas); el usuario repitió `npm run screenshots:production` → 1 passed, fecha `08/12/2026`.

### 2026-12-07 · Etapa 11 · Revisión final · Testing · Iteración 1 · Rama `feature/11-final-delivery`
Veredicto: **PASS** (informe: `docs/test-reports/etapa-11-final-iter-1.md`).
Comandos: `npm ci` → 0 (0 vulnerabilidades); `lint`/`typecheck`/`format:check` → 0; `test` → 63 archivos, 1676 passed; `test:coverage` → 99,79 / 97,89 / 100 / 100; `npm audit` y `npm audit --omit=dev` → 0; `supabase db reset` → 0; `db lint --fail-on warning` → 0; `test:db` → pgTAP 133 PASS; `test:integration` → 22 archivos, 404 passed; `build` → 0; `test:e2e` (puerto 3201) → 188 passed; `test:dev` → 9 passed; instalación desde un clon limpio (`npm ci`, `build`, `next start -p 3303`) → `/login` 200, `/dashboard` 307; `test:smoke` contra esa instalación con la cuenta ficticia del seed → 16 passed, 1 skipped (HTTPS); `test:smoke` contra producción sin cuenta demo → 7 passed, 10 skipped; `db query --read-only` → 1/10/9/33 y 0 sesiones; `curl` anónimo + `gh repo view` → 200, PUBLIC; Gitleaks historial y directorio → solo el falso positivo conocido (`tests/unit/secret-redaction.test.ts:11`) y archivos ignorados; comprobador de enlaces (64 `.md`) → 0 rotos; Mermaid (4 diagramas) → 0 errores; 8 capturas revisadas → sin datos sensibles.
Hallazgos menores: M1 cifras «37 revisiones» sin alcance y fila de smoke desactualizada; M2 dos referencias a secciones del README; M3 marcador `dd/mm/yyyy` en inglés en `06-payments.png` → **aceptado por el Orchestrator como cosmético** (corregirlo exigiría repetir las capturas con la contraseña demo).
Verificación de rutas de Testing: hashes → `docs/QA_REPORT.md`, `docs/REQUIREMENTS_TRACEABILITY.md`, `docs/test-reports/etapa-11-{audit,final}-iter-1.md`, `tests/helpers/test-env.ts`, `tests/visual/capture.mts` (solo comentarios) → OK.

### 2026-12-07 · Etapa 11 · Revisión final · Develop · Iteración 2
Resultado: LISTO PARA REVISIÓN. M1 (cifras con alcance «hasta la etapa 10»; smoke 17 passed con demo, 7/10 sin ella) y M2 corregidos en README, AGENT_WORKFLOW, PROJECT_SUMMARY, DELIVERY, INTERVIEW_GUIDE, ARCHITECTURAL_DECISIONS, DEPLOYMENT, `.env.test.example` y comentario de `playwright.screenshots.config.ts`.
Comandos: `format:check` → 0; `lint` → 0; enlaces de los 7 `.md` modificados → 180, 0 rotos.

### 2026-12-07 · Etapa 11 · Revisión final · Testing · Iteración 2
Veredicto: **PASS** (informe: `docs/test-reports/etapa-11-final-iter-2.md`). Sin cambios en código ejecutable (diff de `src/`, `seed.sql`, `package.json` idéntico a la iteración 1), por lo que los resultados de la suite de la iteración 1 siguen vigentes.
Comandos: `format:check`/`lint`/`typecheck` → 0; enlaces (65 `.md`) → 0 rotos; Mermaid → 0 errores; recuento de `docs/test-reports/` → 37 informes hasta la etapa 10 (11 FAIL / 26 PASS).
Hallazgos menores: M4 `DEPLOYMENT.md` §10 con «8 tests»; M5 tabla de smoke de `PRODUCTION_CHECKLIST.md` sin fecha.
Verificación de rutas de Testing: hashes → `docs/QA_REPORT.md`, `docs/REQUIREMENTS_TRACEABILITY.md`, `docs/test-reports/etapa-11-final-iter-2.md` → OK.

### 2026-12-07 · Etapa 11 · Revisión final · Develop · Iteración 3
Resultado: LISTO PARA REVISIÓN. M4 y M5 corregidos (`docs/DEPLOYMENT.md`, `docs/PRODUCTION_CHECKLIST.md`); recuento con `playwright test --config playwright.smoke.config.ts --list` → 17 tests (7 sin sesión, 10 con la cuenta demo).
Comandos: `format:check` → 0; `lint` → 0; enlaces → 0 rotos.

### 2026-12-07 · Etapa 11 · Revisión final · Testing · Iteración 3
Veredicto: **PASS** (informe: `docs/test-reports/etapa-11-final-iter-3.md`). Sin hallazgos abiertos.
Comandos: `--list` → 17 tests in 3 files; `format:check`/`lint` → 0; enlaces (66 `.md`) → 0 rotos; solo cambiaron los dos documentos.
Verificación de rutas de Testing: hashes → `docs/QA_REPORT.md`, `docs/REQUIREMENTS_TRACEABILITY.md`, `docs/test-reports/etapa-11-final-iter-3.md` → OK.

### 2026-12-07 · Orchestrator · Cierre de la etapa 11
ROADMAP: etapas 0–11 completadas; etapa 10 actualizada (release integrada en `main`, tag `v1.0.0`).
Comandos: `git diff --cached` (grep de ref, claves, JWT, tokens y contraseñas) → solo menciones textuales; Gitleaks `--staged` → no leaks found.
Estado de la entrega: **técnicamente preparado para entregar** (producción, cuenta demo, repositorio público y documentación verificados). **Formulario de entrega de Speed Paradigm: no enviado** — lo envía el usuario, junto con las respuestas a las cuatro preguntas y las credenciales demo por vía privada. La integración de `develop` en `main` queda sujeta a su autorización explícita.

### 2026-12-07 · Orchestrator · Integración de `feature/11-final-delivery` (PR #40)
Comandos: commit `df80ff3` «docs: entrega final del proyecto (etapa 11)» (`Refs #39`); `git push -u origin feature/11-final-delivery` → OK; PR #40 → `develop`; CI run 47950663590 (`pull_request`, `df80ff3`) → success (quality ✓; integración ✓ 404 passed; E2E ✓, `test:dev` 9 passed).

### 2026-12-07 · Orchestrator · Integración de la etapa 11 en `develop` (PR #40) y en `main` (PR #41)
Comandos: CI run 47952360849 sobre `89cfefd` (con la entrada del log) → success; `gh pr merge 40 --merge` → `develop` = `18c829e`. **Autorización explícita del usuario** para `develop → main`: PR #41; CI `pull_request` run 47954111913 y CI `push` run 47953997621 sobre `18c829e` → success (3 jobs); `gh pr merge 41 --merge` → `main` = `2dda324`; CI `push` run 47955685724 sobre `main` → success (3 jobs). Vercel: nuevo despliegue de producción `● Ready` (27 s) con alias `subscriptionhub-app.vercel.app`; `curl` → `/login` 200, `/dashboard` 307 → `/login`; `SMOKE_BASE_URL=<producción> npm run test:smoke` → 7 passed, 10 skipped (sin cuenta demo). `curl` anónimo a `raw.githubusercontent.com/.../main/` → 200 para README, CLAUDE.md, `.claude/agents/{develop,testing}.md`, AGENT_WORKFLOW, AGENT_EVIDENCE, DELIVERY, INTERVIEW_GUIDE y capturas. Tag `v1.0.0` sin cambios (`12a8f43`). Issue #39 cerrada con comentario.
Estado: **técnicamente preparado para entregar**; **formulario de entrega de Speed Paradigm no enviado** (lo envía el usuario).

### 2026-12-08 · Issue #34 · Develop · Iteración 1 · Rama `fix/updated-at-microseconds`
Resultado: LISTO PARA REVISIÓN. `src/features/subscriptions/latest.ts`: nueva `timestampMicros` (comparación de `updated_at` con precisión de microsegundos) usada por `isNewer`; 9 tests unitarios nuevos (2 fallan con la implementación anterior, comprobado).
Comandos: `lint`/`typecheck`/`format:check` → 0; `test` → 1685 passed; `test:coverage` → 0 (99,79 % sentencias).

### 2026-12-08 · Issue #34 · Testing · Iteración 1
Veredicto: **FAIL** (informe: `docs/test-reports/fix-34-updated-at-iter-1.md`). H1 [mayor] cadenas con doble fracción (`…21.123.456Z`) aceptadas como válidas cuando `Date.parse` las rechaza (regresión del criterio de validez); H2 [menor] límite de enteros seguros (~año 2255), sin acción. Tests de regresión de H1 añadidos por Testing.
Comandos: `lint`/`typecheck`/`format:check` → 0; `test` → 1686 passed, 2 failed (H1); `db reset` → 0; `test:integration` → 404 passed; `build` → 0; `npm audit --omit=dev` → 0. **E2E no válido**: la fila «140 passed, exit 0» del informe es incorrecta (exit de `tail`, resumen recortado y un `build` lanzado en paralelo); anulada y repetida en la iteración 2 (ver abajo).
Verificación de rutas de Testing: hashes → `tests/unit/subscription-latest.test.ts`, `docs/test-reports/fix-34-updated-at-iter-1.md` → OK.

### 2026-12-08 · Issue #34 · Develop · Iteración 2
Resultado: LISTO PARA REVISIÓN. H1 corregido (validación previa de la cadena completa con `Date.parse` y patrón que solo admite zona horaria tras la fracción); H2 documentado en el comentario.
Comandos: `lint`/`typecheck`/`format:check` → 0; `test` → 1688 passed; `test:coverage` → 0 (99,69 % sentencias).

### 2026-12-08 · Issue #34 · Testing · Iteración 2
Veredicto: **PASS** (informe: `docs/test-reports/fix-34-updated-at-iter-2.md`). H1 resuelto; sin hallazgos nuevos; 2 tests adicionales de casos límite.
Comandos: `lint`/`typecheck`/`format:check` → 0; `test` → 1690 passed; `test:coverage` → 99,69 / 97,79 / 100 / 100 (`lib/domain` 99,16 / 94,28); `db reset` → 0; `test:integration` → 404 passed; `build` → 0; `playwright test --list` → 188 tests in 24 files; `test:e2e` (puerto 3201, sin nada en paralelo) → **188 passed (4.9 m)**, exit 0; `npm audit --omit=dev` → 0.
Verificación de rutas de Testing: hashes → `tests/unit/subscription-latest.test.ts`, `docs/test-reports/fix-34-updated-at-iter-2.md` → OK.

### 2026-12-08 · Orchestrator · Integración de `fix/updated-at-microseconds` (PR #43)
Comandos: `git diff --cached` → sin secretos; Gitleaks `--staged` → no leaks found; commit `4b13008` «fix: comparar updated_at con precisión de microsegundos» (`Closes #34`); `git push -u origin fix/updated-at-microseconds` → OK; PR #43 → `develop`; CI run 48175810823 sobre `4b13008` → success (3 jobs).

### 2026-12-10 · Orchestrator · Etapa 12 — preparación
Petición del usuario: modo demo para portafolio (opción «usuario temporal anónimo»). Comandos: `git switch -c feature/12-demo-mode` desde `develop` (`9937b79`); `gh issue create` → #45; ROADMAP: etapa 12 con criterios. Publicación en producción excluida hasta autorización del usuario (después de la evaluación de Speed Paradigm).

### 2026-12-10 · Etapa 12 · Develop · Iteración 1 · Rama `feature/12-demo-mode`
Resultado: LISTO PARA REVISIÓN. Migración `20261210120000_demo_mode.sql` (`public.create_demo_data()` SECURITY DEFINER solo para anónimos, idempotente; `private.purge_expired_demo_users()` sin permisos de API; tarea `pg_cron` horaria); `config.jsonc` (anónimos activos, `rate_limit.anonymous_users` 300 en local); `src/features/demo/` (Server Action `startDemo`, botón «Probar demo», aviso de modo demo); ajustes en login/registro, layout privado, menú de usuario, cierre de sesión (`next=register`) y recuperación de contraseña; tests pgTAP (40), integración (16), E2E (9) y unitarios; documentación (README, ARCHITECTURE D19/§15, ADR-15, DEPLOYMENT §15 no aplicada, SECURITY_REVIEW §12).
Comandos: `lint`/`typecheck`/`format:check` → 0; `test` → 1729 passed; `test:coverage` → 0; `db reset` → 0; `db lint` → sin errores; `test:db` → 173 PASS; `test:integration` → 420 passed; `build` → 0; `test:e2e` 1.ª ejecución → 196 passed, 1 failed (test de Testing que exige un único `form` en `/login`; corregido en el código, botón `type="button"`), 2.ª ejecución → 197 passed, exit 0; `test:dev` → 9 passed.

### 2026-12-10 · Etapa 12 · Testing · Iteración 1
Veredicto: **PASS** (informe: `docs/test-reports/etapa-12-demo-iter-1.md`).
Comandos: `npm ci` → 0; `lint`/`typecheck`/`format:check` → 0; `test` → 1729 passed; `test:coverage` → 0; `db reset` → 0; `db lint --fail-on warning` → 0; tipos regenerados idénticos; `test:db` → 173 PASS; `test:integration` → 420 passed; `build` → 0; `test:e2e` (puerto 3201) → 207 passed (10 nuevos de Testing en `demo-security.spec.ts`); `test:dev` → 10 passed; `npm audit --omit=dev` → 0; Gitleaks (dir, 36 archivos) → sin fugas.
Hallazgos menores: H1 límite de tasa de anónimos contado contra la IP de Vercel (abuso → demo sin servicio una hora) → **aceptado por el Orchestrator como riesgo conocido**, decisión (mantener / sesión desde el cliente / CAPTCHA) antes de publicar; H2 comentario de la migración cita un archivo inexistente; H3 `main` local desactualizado → `git fetch origin main:main` → `47078d0`.
Verificación de rutas de Testing: hashes → `tests/e2e/demo-security.spec.ts`, `tests/dev/dev-validation.spec.ts`, `docs/TESTING_GUIDELINES.md`, `docs/SECURITY_REVIEW.md`, `docs/test-reports/etapa-12-demo-iter-1.md` → OK.

### 2026-12-10 · Etapa 12 · Develop · Iteración 2
Resultado: LISTO PARA REVISIÓN. H2 corregido (solo comentario); H1 documentado como riesgo conocido y decisión pendiente en README y DEPLOYMENT §15.
Comandos: `db reset` → 0; `test:db` → 173 PASS; `format:check` → 0; `lint` → 0.

### 2026-12-10 · Etapa 12 · Testing · Iteración 2
Veredicto: **PASS** (informe: `docs/test-reports/etapa-12-demo-iter-2.md`). SQL idéntico salvo comentarios; documentación coherente con SECURITY_REVIEW §12. Sin código ejecutable cambiado: siguen vigentes los resultados de la iteración 1.
Comandos: `format:check`/`lint`/`typecheck` → 0; `db reset` → 0; `test:db` → 173 PASS; enlaces (4 `.md`) → 107, 0 rotos.
Observaciones menores sin cambios: matiz de «tope global» (Vercel puede salir por varias IP) y de la alternativa (a) (sin tope total), recogidos en SECURITY_REVIEW §12.
Verificación de rutas de Testing: hashes → solo `docs/test-reports/etapa-12-demo-iter-2.md` → OK.

### 2026-12-10 · Orchestrator · CI del PR #46 (primer intento)
Comandos: commit `fe802e4` «feat: modo demo con usuario temporal anónimo (etapa 12)» (`Refs #45`; Gitleaks `--staged` → no leaks found); PR #46 → `develop`; CI run 48626097319 → **failure**: quality ✓, integración ✓, E2E «204 passed, 3 flaky» → exit 1 por `failOnFlakyTests` (`demo.spec.ts:127` oscuro y `ux.spec.ts:354` claro/oscuro: `color-contrast: .border-border`); el runner se apagó después. Se devuelve a Develop como FAIL.

### 2026-12-10 · Etapa 12 · Develop · Iteración 3
Resultado: LISTO PARA REVISIÓN. Causa reproducida (spec temporal, CPU ×8 por CDP: 2/10 fallos): «Probar demo» desactivado hasta hidratar con `disabled:opacity-50` + transición; axe medía el contraste a mitad de la transición. Corrección en `demo-button.tsx`: desactivado solo con `isPending` (bloqueo síncrono de doble clic conservado); ARCHITECTURE §15.1.
Comandos: `lint`/`typecheck`/`format:check` → 0; `test` → 1729 passed; `build` → 0; tests afectados `--repeat-each=10` → 40 passed; sonda CPU ×8 → 20/20; `test:e2e` → 207 passed, 0 flaky.

### 2026-12-10 · Etapa 12 · Testing · Iteración 3
Veredicto: **PASS** (informe: `docs/test-reports/etapa-12-demo-iter-3.md`).
Comandos: `lint`/`typecheck`/`format:check` → 0; `test` → 1729 passed; `test:coverage` → 0; `build` → 0; `test:e2e` → 209 passed, 0 flaky; tests afectados `--repeat-each=25 --workers=4` → 100 passed; `test:dev` → 10 passed; sonda CPU ×8 → «Probar demo» 0/60 fallos.
Hallazgo H1 [menor]: el `SubmitButton` de los formularios de acceso tiene la misma carrera (sonda: 2/90 en `/register` claro) → el Orchestrator decide corregirlo en esta rama por el riesgo de romper la CI.
Verificación de rutas de Testing: hashes → `tests/e2e/testing-demo-hydration.spec.ts`, `docs/TESTING_GUIDELINES.md`, `docs/test-reports/etapa-12-demo-iter-3.md` → OK.

### 2026-12-10 · Etapa 12 · Develop · Iteración 4
Resultado: LISTO PARA REVISIÓN. `submit-button.tsx`: mantiene `disabled={pending || !ready}` (sin envío antes de hidratar) y añade `disabled:opacity-100` cuando la causa es solo `!ready`; ARCHITECTURE §4.8.
Comandos: `lint`/`typecheck`/`format:check` → 0; `test` → 1729 passed; `test:coverage` → 0; `build` → 0; sonda CPU ×8 (3 pantallas × 2 temas × 15) → 90 passed, 0 infracciones; `test:e2e` → 209 passed; `test:dev` → 10 passed.

### 2026-12-10 · Etapa 12 · Testing · Iteración 4
Veredicto: **PASS** (informe: `docs/test-reports/etapa-12-demo-iter-4.md`). Sin envío antes de hidratar (también con Intro, sin JS); con `pending` sigue atenuado; accesibilidad aceptable.
Comandos: `lint`/`typecheck`/`format:check` → 0; `test` → 1729 passed; `test:coverage` → 0; `build` → 0; `test:e2e` → 211 passed, 0 flaky; tests de axe de acceso `--repeat-each=25 --workers=4`: 1.ª ejecución 146 passed, 4 failed (timeouts simultáneos en la repetición 21 por ~34 min de suspensión del equipo, sin infracciones de axe; no válida), 2.ª ejecución → 150 passed, exit 0; `test:dev` → 10 passed; sonda CPU ×8 → 0/150 infracciones.
Hallazgos: H1 [menor] sin JS el botón de `/register` parece activo pero no envía (aceptado: la app requiere JS); observación previa a la etapa 12 (error de red en la Server Action del login → error boundary) → issue #47.
Verificación de rutas de Testing: hashes → `tests/e2e/testing-demo-hydration.spec.ts`, `docs/TESTING_GUIDELINES.md`, `docs/test-reports/etapa-12-demo-iter-4.md` → OK.

### 2026-12-10 · Orchestrator · CI del PR #46 (segundo intento)
Comandos: Gitleaks `--staged` → no leaks found; commit `ada457a` «fix: evitar el cambio de opacidad de los botones al hidratar» (`Refs #45`); push; CI run 48675753787 sobre `ada457a` → success (quality ✓; integración ✓; E2E ✓). Nota: el repositorio de GitHub pasó de `ncoluccio/SubscriptionHub` a `nicolasmcoluccio/SubscriptionHub` (cambio de usuario; la URL antigua redirige); los enlaces de la documentación se actualizan en una rama `fix/` aparte.

### 2026-12-11 · Orchestrator · Integración de la etapa 12 en `develop` (PR #46)
Comandos: commit `b6e03b9` (entrada del log de la CI); CI run 48677327553 → success; `gh pr merge 46 --merge` → `develop` = `4f37b7c`. Publicación en producción pendiente (DEPLOYMENT §15 y autorización del usuario).

### 2026-12-11 · Fix · Nuevo propietario del repositorio · Develop · Iteración 1 · Rama `fix/github-repo-owner`
Contexto: el usuario transfirió el repositorio a su cuenta personal (`nicolasmcoluccio/SubscriptionHub`); la cuenta `ncoluccio` conserva permiso WRITE (`gh repo view --json viewerPermission`).
Resultado: LISTO PARA REVISIÓN. 5 líneas actualizadas (README:229 y :316, DELIVERY:10 y :14, INTERVIEW_GUIDE:67). Comandos: `format:check` → 0; `lint` → 0; enlaces → 0 rotos.

### 2026-12-11 · Fix · Nuevo propietario del repositorio · Testing · Iteración 1
Veredicto: **PASS** (informe: `docs/test-reports/fix-github-repo-owner-iter-1.md`). R13 y R14 de `REQUIREMENTS_TRACEABILITY.md` actualizados.
Comandos: `git grep ncoluccio` → solo líneas históricas del log; `gh repo view` → PUBLIC, owner `nicolasmcoluccio`; `curl` anónimo → 200 (repo, README, CLAUDE.md, agentes y directrices); URL antigua → 301 al nuevo propietario; `format:check`/`lint` → 0; enlaces (157) → 0 rotos. Sin código ejecutable: no aplican test/E2E/build.
Hallazgos menores: H1 `git remote` local apunta a la URL antigua (funciona por la redirección; el cambio de configuración local queda para el usuario); H2 `DELIVERY.md`/`INTERVIEW_GUIDE.md` citan `12a8f43` como commit desplegado (fuera de alcance).
Verificación de rutas de Testing: hashes → `docs/REQUIREMENTS_TRACEABILITY.md`, `docs/test-reports/fix-github-repo-owner-iter-1.md` → OK.

### 2026-12-11 · Orchestrator · Integración de `fix/github-repo-owner` (PR #48) y PR #49
Comandos: commit `ac8e01d` (Gitleaks `--staged` → no leaks found); PR #48 → `develop`; CI run 48679688388 → success; `gh pr merge 48 --merge` → `develop` = `ce90339`. PR #49 (`develop` → `main`, etapa 12 + nuevo propietario): CI `pull_request` y `push` sobre `ce90339` → success. El merge en `main` lo hará el propietario del repositorio a mano.

### 2026-12-11 · Orchestrator · Modo demo: configuración del Supabase de producción (DEPLOYMENT §15, pasos 1–3)
**Autorización explícita del usuario** («Sí, prepáralo»), tras explicarle el riesgo del límite de tasa contado contra la IP de Vercel.
Comandos: `npx supabase db push --remote=<ref> --dry-run` → solo `20261210120000_demo_mode.sql`; `db push --remote=<ref> --yes` → aplicada; `db query --read-only` → `cron.job` `purge-expired-demo-users` (`17 * * * *`, `postgres`, activo), `create_demo_data` SECURITY DEFINER (EXECUTE `authenticated` sí, `anon` no), `purge_expired_demo_users` SECURITY DEFINER (sin EXECUTE para `anon`/`authenticated`), datos 1 usuario / 0 anónimos / 9 suscripciones / 33 pagos (sin cambios). Configuración mínima temporal fuera del repositorio (`auth.enable_anonymous_sign_ins = true`, `auth.rate_limit.anonymous_users = 30`): `config diff` → 1 actualización; `config push --yes` → «1 property pushed»; `config diff` posterior → 0; carpeta temporal borrada. Código del modo demo aún no desplegado (PR #49 pendiente del propietario).

### 2026-12-11 · Fix · Estado del modo demo en producción · Develop · Iteración 1 · Rama `fix/demo-production-status`
Resultado: LISTO PARA REVISIÓN. DEPLOYMENT §15 (estado real con evidencia, `<ref>`, pendientes), README, SECURITY_REVIEW §12 (cabecera) y ADR-15. Comandos: `format:check` → 0; `lint` → 0; enlaces → 0 rotos.

### 2026-12-11 · Fix · Estado del modo demo en producción · Testing · Iteración 1
Veredicto: **PASS** (informe: `docs/test-reports/fix-demo-production-status-iter-1.md`). Verificación independiente de solo lectura en producción: migración aplicada, `cron.job` activo y **1 ejecución `succeeded`** (11/12 08:17 UTC), privilegios correctos, recuentos 1/0/10/9/33, `config diff` → 0 actualizaciones; `/login` de producción → 200 sin «Probar demo» (código no desplegado). `format:check`/`lint` → 0; enlaces (112) → 0 rotos. SECURITY_REVIEW §12: valoración de Testing actualizada.
Hallazgos menores aceptados: H1 el bloque «Pendiente» de DEPLOYMENT §15 pide ver la primera ejecución del cron, que ya consta (queda pendiente ver un borrado real tras el despliegue); H2 `git remote` local con el propietario antiguo (configuración local del usuario).
Verificación de rutas de Testing: hashes → `docs/SECURITY_REVIEW.md`, `docs/test-reports/fix-demo-production-status-iter-1.md` → OK.

### 2026-12-11 · Orchestrator · Despliegue de producción tras el cambio de propietario
El merge del PR #49 en `main` (`c6198b1`, hecho a mano por el propietario) no se desplegó: la integración de Vercel seguía ligada al propietario anterior del repositorio. El propietario reconectó `nicolasmcoluccio/SubscriptionHub` en Vercel y lanzó el despliegue. Comprobado: estado de commit `Vercel success` en `main`; `/login` de producción → muestra «Probar demo». El flujo completo de la demo en producción no se ha ejecutado desde aquí.

### 2026-12-11 · Fix · Issue #47 (error de red en formularios de acceso) · Develop · Iteración 1 · Rama `fix/auth-network-error`
Resultado: LISTO PARA REVISIÓN. `use-auth-form.ts` envuelve la acción de `useActionState` con `callAction`; `actions.ts` solo cambia tipos de retorno; nuevo E2E `auth-network-error.spec.ts` (4 tests); ARCHITECTURE y DESIGN_SYSTEM. Comandos: `lint`/`typecheck`/`format:check` → 0; `test` → 1729; `test:coverage` → 0; `build` → 0; `test:e2e` → 215 passed; `test:dev` → 10 passed; spec nuevo sin `callAction` → 4 failed (detecta la regresión).

### 2026-12-11 · Fix · Issue #47 · Testing · Iteración 1
Veredicto: **PASS** (informe: `docs/test-reports/fix-auth-network-error-iter-1.md`). `lint`/`typecheck`/`format:check` → 0; `test` → 1729; `test:coverage` → 0; `build` → 0; `test:e2e` → 216 passed; `test:dev` → 10 passed; 5 specs de red caída sin `callAction` (cambio temporal restaurado, sha256 idéntico) → 5 failed. Test añadido: `testing-auth-network-reset.spec.ts`. Hallazgo H1 [menor]: el comentario y ARCHITECTURE atribuían redirect al registro → devuelto a Develop.
Verificación de rutas de Testing: hashes → `docs/test-reports/fix-auth-network-error-iter-1.md`, `tests/e2e/testing-auth-network-reset.spec.ts` → OK.

### 2026-12-11 · Fix · Issue #47 · Develop · Iteración 2
Resultado: LISTO PARA REVISIÓN. H1 corregido (solo texto en `use-auth-form.ts:38` y ARCHITECTURE). `lint`/`typecheck`/`format:check` → 0; `test` → 1729.

### 2026-12-11 · Fix · Issue #47 · Testing · Iteración 2
Veredicto: **PASS** (informe: `docs/test-reports/fix-auth-network-error-iter-2.md`). `lint`/`typecheck`/`format:check` → 0; `test` → 1729; `build` → 0; 5 specs de red caída → 5 passed. Sin hallazgos.
Verificación de rutas de Testing: hashes → `docs/test-reports/fix-auth-network-error-iter-2.md` → OK.

### 2026-12-11 · Orchestrator · Integración de `fix/auth-network-error` (PR #51)
Commit `f5cf788` (Gitleaks `--staged` → no leaks found); PR #51 → `develop`; CI run 48766765080 → success.
