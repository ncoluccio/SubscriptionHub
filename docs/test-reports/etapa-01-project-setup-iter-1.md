## Informe Testing
Veredicto: PASS
Tarea: 1.1 — Inicialización técnica de SubscriptionHub (Etapa 1)
Iteración: 1
Rama revisada: feature/01-project-setup
Commit base (HEAD): 06f5d15 — Estado del árbol: cambios sin commit (11 modificados: .claude/agents/develop.md, .claude/agents/testing.md, .env.example, .gitignore, CLAUDE.md, README.md, docs/AGENT_WORKFLOW.md, docs/ARCHITECTURE.md, docs/REQUIREMENTS.md, docs/ROADMAP.md, docs/TESTING_GUIDELINES.md; 17 sin rastrear: .env.test.example, .github/, .prettierignore, .prettierrc.json, AGENTS.md, components.json, eslint.config.mjs, next.config.ts, package-lock.json, package.json, playwright.config.ts, src/, supabase/, tests/, tsconfig.json, vitest.config.mts, vitest.integration.config.mts) + este informe.

Entorno: Windows 11, Node v24.14.1, npm 11.11.0, Git Bash. Fecha: 2026-12-01.

### Comprobaciones ejecutadas (salida real)
| Comando | Resultado | Detalle |
|---|---|---|
| `git branch --show-current` | OK | `feature/01-project-setup` (coincide con el brief; no es main/develop) |
| `git status` | OK | 11 M + 17 ?? coherentes con el handoff; idéntico (28 líneas) al terminar la revisión, salvo este informe |
| `git log --oneline develop..HEAD` | OK | Vacío (todo sin commit sobre develop = 06f5d15) |
| `git log --oneline develop..main` | OK | Vacío |
| `git rev-parse main develop` | OK | main 9282263bf355…, develop 06f5d15efb7d… |
| `git diff develop...HEAD --stat` / `git diff --stat` | OK | Primero vacío; segundo: 11 archivos, +113/−37, todos dentro del alcance |
| `git ls-files \| grep -E '(^\|/)\.env'` | OK | Solo `.env.example` |
| `git check-ignore -v --no-index .env.local .env.test.local .env.example .env.test.example` | OK | `.env.local` y `.env.test.local` ignorados (`.gitignore:31 .env.*`); `.env.example` (`!` l.32) y `.env.test.example` (`!` l.33) no ignorados |
| `git add -A --dry-run` (archivos rastreables) | OK | 47 archivos; ninguno de node_modules, .next, coverage, test-results, playwright-report, next-env.d.ts, tsconfig.tsbuildinfo, .env.local/.env.test.local (todos aparecen como `!!` ignorados) |
| Búsqueda de secretos (regex JWT `eyJ…`, `sb_secret_/sb_publishable_`, `service_role`, refs `*.supabase.co`, `ghp_`, `github_pat_`, `AKIA…`, claves privadas, `password=`, `secret=`, `api_key=`) en los 47 archivos rastreables | OK | Solo menciones documentales de `service_role`/`SUPABASE_SERVICE_ROLE_KEY` (prohibiciones). Plantillas: solo valores vacíos, `SUPABASE_ENV=test`, `http://localhost:3000`. Lockfile: 716 `resolved` todos en registry.npmjs.org |
| `npm ci` | OK | exit 0; 618 paquetes; 0 vulnerabilidades; aviso deprecación eslint@9.39.5 |
| `npm run lint` | OK | exit 0, sin salida de errores |
| `npm run format:check` | OK | "All matched files use Prettier code style!", exit 0 |
| `npm run typecheck` | OK | `next typegen` "Types generated successfully" + `tsc --noEmit`, exit 0 |
| `npm run test` | OK | Vitest 5.1.2: 2 files, 17 tests passed, exit 0 |
| `npm run test:coverage` | OK | 17 passed; informe v8 0/0 (src/lib/domain sin código), exit 0 |
| `npx vitest run --coverage --coverage.include='tests/helpers/**'` (verificación de que la cobertura es real, sin tocar src) | OK | test-env.ts: Lines 100 % (33/33), Branches 85.71 %, exit 0 |
| `npx vitest run --coverage --coverage.include='src/app/**'` (verificación del umbral) | OK (falla como se espera) | page.tsx 0 % → "ERROR: Coverage for lines (0%) does not meet global threshold (90%)", exit 1 |
| `npm run build` | OK | Next.js 16.4.6, compilado; rutas `○ /` y `○ /_not-found`; exit 0 |
| `npm run start` + `curl /` | OK | HTTP 200; `<html lang="es" …>`; `<title>SubscriptionHub</title>`; h1 "SubscriptionHub". Servidor detenido (taskkill), puerto 3000 libre |
| `npm run dev` + `curl /` | OK | "Next.js 16.4.6 (Turbopack)", `GET / 200`; `lang="es"`, título correcto. Detenido, puerto 3000 libre. AGENTS.md sin cambios tras `next dev` |
| `npm run test:e2e` | OK | 2 passed (Chromium; título/lang/encabezados y 375 px sin desbordamiento), exit 0; puerto 3000 libre al terminar |
| `npm run test:integration` sin `.env.test.local` (y sin variables SUPABASE en el entorno) | OK (fallo esperado) | exit 1; "UnsafeTestEnvironmentError: Pruebas con base de datos abortadas: faltan variables obligatorias: SUPABASE_ENV, NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY. Copia .env.test.example a .env.test.local …" |
| Guardia con `.env.test.local` temporal (valores ficticios) | OK | A) URL = ref de producción → aborta "apunta al proyecto de producción (prodfake123)", exit 1. B) `SUPABASE_ENV=production` → aborta, exit 1. C) proceso `SUPABASE_ENV=test` + archivo `production` → aborta (el archivo prevalece), exit 1. D) ref de producción escrita como URL completa → NO aborta (ver H1). E) http en remoto → aborta, exit 1. F) configuración válida → "No test files found", exit 1 (excluido por el brief). G) Playwright con archivo apuntando a producción → aborta, exit 1. H) Playwright con URL/clave pero sin `SUPABASE_ENV` → aborta, exit 1. Archivo borrado y confirmado (`ls` → No such file) |
| Precedencia de variables en Next (`@next/env` `processEnv`) | OK | Solo se rellenan claves con `typeof process.env[k] === "undefined"`; una variable vacía en el proceso no la sobrescribe `.env.local`. Comprobado en Windows que un hijo recibe `""` |
| `.github/workflows/ci.yml` (js-yaml + revisión manual) | OK | YAML válido; `on.push.branches=[develop,main]`, `on.pull_request.branches=[develop,main]`; `permissions: contents: read`; jobs quality (npm ci → lint → typecheck → format:check → test → test:coverage → build), check-secrets (output has-supabase), integration (`needs: check-secrets`, `if: has-supabase == 'true'`), e2e (siempre; sube playwright-report). `git ls-remote` confirma que existen las tags `v7` de actions/checkout, actions/setup-node y actions/upload-artifact |
| actionlint | NO EJECUTADO | No disponible localmente (no se descargan binarios). Sustituido por la validación estructural anterior, que el brief acepta |
| Ejecución de CI en GitHub | NO EJECUTADO | Requiere push, no autorizado (exclusión explícita del brief) |
| `npm run test:integration` en verde | NO EJECUTADO | Excluido expresamente por el brief (sin BD de pruebas hasta la etapa 2) |
| Procesos/puertos al terminar | OK | Sin escucha en 3000 ni 9323; ningún proceso node del repositorio (solo servidores MCP ajenos) |

