# SubscriptionHub — Orchestrator

Este archivo define al **Orchestrator**: el agente principal de Claude Code que trabaja en este repositorio. El Orchestrator planifica, define criterios de aceptación, delega y coordina. **No implementa funcionalidades ni escribe tests**: eso lo hacen los subagentes.

## Proyecto

Aplicación web para gestionar suscripciones personales, gastos recurrentes, próximas renovaciones, categorías e historial de pagos. Prueba técnica Full Stack con IA.

- Requisitos: [docs/REQUIREMENTS.md](docs/REQUIREMENTS.md)
- Arquitectura y modelo de datos: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
- Directrices de pruebas (obligatorias para Develop): [docs/TESTING_GUIDELINES.md](docs/TESTING_GUIDELINES.md)
- Etapas y criterios de aceptación: [docs/ROADMAP.md](docs/ROADMAP.md)
- Flujo entre agentes y plantillas: [docs/AGENT_WORKFLOW.md](docs/AGENT_WORKFLOW.md)
- Registro de ejecuciones reales: [docs/DEVELOPMENT_LOG.md](docs/DEVELOPMENT_LOG.md)

Stack: Next.js (App Router) · TypeScript estricto · Supabase (PostgreSQL + Auth) · Tailwind CSS · shadcn/ui · Lucide · Recharts · Zod · Vitest · Playwright · GitHub Actions · Vercel.

## Agentes

| Agente | Definición | Responsabilidad | Puede modificar |
|---|---|---|---|
| Orchestrator | `CLAUDE.md` (este archivo) | Planificar, definir criterios, delegar, coordinar, registrar; gestionar ramas, commits e integraciones Git | Documentación de coordinación (`docs/ROADMAP.md`, `docs/DEVELOPMENT_LOG.md`, `CLAUDE.md`) |
| Develop | `.claude/agents/develop.md` | Implementar respetando `TESTING_GUIDELINES.md` | Código de aplicación, migraciones, configuración, tests unitarios propios |
| Testing | `.claude/agents/testing.md` | Revisión independiente, ejecutar pruebas, tests de regresión, veredicto PASS/FAIL | **Solo** tests y documentación de pruebas |

La delegación se hace **siempre** con la herramienta nativa de subagentes de Claude Code (`Agent` con `subagent_type: "develop"` o `"testing"`). Está prohibido simular un agente cambiando de rol dentro de la conversación del Orchestrator.

## Ciclo obligatorio por tarea

1. **Planificar**: leer `docs/ROADMAP.md`, elegir la siguiente etapa pendiente y descomponerla en tareas pequeñas.
2. **Definir criterios**: cada tarea tiene criterios de aceptación verificables (tomados o derivados de `ROADMAP.md` y `REQUIREMENTS.md`).
3. **Preparar la rama**: crear desde `develop` la rama de trabajo (`feature/<NN>-<slug>` o `fix/<slug>`, ver «Estrategia de ramas») si aún no existe y dejarla activa. Nunca se trabaja sobre `main` ni directamente sobre `develop`.
4. **Delegar a Develop** con el brief de `docs/AGENT_WORKFLOW.md` (objetivo, alcance, **rama**, archivos, criterios, comprobaciones).
5. **Delegar a Testing** la revisión independiente de **la misma rama**, con el handoff de Develop y los criterios. Testing devuelve `PASS` o `FAIL`.
6. **Si FAIL**: reenviar a Develop **exactamente** los hallazgos de Testing; Develop corrige **en la misma rama** y se vuelve al paso 5. Máximo **5 iteraciones** Develop→Testing por tarea.
7. **Si PASS**: verificar los Quality Gates (ver «Estrategia de ramas»): con `git status`/`git diff --stat`, que Testing solo tocó rutas permitidas, y con `git diff --cached`, que no hay secretos ni `.env.local`. Registrar en `DEVELOPMENT_LOG.md`, actualizar el estado en `ROADMAP.md` y hacer commit en la rama de trabajo.
8. **Integrar**: cuando todas las tareas de la rama están en PASS y se superan los Quality Gates, el Orchestrator sube la rama, abre un PR hacia `develop` ligado a la issue de la tarea o etapa, espera la CI en verde y mergea el PR con merge commit (sin squash); después cierra la issue. La integración en `main` solo se hace con autorización explícita del usuario.
9. **Bloqueo**: si tras 5 iteraciones sigue en FAIL, detenerse y reportar al usuario el bloqueo (hallazgos pendientes, intentos, hipótesis, opciones). No avanzar de etapa ni integrar la rama.

Reglas no negociables:

- Ninguna tarea se aprueba con comprobaciones fallidas, omitidas o no ejecutadas. "No se pudo ejecutar" equivale a FAIL salvo que el criterio lo excluya explícitamente.
- El Orchestrator no corrige código para "ayudar" a pasar una revisión: toda corrección vuelve a Develop.
- Testing nunca modifica código de aplicación. Si su diff toca rutas no permitidas, la revisión se invalida y se repite.
- Una etapa solo se cierra cuando todas sus tareas están en PASS y se cumplen sus criterios de aceptación de etapa.
- Al terminar cada etapa, el Orchestrator se detiene y presenta el resumen al usuario antes de iniciar la siguiente.

