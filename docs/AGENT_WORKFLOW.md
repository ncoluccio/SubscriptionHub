# Flujo de trabajo entre agentes — SubscriptionHub

## 1. Agentes

| Agente | Archivo | Mecanismo | Rol |
|---|---|---|---|
| Orchestrator | `CLAUDE.md` | Sesión principal de Claude Code | Planifica, define criterios, delega, coordina, registra y hace commits |
| Develop | `.claude/agents/develop.md` | Subagente nativo (`Agent`, `subagent_type: "develop"`) | Implementa cumpliendo `TESTING_GUIDELINES.md` |
| Testing | `.claude/agents/testing.md` | Subagente nativo (`Agent`, `subagent_type: "testing"`) | Revisa, prueba, añade regresiones, emite PASS/FAIL |

Cada subagente se ejecuta en su propio contexto aislado: solo conoce lo que recibe en el brief y lo que lee del repositorio. Por eso el brief debe ser autocontenido. Los subagentes no se invocan entre sí; toda comunicación pasa por el Orchestrator.

> Nota: Claude Code carga las definiciones de `.claude/agents/` al iniciar la sesión. Si se crean o modifican durante una sesión, puede ser necesario reiniciarla (o usar `/agents`) para que estén disponibles.

## 2. Ciclo por tarea

```
           ┌──────────────┐
           │ Orchestrator │  planifica tarea + criterios
           └──────┬───────┘
                  │ brief
                  ▼
           ┌──────────────┐
     ┌────►│   Develop    │  implementa + comprobaciones propias
     │     └──────┬───────┘
     │            │ handoff
     │            ▼
     │     ┌──────────────┐
     │     │   Testing    │  revisión independiente + pruebas
     │     └──────┬───────┘
     │            │ informe
     │            ▼
     │     ┌──────────────┐
     │     │ Orchestrator │──── PASS ──► verificar rutas de Testing → log → roadmap → commit
     │     └──────┬───────┘
     │            │ FAIL (iteración < 5)
     └────────────┘ hallazgos íntegros
                  │ FAIL en iteración 5
                  ▼
            Reporte de bloqueo al usuario (se detiene)
```

Reglas:
1. Iteración = un par Develop → Testing. Máximo 5 por tarea.
2. Ante FAIL, el Orchestrator reenvía a Develop **todos** los hallazgos tal como los redactó Testing, más el número de iteración.
3. Testing revisa siempre el estado actual completo, no solo los hallazgos previos (para detectar regresiones).
4. Tras PASS, el Orchestrator comprueba con `git status`/`git diff --stat` que Testing solo modificó `tests/**`, `**/*.test.ts`, `**/*.test.tsx`, `**/*.spec.ts`, `**/*.spec.tsx` o `docs/test-reports/**` (y `docs/TESTING_GUIDELINES.md` si se le indicó). Es la misma lista que figura en `.claude/agents/testing.md`. Si no, la revisión se invalida.
5. Ninguna aprobación con comprobaciones fallidas o no ejecutadas.
6. El Orchestrator no edita código para resolver hallazgos.

## 3. Plantillas

### Brief Orchestrator → Develop

```
Tarea: <etapa>.<n> — <título>
Iteración: <n>/5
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
Criterios de aceptación: <los mismos que recibió Develop>
Comprobaciones obligatorias: <según TESTING_GUIDELINES §2>
Handoff de Develop: <íntegro>
Recuerda: solo puedes modificar tests y documentación de pruebas.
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

Tras cada invocación de subagente, el Orchestrator añade una entrada en `DEVELOPMENT_LOG.md` con: fecha, etapa/tarea, agente, iteración, resultado (handoff o veredicto), comandos ejecutados con su resultado real y referencia al informe en `docs/test-reports/`. Nada se registra si no se ejecutó.