### Criterios de aceptación
- [x] `npm install`/`npm ci` funciona sin errores — `npm ci` exit 0, 0 vulnerabilidades.
- [x] La app se ejecuta localmente (`dev` y `start` tras build) y `/` responde — ambos HTTP 200.
- [x] `tsconfig` con `strict: true`; `<html lang="es">` — tsconfig.json l.`"strict": true`; layout.tsx l.27; comprobado en el HTML servido y en E2E.
- [x] lint, format:check y typecheck OK — exit 0 los tres.
- [x] Test unitario funcional además de la guardia, `npm run test` OK, `test:coverage` real — tests/unit/utils.test.ts (2 tests de `cn`); 17/17; cobertura medida de verdad (100 % en helpers con include alternativo) y umbral 90 % efectivo (exit 1 con 0 %).
- [x] E2E de la página inicial y `npm run test:e2e` OK — tests/e2e/home.spec.ts, 2 passed.
- [x] `npm run build` OK.
- [x] `ci.yml` válido y coherente con ARCHITECTURE §8 — ver tabla; ejecución remota no realizada (sin push autorizado).
- [x] Sin secretos versionados; `.gitignore` excluye secretos y artefactos; plantillas sin valores reales — ver búsqueda de secretos, check-ignore y `git add -A --dry-run`.
- [x] Estructura conforme a ARCHITECTURE §2 — src/app, src/components/{ui,layout,shared}, src/features/{auth,categories,subscriptions,payments,dashboard}, src/lib/{supabase,domain,utils.ts}, src/types, supabase/migrations, tests/{unit,integration,e2e,helpers}, docs/test-reports, .github/workflows/ci.yml.
- [x] Scripts obligatorios presentes — dev, build, start, lint, typecheck, format, format:check, test, test:coverage, test:integration, test:e2e en package.json.
- [x] Dependencias requeridas, estables y compatibles — next 16.4.6, typescript 5.9.3 (strict), tailwindcss 4.3.3, shadcn 4.23.1 + components.json, lucide-react, recharts, zod, @supabase/supabase-js, @supabase/ssr, eslint + eslint-config-prettier + prettier, vitest + @vitest/coverage-v8, @playwright/test. `next-themes` lo pide el ROADMAP. Ver H3/H4 (menores).
- [x] Página inicial mínima en español — page.tsx; h1, h2 "Funcionalidades previstas", iconos `aria-hidden`, responsive (E2E 375 px).
- [x] README documenta comandos locales y flujo de pruebas — secciones «Puesta en marcha local», «Scripts», «Pruebas y entornos», instalación de Chromium y CI.
- [x] H-001 — ARCHITECTURE §7: "Es obligatorio un entorno Supabase independiente y aislado…", opciones CLI local o remoto exclusivo, compatible con plan gratuito, "Está prohibido ejecutar pruebas automatizadas contra la base de datos de producción". También TESTING_GUIDELINES §1.1 y README.
- [x] H-002 — README «Pruebas y entornos»: `.env.local` vs `.env.test.local`, carga explícita de `.env.test.local`, `.env.test.example` sin credenciales, `.gitignore` con `.env.*`, guardia `assertSupabaseTestEnv` con 15 tests unitarios reales y verificada empíricamente (escenarios A–C, E–H).
- [x] ARCHITECTURE, README y TESTING_GUIDELINES coherentes; desarrollo/pruebas/producción diferenciados — tablas de entornos coincidentes en ARCHITECTURE §7 y README; TESTING_GUIDELINES §1.1 y regla 12 coherentes; RNF-06 y criterio CI del ROADMAP alineados con el workflow.
- [x] Hallazgos menores de estrategia Git resueltos — H1: TESTING_GUIDELINES §2.1 y testing.md con `git log --oneline develop..main`; H2: ARCHITECTURE §8 con format:check, lista completa de scripts y "rama `main`"; H3: ROADMAP etapa 1 con format:check; H4: AGENT_WORKFLOW l.47 y README paso 2 "nunca sobre `main` ni `develop`".
- [x] `test:integration` (exclusión parcial) — existe; carga `.env.test.local` (vitest.integration.config.mts l.8); aplica la guardia (l.9); sin configuración falla con mensaje claro (exit 1); sin éxito simulado, sin tests falsos ni `.skip` (tests/integration solo contiene `.gitkeep`; con configuración válida, Vitest falla con "No test files found").

