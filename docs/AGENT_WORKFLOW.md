# Flujo de trabajo entre agentes — SubscriptionHub

SubscriptionHub se desarrolló con tres agentes de Claude Code: un **Orchestrator** que planifica y coordina, y dos **subagentes nativos**, **Develop** (implementa) y **Testing** (revisa de forma independiente). Este documento explica en pocos minutos quién hace qué, cómo circula el trabajo y cómo se evita aprobar algo no verificado. Las reglas completas están en [CLAUDE.md](../CLAUDE.md), [.claude/agents/develop.md](../.claude/agents/develop.md) y [.claude/agents/testing.md](../.claude/agents/testing.md); las ejecuciones reales, en [DEVELOPMENT_LOG.md](DEVELOPMENT_LOG.md), y casos representativos, en [AGENT_EVIDENCE.md](AGENT_EVIDENCE.md).

## 1. Agentes

| Agente | Archivo | Mecanismo | Rol |
|---|---|---|---|
| Orchestrator | `CLAUDE.md` | Sesión principal de Claude Code | Planifica, define criterios, delega, coordina, registra y gestiona ramas, commits e integraciones |
| Develop | `.claude/agents/develop.md` | Subagente nativo (`Agent`, `subagent_type: "develop"`) | Implementa cumpliendo `TESTING_GUIDELINES.md` |
| Testing | `.claude/agents/testing.md` | Subagente nativo (`Agent`, `subagent_type: "testing"`) | Revisa, prueba, añade regresiones, emite PASS/FAIL |

Cada subagente se ejecuta en su propio contexto aislado: solo conoce lo que recibe en el brief y lo que lee del repositorio. Por eso el brief debe ser autocontenido. Los subagentes no se invocan entre sí; toda comunicación pasa por el Orchestrator. Está prohibido simular un agente cambiando de rol en la conversación del Orchestrator.

> Nota: Claude Code carga las definiciones de `.claude/agents/` al iniciar la sesión. Si se crean o modifican durante una sesión, puede ser necesario reiniciarla (o usar `/agents`) para que estén disponibles.

### 1.1 Responsabilidades

**Orchestrator** (no implementa funcionalidades ni escribe tests):

- **Análisis y planificación**: lee el [ROADMAP](ROADMAP.md), los requisitos y el estado del repositorio (issues, CI, ramas) y elige la siguiente etapa.
- **División en tareas**: descompone la etapa en tareas pequeñas con su rama `feature/<NN>-<slug>` o `fix/<slug>`.
- **Criterios de aceptación**: los toma o deriva de [REQUIREMENTS](REQUIREMENTS.md), del ROADMAP y de [TESTING_GUIDELINES](TESTING_GUIDELINES.md) §2 (comprobaciones obligatorias por etapa); registra las decisiones cuando el pedido y la documentación difieren.
- **Delegación**: envía a Develop y a Testing briefs con las plantillas de §5.
- **Coordinación y priorización de hallazgos**: reenvía a Develop los hallazgos de Testing íntegros; decide sobre los menores (corregir ahora, abrir una issue o aceptar) y sobre los conflictos entre una corrección y un test existente. Nunca edita código para que una revisión pase.
- **Ramas e integraciones**: crea las ramas, hace los commits (Conventional Commits), verifica los Quality Gates y abre el PR hacia `develop` ligado a la issue; mergea con la CI en verde. `main`, los `push` y los servicios externos, solo con autorización explícita del usuario.
- **Registro**: anota cada invocación y cada operación Git en [DEVELOPMENT_LOG.md](DEVELOPMENT_LOG.md) con su resultado real.

**Develop**: comprueba que está en la rama del brief; implementa solo lo pedido (TypeScript estricto, Zod en el servidor, RLS, migraciones versionadas, lógica pura en `src/lib/domain/`); escribe sus tests unitarios; ejecuta lint, typecheck, formato, tests y build (y lo que exija la etapa) y devuelve un *handoff* con la salida real. Si el brief es ambiguo o algo no se puede cumplir, devuelve `BLOQUEADO` en lugar de inventar. No hace commits ni cambia de rama, y no modifica tests de Testing.