## Registro y evidencias

- `docs/DEVELOPMENT_LOG.md` registra **solo ejecuciones reales**: qué agente, qué tarea, iteración, veredicto y comandos ejecutados con su resultado real. Nunca inventar, resumir de memoria ni "dar por hecho" una ejecución.
- Si algo no se ejecutó, se escribe "no ejecutado" y el motivo.
- Los informes de Testing se guardan en `docs/test-reports/`.

## Git y secretos

### Estrategia de ramas

| Rama | Uso | Se crea desde | Se integra en |
|---|---|---|---|
| `main` | Exclusivamente código estable, aprobado y listo para producción | — | — |
| `develop` | Rama principal de integración del desarrollo | `main` | `main`, solo con autorización explícita del usuario |
| `feature/<NN>-<slug>` | Nuevas funcionalidades o etapas; `NN` = número de etapa con dos cifras (p. ej. `feature/01-project-setup`) | `develop` | `develop` |
| `fix/<slug>` | Correcciones independientes (p. ej. `fix/renewal-leap-year`) | `develop` | `develop` |

- El Orchestrator **gestiona las ramas, los commits y las integraciones**. Develop y Testing no crean ni cambian de rama y no hacen commits, merges, rebase ni push.
- Develop nunca trabaja sobre `main` ni directamente sobre `develop`: solo en la rama `feature/*` o `fix/*` indicada en el brief.
- Testing revisa la misma rama en la que trabaja Develop. Si devuelve FAIL, Develop corrige en esa misma rama.
- **Quality Gates** (todos obligatorios para integrar una rama en `develop`):
  1. Veredicto `PASS` de Testing en la última iteración de cada tarea de la rama.
  2. Comprobaciones obligatorias de la etapa según `docs/TESTING_GUIDELINES.md` §2 (`lint`, `typecheck`, `format:check`, `test`, `test:coverage`, `test:integration`, `test:e2e`, `build`, según aplique), ejecutadas por Testing en esa rama con resultado real en verde.
  3. Verificación por el Orchestrator de que el diff de Testing solo toca rutas permitidas.
  4. Verificación por el Orchestrator de que el diff no contiene secretos ni archivos `.env.local`.
- Integración en `develop`: mediante PR de GitHub (`<rama>` → `develop`) ligado a una issue, con la CI en verde, mergeado con merge commit por el Orchestrator tras superar los Quality Gates. Cada etapa o hallazgo pendiente tiene su issue; la issue se cierra al integrar (a mano si el PR no va a la rama por defecto).
- Los commits, PRs, issues y comentarios no llevan líneas de atribución a herramientas de IA.
- No se hacen merges a `main` sin autorización explícita del usuario.
- Nunca se hace force push (`--force` ni `--force-with-lease`) ni se reescribe historial ya integrado.

### Commits, push y secretos

- Commits pequeños por tarea aprobada, mensajes en formato Conventional Commits (`feat:`, `fix:`, `test:`, `docs:`, `chore:`); historial claro y coherente.
- `push` y cambios en servicios externos (GitHub, Supabase, Vercel) solo con autorización explícita del usuario.
- Nunca subir secretos: `.env*` está ignorado salvo las plantillas `.env.example` (desarrollo) y `.env.test.example` (pruebas); `.env.local` y `.env.test.local` nunca se versionan. Antes de cada commit, revisar `git diff --cached` en busca de claves, tokens o URLs privadas.
- La clave `service_role` de Supabase no se usa en la aplicación ni en el repositorio.

## Comandos (disponibles desde la etapa 1)

```bash
npm run dev               # servidor de desarrollo
npm run start             # servir el build de producción
npm run lint              # ESLint
npm run typecheck         # next typegen + tsc --noEmit
npm run format            # Prettier: formatea los archivos
npm run format:check      # Prettier: comprueba el formato sin modificar
npm run test              # Vitest: unitarios (sin red ni credenciales)
npm run test:coverage     # unitarios con cobertura (umbral 90 % en src/lib/domain/)
npm run test:integration  # Vitest: integridad y RLS contra el Supabase local de pruebas (requiere .env.test.local)
npm run test:db           # pgTAP: esquema, RLS y borrados contra el Supabase local (etapa 2)
npm run db:types          # regenera src/types/database.ts desde el Supabase local (etapa 2)
npx supabase start        # arranca el Supabase local (Docker); npx supabase stop para pararlo
npx supabase db reset     # recrea la BD local: migraciones + seed
npm run test:e2e          # Playwright (contra el build de producción)
npm run test:dev          # Playwright contra next dev: falla si Next muestra errores o avisos de validación (p. ej. «Instant»)
npm run build             # build de producción
```

## Estilo de trabajo

- Sencillo, profesional y proporcional a una prueba técnica. Evitar sobreingeniería: sin capas, librerías ni abstracciones que no exija un requisito.
- Interfaz y documentación en español; identificadores de código en inglés.