### Hallazgos
- [H1][menor] tests/helpers/test-env.ts:101-102 — Si `SUPABASE_PRODUCTION_PROJECT_REF` se rellena con la URL completa (`https://<ref>.supabase.co`) en lugar del ref, la comparación `hostname.split(".")[0] === productionRef` nunca coincide y la barrera contra producción queda desactivada en silencio. El comentario de `.env.test.example` muestra la URL junto al ref, lo que facilita el error.
  Reproducción: `.env.test.local` con `SUPABASE_ENV=test`, `NEXT_PUBLIC_SUPABASE_URL=https://prodfake123.supabase.co`, clave ficticia y `SUPABASE_PRODUCTION_PROJECT_REF=https://prodfake123.supabase.co`; `npm run test:integration`.
  Esperado: aborta por apuntar a producción (o error de formato del ref). / Obtenido: la guardia lo acepta y Vitest llega a "No test files found".
  Sugerencia: normalizar el valor (aceptar ref o URL y extraer el subdominio) o rechazar valores con `://` o `.` con un mensaje claro; añadir el test unitario correspondiente.
- [H2][menor] .github/workflows/ci.yml:70 y 94 — En CI `SUPABASE_ENV=test` lo fija el propio workflow, así que la marca no protege allí; la única barrera automática frente a secretos de producción configurados por error es `vars.SUPABASE_PRODUCTION_PROJECT_REF`, que es opcional.
  Sugerencia: que `check-secrets` (o el job de integración) falle si hay secretos de Supabase pero falta la variable `SUPABASE_PRODUCTION_PROJECT_REF`, o dejarlo documentado como requisito antes de la etapa 2.
