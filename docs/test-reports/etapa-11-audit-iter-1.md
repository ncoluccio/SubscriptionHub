## Informe Testing
Veredicto: PASS (de la auditoría de requisitos; no de la etapa 11 completa)
Tarea: 11.2 «Auditoría final de requisitos y consolidación de resultados» (issue #39)
Iteración: 1
Rama revisada: feature/11-final-delivery
Commit base (HEAD): 14efcc4. Estado del árbol: cambios sin commit de Develop, que trabaja en paralelo (`README.md`, `docs/AGENT_WORKFLOW.md`, `docs/ARCHITECTURE.md`, `package.json`, `.env.example`, `src/lib/supabase/env.ts`, `supabase/seed.sql`; nuevos: `docs/AGENT_EVIDENCE.md`, `ARCHITECTURAL_DECISIONS.md`, `DELIVERY.md`, `INTERVIEW_GUIDE.md`, `LOCAL_DEVELOPMENT.md`, `PROJECT_SUMMARY.md`, `playwright.screenshots.config.ts`, `tests/screenshots/`). También `docs/DEVELOPMENT_LOG.md`, del Orchestrator. Ninguno se revisa en esta tarea. Por último, los archivos de Testing listados al final.

El árbol confirmado de `HEAD` es idéntico al de `origin/main` = tag `v1.0.0` = `12a8f43` (`git diff origin/main HEAD --stat` vacío). La auditoría de R01–R17 se refiere a ese código y a lo desplegado.

Por indicación del brief no he ejecutado `build`, `test:e2e`, `test:integration`, `test:dev` ni `db reset`. Todo lo que he hecho contra producción y servicios externos ha sido de solo lectura (GET, `--read-only`). No he leído `.env.local` ni `.env.test.local`, no he usado el puerto 3000 y no queda ningún servidor en marcha.

### Comprobaciones ejecutadas (salida real)
| Comando | Resultado | Detalle |
|---|---|---|
| `git branch --show-current` | OK | `feature/11-final-delivery` (ni `main` ni `develop`) |
| `git log --oneline develop..HEAD` | OK | 4 commits: `14efcc4` (sincronización de `main`), `12a8f43` (PR #38), `d28a362` (PR #36) y `04cda6f`, todos de `main` |
| `git rev-parse main` / `origin/main` / `v1.0.0` | OK, con observación | `origin/main` = `v1.0.0` = `12a8f43`, como dice el brief. El `main` **local** sigue en `04cda6f` («behind 51»): solo es la referencia local desactualizada, ya anotada en la etapa 10. `git diff develop origin/main --stat` vacío |
| `git diff develop...HEAD --stat` / `git diff --stat` | OK | Sin cambios confirmados propios de la rama respecto a `main`; los cambios sin commit son los de Develop y los míos |
| `git ls-files \| grep -E '(^\|/)\.env'` | OK | Solo `.env.example` y `.env.test.example` |
| `gh repo view --json visibility,isPrivate` | OK | `PUBLIC`, `isPrivate: false`, rama por defecto `main` |
| `gh run view 47904672184` | OK | `push` a `main`, `d28a362`, success, 3/3 jobs en success |
| `gh run view 47923917714` (+ `--log`) | OK | `pull_request` #38, `c0e676e`, success, 3/3 jobs. Unitarias 1676, cobertura 99,79/97,89/100/100, pgTAP 133 PASS, integración 404, E2E 188 passed, `test:dev` 9 passed, `npm ci` sin vulnerabilidades |
| `gh run list --branch main` + `gh run view 47927900509` (+ `--log`) | OK | `push` a `main` tras el PR #38, `12a8f43`, success, 3/3 jobs. Mismas cifras que el PR. Sin omitidas, *flaky* ni fallidas |
| `curl` anónimo a producción | OK | `/login` y `/register` 200; `/` y `/dashboard` 307 → `/login`; `/subscriptions` 307 → `/login?next=%2Fsubscriptions`; `/no-existe` 404; `http` 308 → `https`. HSTS con *preload*, CSP, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`; sin `X-Powered-By` |
| `curl` a la URL del despliegue concreto | OK | 302 a `vercel.com/sso-api`: protegida, como debe ser |
| `curl` anónimo a GitHub | OK | Repositorio 200; `raw/main/` de `CLAUDE.md`, `.claude/agents/develop.md`, `.claude/agents/testing.md`, `docs/TESTING_GUIDELINES.md`, `docs/AGENT_WORKFLOW.md` y `package.json` 200; `blob/main/.claude/agents/testing.md` 200 |
| `MSYS_NO_PATHCONV=1 npx vercel api /v9/projects/subscriptionhub-app` (GET) | OK | `nextjs`, Node `24.x`, `fra1`, `productionBranch: main`, `ssoProtection: all_except_custom_domains`. Variables: solo las 3 `NEXT_PUBLIC_*` (production). Despliegue de producción `READY`, `githubCommitSha` = `12a8f43`. Alias `subscriptionhub-app.vercel.app` |
| `npx vercel api /v2/user` y `/v2/teams` (GET) | OK | Plan `hobby` (usuario y equipo). No he impreso datos personales |
| `npx supabase projects list -o json` | OK | `subscriptionhub-production`, `eu-central-1`, `ACTIVE_HEALTHY`, vinculado |
| `npx supabase orgs list` / `branches list` | No concluyente | Ninguno devuelve el plan. Ver R09 |
| `npx supabase db query --remote=<ref> --read-only` (2 consultas) | OK | `demo@subscriptionhub.test` confirmada, no bloqueada ni borrada; 10 categorías, 9 suscripciones (7 activas, 1 pausada, 1 cancelada), 33 pagos; 1 usuario en total. No he impreso otros emails |
| Gitleaks `git /repo --log-opts=--all --redact` (`ghcr.io/gitleaks/gitleaks:latest`) | OK con el falso positivo conocido (exit 1) | 40 commits, 1 coincidencia: `tests/unit/secret-redaction.test.ts:11` (`generic-api-key`, contraseña ficticia de un test, ya conocida desde la etapa 9) |
| Gitleaks `dir /repo --redact` (montaje de solo lectura) | OK con el falso positivo conocido (exit 1) | 56 coincidencias: `.next/` 53, `.env.local` 1 y `.env.test.local` 1 (todos ignorados por Git; valores no mostrados), más el mismo falso positivo. `git check-ignore` confirma que es el único archivo no ignorado |
| `git grep` de `service_role`/`sb_secret_` en `src` y del email de la demo en `HEAD` | OK | `service_role` solo aparece en comentarios y en la comprobación que **rechaza** claves secretas; el email de la demo no aparece en ningún archivo versionado |
| `npx eslint` / `npx prettier --check` sobre `tests/smoke/testing-demo-tour.spec.ts` | OK (0 / 0) | Prettier reformateó el archivo una vez (`--write`); después, 0 |
| `npm run typecheck` | OK (0) | Incluye el spec nuevo (y el árbol de Develop en ese momento) |
| `npx prettier --check docs/QA_REPORT.md docs/REQUIREMENTS_TRACEABILITY.md` | OK (0) | — |
| `SMOKE_BASE_URL=https://subscriptionhub-app.vercel.app npm run test:smoke` (sin `SMOKE_DEMO_*`) | OK (0) | 17 pruebas: **7 pasan y 10 se omiten limpiamente**: el recorrido con la cuenta demo de `production.spec.ts` y los 9 de `testing-demo-tour.spec.ts`. El spec nuevo compila y se omite con su mensaje |

### Criterios de aceptación
- [x] **Auditoría independiente de R01–R17** en `docs/REQUIREMENTS_TRACEABILITY.md` §1, separada de las «Mejoras adicionales voluntarias» (§3). Cada requisito tiene estado, evidencia ejecutada, archivo/URL/commit, observaciones y acciones pendientes. Resultado: **15 PASS** (R01–R14 y R16), **0 FAIL** y 3 PENDING justificados:
  - R15: falta el login real con contraseña; lo verifica la smoke del usuario;
  - R17: el formulario lo rellena el usuario;
  - R-DOC: el README definitivo se reverificará en la revisión final.

  Ningún PASS se apoya solo en otro documento.
- [x] **`docs/QA_REPORT.md` §0, resumen ejecutivo final.** Separa local (con commit, fecha e informe de origen), CI (3 runs con cifras de `gh run view --log`) y producción (smoke de hoy). Cubre unitarias, integración, E2E, seguridad, concurrencia, *rollback*/atomicidad, cobertura, ESLint, TypeScript, formato, build, auditoría de dependencias, Gitleaks, Lighthouse y Actions. No suma ejecuciones duplicadas; los subconjuntos van marcados como incluidos y las omitidas no cuentan como pasadas. Deja claro que los Quality Gates de la etapa 11 se añadirán en la revisión final.
- [x] **Smoke ampliada con la cuenta demo (solo lectura):** `tests/smoke/testing-demo-tour.spec.ts`. Comprueba:
  - URL de producción (dominio exacto, no una URL de despliegue);
  - login;
  - dashboard con indicadores en € y regiones;
  - suscripciones;
  - categorías;
  - historial de pagos;
  - consola sin violaciones de CSP ni errores en las pantallas privadas;
  - modo oscuro (clase, luminancia del fondo, persistencia al recargar y vuelta a «Sistema»);
  - navegación móvil a 390 px (menú lateral, 4 secciones y sin desbordamiento horizontal);
  - cierre de sesión desde el menú móvil (sin cookies de sesión de Supabase);
  - rutas privadas protegidas después, también tras volver atrás.

  No hace escrituras. Se omite entero sin `SMOKE_DEMO_*`. Sin cuenta demo compila y se omite limpiamente (verificado).
- [x] **Informe guardado** en `docs/test-reports/etapa-11-audit-iter-1.md`.

### Hallazgos
No hay hallazgos `bloqueante` ni `mayor`. Ningún requisito obligatorio falla.

- [H1][menor] Una limitación de este informe: el recorrido con la cuenta demo (`testing-demo-tour.spec.ts`) **no se ha ejecutado con sesión**. No tengo la contraseña de producción, y en esta tarea no podía levantar un build local ni el Supabase local para probarlo con la demo local (lo impide el brief). Los selectores salen del código actual (`dashboard-indicators.tsx`, `main-nav.tsx`, `mobile-nav.tsx`, `theme-toggle.tsx`, `logout-button.tsx`, listas con `aria-label`) y de patrones que ya pasan en los E2E (`auth-responsive`, `ux`, `dashboard`).
  Esperado: el spec pasa con la cuenta demo.
  Sugerencia: en la revisión final, ejecutarlo contra el build local con la demo local del *seed* (`SMOKE_BASE_URL=http://localhost:<puerto>`, como en la etapa 10), y después el usuario lo ejecuta contra producción. Si falla un selector, lo corrige Testing.
- [H2][menor] R09: el plan **Free** de Supabase no se puede verificar con la CLI. Solo hay evidencia indirecta: el log de la etapa 10 registra un `entitlement_required` del plan Free al editar plantillas de correo, y no lo he repetido porque es una escritura.
  Sugerencia: el usuario lo confirma en el panel (Organization → Billing).
- [H3][menor, observación para el Orchestrator] Develop tiene cambios sin commit fuera del alcance que indica el brief de Testing para Develop (README, documentación nueva y script de capturas): `src/lib/supabase/env.ts`, `supabase/seed.sql` y `.env.example`. No los he revisado. Hay que revisarlos y justificarlos en la revisión final, sobre todo que `.env.example` siga sin valores reales.
- [H4][menor] El `main` local (`04cda6f`) está desactualizado respecto a `origin/main` (`12a8f43`). La comprobación `git rev-parse main` del procedimiento de Testing da, por tanto, un valor distinto del brief, aunque `origin/main` coincide. Sugerencia: el Orchestrator actualiza la referencia local (`git fetch origin main:main`) antes de la revisión final.

### Tests añadidos
- `tests/smoke/testing-demo-tour.spec.ts`: recorrido final de solo lectura por producción con la cuenta demo. Son 9 pruebas en serie con un único login. Se omite sin `SMOKE_DEMO_EMAIL`/`SMOKE_DEMO_PASSWORD`. Comando para el usuario:
  `SMOKE_BASE_URL=https://subscriptionhub-app.vercel.app SMOKE_DEMO_EMAIL=… SMOKE_DEMO_PASSWORD=… npm run test:smoke`
  Resultado esperado: 17 pruebas, 17 pasan (o 16 + 1 si se omite alguna por el destino). La contraseña se escribe con `fillSecret` y la oculta el reporter de la smoke.

### Archivos modificados por Testing
- `docs/REQUIREMENTS_TRACEABILITY.md`:
  - §1–§3 nuevas: Speed Paradigm, resumen y mejoras voluntarias;
  - la antigua tabla ENT se sustituye;
  - §4–§6 renumeradas;
  - RNF-07 actualizado.
- `docs/QA_REPORT.md`: §0 «Resumen ejecutivo final» al principio y la frase de introducción; §1–§9 sin cambios.
- `tests/smoke/testing-demo-tour.spec.ts` (nuevo).
- `docs/test-reports/etapa-11-audit-iter-1.md` (este informe).

Durante la ejecución de Gitleaks se creó por error un archivo temporal de resultados en la raíz del repositorio, `.gitleaks-tmp-ignored.json`. Lo moví de inmediato al *scratchpad* y no queda en el árbol (`git status` lo confirma).
