# Flujo de trabajo entre agentes — SubscriptionHub

## 1. Agentes

| Agente | Archivo | Mecanismo | Rol |
|---|---|---|---|
| Orchestrator | `CLAUDE.md` | Sesión principal de Claude Code | Planifica, define criterios, delega, coordina, registra y gestiona ramas, commits e integraciones |
| Develop | `.claude/agents/develop.md` | Subagente nativo (`Agent`, `subagent_type: "develop"`) | Implementa cumpliendo `TESTING_GUIDELINES.md` |
| Testing | `.claude/agents/testing.md` | Subagente nativo (`Agent`, `subagent_type: "testing"`) | Revisa, prueba, añade regresiones, emite PASS/FAIL |

Cada subagente se ejecuta en su propio contexto aislado: solo conoce lo que recibe en el brief y lo que lee del repositorio. Por eso el brief debe ser autocontenido. Los subagentes no se invocan entre sí; toda comunicación pasa por el Orchestrator.

> Nota: Claude Code carga las definiciones de `.claude/agents/` al iniciar la sesión. Si se crean o modifican durante una sesión, puede ser necesario reiniciarla (o usar `/agents`) para que estén disponibles.

## 2. Ciclo por tarea

```
           ┌──────────────┐
           │ Orchestrator │  planifica tarea + criterios
           └──────┬───────┘  crea rama feature/<NN>-<slug> o fix/<slug> desde develop
                  │ brief (incluye Rama:)
                  ▼
           ┌──────────────┐
     ┌────►│   Develop    │  implementa en la rama + comprobaciones propias (sin commits)
     │     └──────┬───────┘
     │            │ handoff
     │            ▼
     │     ┌──────────────┐
     │     │   Testing    │  revisa la MISMA rama: verificaciones Git + pruebas
     │     └──────┬───────┘
     │            │ informe
     │            ▼
     │     ┌──────────────┐
     │     │ Orchestrator │──── PASS + Quality Gates ──► rutas de Testing y secretos → log → roadmap
     │     └──────┬───────┘          → commit en la rama → push → PR a develop ligado a la issue
     │            │ FAIL (iteración < 5)   → CI en verde → merge commit → cerrar issue
     │            │                        (main: solo con autorización del usuario)
     └────────────┘ hallazgos íntegros; corrección en la misma rama
                  │ FAIL en iteración 5
                  ▼
            Reporte de bloqueo al usuario (se detiene; la rama no se integra)
```

Reglas de ramas (detalle en `CLAUDE.md`, «Estrategia de ramas»):

- `main`: solo código estable, aprobado y listo para producción. `develop`: integración del desarrollo. `feature/<NN>-<slug>` (etapas o funcionalidades, p. ej. `feature/01-project-setup`) y `fix/<slug>` (correcciones independientes) se crean siempre desde `develop`.
- El Orchestrator crea las ramas, hace los commits (Conventional Commits, uno por tarea aprobada) y las integra en `develop` mediante un PR de GitHub (`<rama>` → `develop`) ligado a la issue de la etapa o del hallazgo, con la CI en verde y mergeado con merge commit (sin squash ni rebase), cerrando después la issue, cuando todas sus tareas tienen PASS y se superan los Quality Gates (`CLAUDE.md`; `TESTING_GUIDELINES.md` §2.2: comprobaciones obligatorias de la etapa —`lint`, `typecheck`, `format:check`, `test`, `test:coverage`, `test:integration`, `test:e2e`, `build`, según aplique— en verde en la rama, diff de Testing en rutas permitidas y sin secretos).
- Develop y Testing trabajan sobre la rama activa indicada en el brief: no crean ni cambian ramas, no hacen commits, merges, rebase ni push. Develop y Testing nunca trabajan sobre `main` ni `develop`.
- Nada se integra en `main` sin autorización explícita del usuario. Nunca se hace force push. No se versionan secretos ni `.env.local`.
- Los commits, PRs, issues y comentarios no llevan líneas de atribución a herramientas de IA (ni `Co-Authored-By` ni pies de página generados).

