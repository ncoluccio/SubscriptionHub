# SubscriptionHub

Aplicación web para gestionar suscripciones personales y gastos recurrentes: gasto mensual y anual, próximas renovaciones, categorías e historial de pagos. En español y en EUR.

> Estado: **Etapa 0 — configuración multiagente**. La aplicación aún no está inicializada. Ver [docs/ROADMAP.md](docs/ROADMAP.md).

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
2. Develop implementa en esa rama (nunca en `main`); Testing revisa la misma rama. Ante FAIL, la corrección se hace en la misma rama.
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

## Puesta en marcha local (a partir de la etapa 1)

```bash
cp .env.example .env.local   # completar con los datos del proyecto Supabase
npm install
npm run dev
```

Scripts: `dev`, `start`, `lint`, `typecheck`, `format` / `format:check` (Prettier), `test` (unitarios), `test:coverage` (unitarios con cobertura ≥ 90 % en el dominio), `test:integration` (RLS contra un proyecto Supabase de pruebas), `test:e2e`, `build`.

## Seguridad

Los secretos no se versionan: `.env*` está ignorado salvo `.env.example`. La aplicación solo usa la clave publicable de Supabase, protegida por Row Level Security.