**Testing**: no confía en el *handoff*; ejecuta las verificaciones Git y todas las comprobaciones de la etapa; revisa el código y cada criterio con evidencia; escribe pruebas de regresión que fallan con el defecto; emite `PASS` (todo ejecutado y en verde) o `FAIL`, y guarda el informe en [test-reports/](test-reports/). Solo puede modificar tests y documentación de pruebas; una comprobación no ejecutada equivale a `FAIL`.

## 2. Ciclo por tarea (8 pasos)

| # | Paso | Responsable |
|---|---|---|
| 1 | Planificar: elegir la etapa pendiente y dividirla en tareas | Orchestrator |
| 2 | Definir criterios de aceptación verificables | Orchestrator |
| 3 | Preparar la rama desde `develop` (nunca `main` ni `develop` directamente) | Orchestrator |
| 4 | Delegar a Develop con el brief (objetivo, alcance, rama, archivos, criterios, comprobaciones) | Orchestrator → Develop |
| 5 | Delegar a Testing la revisión independiente de la misma rama, con el handoff y los criterios | Orchestrator → Testing |
| 6 | Si `FAIL`: reenviar a Develop exactamente los hallazgos; corrección en la misma rama y vuelta al paso 5 | Orchestrator → Develop |
| 7 | Si `PASS`: Quality Gates (rutas de Testing, sin secretos), registro, ROADMAP y commit en la rama | Orchestrator |
| 8 | Integrar: PR a `develop` ligado a la issue, CI en verde, merge commit, cerrar la issue | Orchestrator |

**Límite de iteraciones**: como máximo **5** pares Develop → Testing por tarea (regla fijada en la etapa 0). Si tras la quinta sigue en `FAIL`, el Orchestrator se detiene, no integra la rama y presenta al usuario un reporte de bloqueo (plantilla en §5). En el proyecto ninguna tarea llegó a ese límite: el máximo fueron 3 iteraciones.

## 3. Uso real de los subagentes

Lo que respalda el registro ([DEVELOPMENT_LOG.md](DEVELOPMENT_LOG.md)):

- Las revisiones se hicieron con la herramienta nativa. La primera invocación de la etapa 0 (`Agent` con `subagent_type: "testing"`) falló con el error real «Agent type 'testing' not found» porque las definiciones se habían creado durante la sesión; se registró como `NO EJECUTADO`, no se sustituyó por otro tipo de agente y la revisión se hizo tras reiniciar la sesión.
- Cada revisión de Testing tiene su informe en [test-reports/](test-reports/) (hasta la etapa 10, 37 informes: 11 `FAIL` y 26 `PASS`; las revisiones de la etapa 11 siguen el mismo formato), y cada entrega de Develop y cada revisión tienen su entrada con los comandos y su resultado.
- Tras cada revisión, el Orchestrator comprobó (comparando *hashes* antes y después, o con `git status`/`git diff --stat`) que Testing solo había tocado rutas permitidas, y lo anotó.
- Develop devolvió `BLOQUEADO` cuando no podía cumplir un criterio (tarea 10.1, iteración 2) y Testing señaló errores del propio Orchestrator (tarea 10.2, iteración 2): ejemplos en [AGENT_EVIDENCE.md](AGENT_EVIDENCE.md).
- Variante de la etapa 9: Testing hizo primero una auditoría independiente y después Develop corrigió los hallazgos priorizados por el Orchestrator; ese brief amplió las rutas de escritura de Testing a los documentos de auditoría (`QA_REPORT`, `SECURITY_REVIEW`, `REQUIREMENTS_TRACEABILITY`).

## 4. Ciclo detallado y reglas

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

## 5. Plantillas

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

## 6. Registro

Tras cada invocación de subagente, el Orchestrator añade una entrada en `DEVELOPMENT_LOG.md` con: fecha, etapa/tarea, agente, **rama**, iteración, resultado (handoff o veredicto), comandos ejecutados con su resultado real y referencia al informe en `docs/test-reports/`. Las operaciones Git del Orchestrator (creación de rama, commit con su hash, PR hacia `develop` ligado a su issue, resultado de la CI y merge del PR con merge commit; con autorización, la integración en `main`) también se registran. Nada se registra si no se ejecutó.