Reglas del ciclo:
1. Iteración = un par Develop → Testing. Máximo 5 por tarea.
2. Ante FAIL, el Orchestrator reenvía a Develop **todos** los hallazgos tal como los redactó Testing, más el número de iteración.
3. Testing revisa siempre el estado actual completo, no solo los hallazgos previos (para detectar regresiones).
4. Tras PASS, el Orchestrator comprueba con `git status`/`git diff --stat` que Testing solo modificó `tests/**`, `**/*.test.ts`, `**/*.test.tsx`, `**/*.spec.ts`, `**/*.spec.tsx` o `docs/test-reports/**` (y `docs/TESTING_GUIDELINES.md` u otra documentación de pruebas si el brief lo indica expresamente, p. ej. los informes de auditoría de la etapa 9). Es la lista base que figura en `.claude/agents/testing.md`. Si no, la revisión se invalida.
5. Ninguna aprobación con comprobaciones fallidas o no ejecutadas.
6. El Orchestrator no edita código para resolver hallazgos.
7. Develop y Testing trabajan siempre sobre la misma rama; ante FAIL, la corrección se hace en esa misma rama. Ambos verifican al empezar con `git branch --show-current` que están en la rama del brief.
8. Antes de cada commit, el Orchestrator revisa `git diff --cached` en busca de secretos o `.env.local`. La integración en `develop` (PR ligado a issue, CI en verde y merge commit) solo se hace tras PASS y Quality Gates.

## 3. Plantillas

### Brief Orchestrator → Develop

```
Tarea: <etapa>.<n> — <título>
Iteración: <n>/5
Rama: feature/<NN>-<slug> | fix/<slug> (creada desde develop y activa; no cambiar de rama ni commitear)
Objetivo: <qué se quiere conseguir>
Alcance: <incluido> / Fuera de alcance: <excluido>
Referencias: REQUIREMENTS <RF/RN>, ARCHITECTURE <§>, TESTING_GUIDELINES <§>
Archivos previstos: <rutas>
Criterios de aceptación:
- <criterio verificable>
Comprobaciones a ejecutar: <comandos>
Hallazgos a corregir (solo si iteración > 1): <informe de Testing íntegro>
Responde con el formato de Handoff de .claude/agents/develop.md.
```

### Brief Orchestrator → Testing

```
Revisión: <etapa>.<n> — <título>
Iteración: <n>/5
Rama: <la misma que recibió Develop>
Criterios de aceptación: <los mismos que recibió Develop>
Comprobaciones obligatorias: <según TESTING_GUIDELINES §2, incluidas las verificaciones Git>
Handoff de Develop: <íntegro>
Recuerda: solo puedes modificar tests y documentación de pruebas; no cambies de rama, no commitees ni hagas merge.
Responde con el formato de Informe de .claude/agents/testing.md y guárdalo en docs/test-reports/.
```

### Reporte de bloqueo (Orchestrator → usuario)

```
BLOQUEO en tarea <id> tras 5 iteraciones
Hallazgos sin resolver: <lista con severidad>
Qué se intentó en cada iteración: <resumen>
Causa probable: <hipótesis>
Opciones: <a) … b) …> — se necesita decisión del usuario
```

## 4. Registro

Tras cada invocación de subagente, el Orchestrator añade una entrada en `DEVELOPMENT_LOG.md` con: fecha, etapa/tarea, agente, **rama**, iteración, resultado (handoff o veredicto), comandos ejecutados con su resultado real y referencia al informe en `docs/test-reports/`. Las operaciones Git del Orchestrator (creación de rama, commit con su hash, PR hacia `develop` ligado a su issue, resultado de la CI y merge del PR con merge commit; con autorización, la integración en `main`) también se registran. Nada se registra si no se ejecutó.
