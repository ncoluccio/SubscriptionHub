# SubscriptionHub

Aplicación web para gestionar suscripciones personales y gastos recurrentes: gasto mensual y anual, próximas renovaciones, categorías e historial de pagos. En español y en EUR.

> Estado: **Etapa 1 — inicialización técnica**. Proyecto Next.js con herramientas, pruebas y CI configuradas; aún sin funcionalidades de negocio (página inicial provisional). Ver [docs/ROADMAP.md](docs/ROADMAP.md).

- URL de producción: _pendiente (etapa 10)_

## Funcionalidades previstas

- Registro, login y logout (Supabase Auth).
- Dashboard con gasto mensual/anual, próximas renovaciones y gráfico por categoría.
- CRUD de suscripciones (mensual, trimestral, semestral, anual; activa, pausada, cancelada).
- CRUD de categorías personalizadas.
- Historial y registro manual de pagos.
- Buscador y filtros, diseño responsive, modo claro/oscuro.

No incluye pagos reales, integraciones bancarias ni notificaciones por correo.

## Stack

Next.js (App Router) · TypeScript estricto · Supabase (PostgreSQL + Auth + RLS) · Tailwind CSS · shadcn/ui · Lucide · Recharts · Zod · Vitest · Playwright · GitHub Actions · Vercel.

## Desarrollo con tres agentes de Claude Code

| Agente | Definición | Rol |
|---|---|---|
| Orchestrator | [CLAUDE.md](CLAUDE.md) | Planifica, define criterios de aceptación, delega y coordina |
| Develop | [.claude/agents/develop.md](.claude/agents/develop.md) | Implementa cumpliendo las directrices de Testing |
| Testing | [.claude/agents/testing.md](.claude/agents/testing.md) | Revisa de forma independiente, ejecuta pruebas y emite PASS/FAIL |

Cada tarea sigue el ciclo Develop → Testing; ante FAIL, el Orchestrator devuelve los hallazgos a Develop y pide una nueva revisión, hasta 5 iteraciones. Detalle en [docs/AGENT_WORKFLOW.md](docs/AGENT_WORKFLOW.md); ejecuciones reales en [docs/DEVELOPMENT_LOG.md](docs/DEVELOPMENT_LOG.md).

## Flujo de trabajo Git

| Rama | Uso |
|---|---|
| `main` | Solo código estable, aprobado y listo para producción |
| `develop` | Integración del desarrollo |
| `feature/<NN>-<slug>` | Una rama por etapa o funcionalidad, creada desde `develop` (p. ej. `feature/01-project-setup`) |
| `fix/<slug>` | Correcciones independientes, creadas desde `develop` |

1. El Orchestrator crea la rama `feature/*` o `fix/*` desde `develop`.
2. Develop implementa en esa rama (nunca sobre `main` ni `develop`); Testing revisa la misma rama. Ante FAIL, la corrección se hace en la misma rama.
3. Tras PASS y superar los Quality Gates (comprobaciones obligatorias de la etapa en verde, diff de Testing limitado a rutas permitidas y sin secretos), el Orchestrator hace commit e integra la rama en `develop` con `git merge --no-ff`.
4. `develop` se integra en `main` solo con autorización explícita del usuario.

Los subagentes no crean ramas ni hacen commits ni merges: lo gestiona el Orchestrator. Commits en formato Conventional Commits, sin force push y sin versionar secretos ni `.env.local`. `push` y cambios en servicios externos requieren autorización explícita del usuario. Detalle en [CLAUDE.md](CLAUDE.md) y [docs/AGENT_WORKFLOW.md](docs/AGENT_WORKFLOW.md).

## Documentación

- [Requisitos](docs/REQUIREMENTS.md)
- [Arquitectura y modelo de datos](docs/ARCHITECTURE.md)
- [Directrices de pruebas](docs/TESTING_GUIDELINES.md)
- [Roadmap](docs/ROADMAP.md)
- [Flujo de agentes](docs/AGENT_WORKFLOW.md)
- [Registro de desarrollo](docs/DEVELOPMENT_LOG.md)

## Puesta en marcha local

