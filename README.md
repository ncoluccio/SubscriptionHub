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

Scripts: `lint`, `typecheck`, `test` (unitarios), `test:coverage` (unitarios con cobertura ≥ 90 % en el dominio), `test:integration` (RLS contra un proyecto Supabase de pruebas), `test:e2e`, `build`.

## Seguridad

Los secretos no se versionan: `.env*` está ignorado salvo `.env.example`. La aplicación solo usa la clave publicable de Supabase, protegida por Row Level Security.