- [H3][menor] package.json:373 — `shadcn` (CLI con babel, ts-morph, servidor MCP, etc.) está en `dependencies`. Solo hace falta en build por `@import "shadcn/tailwind.css"`; podría ir en `devDependencies`. Sin impacto funcional (Next empaqueta el CSS).
- [H4][menor] package-lock.json — `npm ls --depth=0` marca `@img/sharp-wasm32@0.35.6` y `@emnapi/runtime@1.11.3` como *extraneous* tras `npm ci` (entradas opcionales huérfanas en el lockfile). `npm ci` termina bien; se podría regenerar el lockfile.
- [H5][menor] playwright.config.ts:41-45 — El servidor de E2E solo neutraliza `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` y `NEXT_PUBLIC_SITE_URL`. Next seguirá cargando de `.env.local` cualquier otra variable que se añada en el futuro, lo que matiza la frase "los E2E nunca leen .env.local" (README/ARCHITECTURE §7). Hoy no tiene efecto porque `.env.example` solo define esas tres. Sugerencia: tenerlo en cuenta al añadir variables o documentarlo.
- Nota (sin hallazgo): AGENTS.md es un aviso estándar de Next.js 16 que `next dev` vuelve a crear; versionarlo es aceptable y mantiene limpio el árbol. Su contenido no tiene instrucciones que choquen con CLAUDE.md.

### Tests añadidos
- Ninguno. Los hallazgos son menores; no se añaden tests en rojo que bloqueen la suite. Para H1 se sugiere a Develop un test de regresión.

### Archivos modificados por Testing
- docs/test-reports/etapa-01-project-setup-iter-1.md (este informe). Todos los archivos temporales (`.env.test.local` y los informes de cobertura en el directorio temporal del sistema) se borraron o quedaron fuera del repositorio.