Requisitos: Node.js 24 o superior y npm.

```bash
npm install                      # o npm ci con el lockfile
cp .env.example .env.local       # DESARROLLO: completar con el proyecto Supabase de desarrollo (nunca producción)
npm run dev                      # http://localhost:3000
```

Build y arranque de producción en local:

```bash
npm run build
npm run start                    # http://localhost:3000
```

## Scripts

| Script | Qué hace |
|---|---|
| `npm run dev` | Servidor de desarrollo |
| `npm run build` / `npm run start` | Build de producción y arranque |
| `npm run lint` | ESLint |
| `npm run typecheck` | Genera los tipos de rutas de Next.js y ejecuta `tsc --noEmit` |
| `npm run format` / `npm run format:check` | Prettier: formatea / comprueba el formato |
| `npm run test` | Tests unitarios (Vitest, `tests/unit/`); sin red ni credenciales |
| `npm run test:coverage` | Unitarios con cobertura; umbral 90 % de líneas en `src/lib/domain/` |
| `npm run test:integration` | Tests de integración (RLS) contra el entorno Supabase de **pruebas**; requiere `.env.test.local` |
| `npm run test:e2e` | E2E con Playwright (Chromium); compila y arranca la app |

La primera vez, instala el navegador de Playwright: `npx playwright install chromium`.

CI: [.github/workflows/ci.yml](.github/workflows/ci.yml) ejecuta lint, typecheck, format:check, test, test:coverage y build en cada push a `develop`/`main` y en cada pull request hacia ellas; además, el job E2E y, si existen los secretos del entorno de pruebas, el job de integración (detalle en [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) §8).

## Pruebas y entornos

Desarrollo, pruebas y producción están separados:

| Entorno | Configuración | Supabase |
|---|---|---|
| Desarrollo | `.env.local` (copia de `.env.example`) | Proyecto de desarrollo |
| Pruebas automatizadas | `.env.test.local` (copia de `.env.test.example`); en CI, GitHub Secrets | Entorno **aislado de pruebas**: Supabase local (CLI) o proyecto remoto exclusivo para pruebas |
| Producción | Variables de entorno de Vercel | Proyecto de producción |

- Es **obligatorio** un entorno Supabase independiente y aislado para cualquier prueba que use la base de datos. **Prohibido ejecutar pruebas automatizadas contra producción.** Ambas opciones (CLI local o un segundo proyecto remoto) son compatibles con el plan gratuito.
- `npm run test:integration` y `npm run test:e2e` cargan explícitamente `.env.test.local` y **nunca** `.env.local`; no hace falta tocar `.env.local` para ejecutar las pruebas. El servidor de la app que arranca Playwright se ejecuta con `NODE_ENV=test`, con lo que Next.js tampoco carga `.env.local`.
- Una guardia (`tests/helpers/test-env.ts`) aborta las pruebas con BD si faltan variables, si no está la marca `SUPABASE_ENV=test`, si la URL no es válida o si coincide con la referencia de producción declarada en `SUPABASE_PRODUCTION_PROJECT_REF` (se acepta la ref o la URL `https://<ref>.supabase.co`; un valor no interpretable también aborta). Declararla es recomendable en local y **obligatorio en CI**: si existen los secretos de Supabase y falta la variable de repositorio `SUPABASE_PRODUCTION_PROJECT_REF`, el workflow falla.
- Sin `.env.test.local`, `npm run test:integration` falla con un mensaje que explica qué configurar (nunca da un éxito simulado). Los tests de integración reales llegan en la etapa 2.

Configuración de las pruebas con BD:

```bash
cp .env.test.example .env.test.local   # completar con el entorno de PRUEBAS (local o remoto exclusivo)
npm run test:integration
```

`npm run test`, `npm run test:coverage` y los E2E de la etapa 1 (página inicial) no necesitan Supabase.

## Seguridad

Los secretos no se versionan: `.env*` está ignorado salvo las plantillas `.env.example` y `.env.test.example` (sin valores reales); `.env.local` y `.env.test.local` nunca se suben. La aplicación solo usa la clave publicable de Supabase, protegida por Row Level Security; no se usa `service_role`.
