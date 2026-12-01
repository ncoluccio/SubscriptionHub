## Informe Testing
Veredicto: PASS
Tarea: 0.1 — Revisión documental de la etapa 0 (Configuración multiagente)
Iteración: 2/5
Fecha: 2026-12-01 · Base: HEAD 2891cdd + cambios sin commitear de Develop (8 archivos, 76+/57-)

### Comprobaciones ejecutadas (salida real)
| Comando | Resultado | Detalle |
|---|---|---|
| `test -f` sobre los 12 archivos | OK | Los 12 existen (CLAUDE.md, develop.md, testing.md, REQUIREMENTS, ARCHITECTURE, TESTING_GUIDELINES, ROADMAP, AGENT_WORKFLOW, DEVELOPMENT_LOG, README, .gitignore, .env.example). |
| `git status --short` / `git diff --stat` | OK | 8 archivos modificados (testing.md, CLAUDE.md, README, AGENT_WORKFLOW, ARCHITECTURE, REQUIREMENTS, ROADMAP, TESTING_GUIDELINES) + `docs/test-reports/` sin seguimiento. Coincide con el handoff. |
| Frontmatter (od + awk + node) | OK | Ambos empiezan por `---`, 0 CR, sin BOM, cierre en línea 6. develop: name=develop, tools=[Read, Write, Edit, Glob, Grep, Bash, WebFetch], model=inherit, description 277 car. testing: name=testing, tools=[Read, Write, Edit, Glob, Grep, Bash], model=inherit, description 261 car. Sin `: ` adicionales en valores. El cambio en testing.md (línea 17) está en el cuerpo, no en el frontmatter. |
| `git check-ignore -v .env` | OK (exit 0) | `.gitignore:30:.env	.env` |
| `git check-ignore -v .env.local` | OK (exit 0) | `.gitignore:31:.env.*	.env.local` |
| `git check-ignore -v .env.example` | OK (exit 1) | Sin salida: no ignorado. |
| `grep -nE 'eyJ\|sb_secret_\|sb_publishable_\|supabase\.co\|service_role='` en .env.example | OK (exit 1) | Sin coincidencias; claves Supabase vacías; solo `http://localhost:3000`. |
| `find . -path ./.git -prune -o (package.json, next.config.*, src, node_modules, tsconfig.json, tailwind.config.*, postcss.config.*, app, supabase, tests, *.ts, *.tsx, *.js) -print` | OK | Sin resultados (exit 0). |
| grep de formulaciones antiguas (`monthlyEquivalentCents`, `unitarios e integración`, `equivalentes mensuales × 12`, `importe / 3`, `*.test.*`) en *.md | OK | Solo aparecen en el informe de la iteración 1 (citas históricas). |
| grep de `test:coverage`/`test:integration`/`test:e2e` en *.md | OK | Presentes y coherentes en CLAUDE.md, README, REQUIREMENTS (RNF-05), ARCHITECTURE §8, ROADMAP (etapas 1, 2, 5, 7, 9), TESTING_GUIDELINES §1-§4. develop.md solo cita `test:e2e` (ver H1). |
| Referencias RN/RF/RNF (grep) en ROADMAP, ARCHITECTURE, TESTING_GUIDELINES | OK | RN-01..RN-13 citadas en ROADMAP; todos los IDs citados (RF-01..07, RF-01.4, RF-02.6, RF-05.4, RNF-02/03/07/08) existen en REQUIREMENTS. |
| Cálculo RN-06 y dinero (node) | OK | Ver abajo. |
| Lectura completa de todos los documentos | OK | Sin contradicciones; hallazgos menores H1–H5. |

#### Cálculo RN-06 (fecha = inicio + n meses, recortando al último día del mes, siempre desde el inicio)
- 31/01/2028 + 1 → febrero 2028 (bisiesto, 29 días): min(31, 29) = 29/02/2028.
- + 2 → marzo (31 días): 31/03/2028. (El cálculo acumulativo incorrecto 29/02 + 1 daría 29/03/2028.)
- + 3 → abril (30 días): 30/04/2028.
- Extra: + 13 → 28/02/2029 (no bisiesto).
El ejemplo de RN-06 y TESTING_GUIDELINES §3 (31 ene 2028 → 29 feb 2028 → 31 mar 2028 → 30 abr 2028) es correcto.

#### Cálculo de dinero (RN-01/03/04, TESTING_GUIDELINES §3, ROADMAP etapa 7)
- 10,00 € = 1.000 céntimos. Trimestral: 1.000 × 4 = 4.000 cént./año = 40,00 €; 4.000 / 12 = 333,33… → half-up 333 → 3,33 €/mes. Correcto.
- Tres de 10,00 € trimestral: 3 × 4.000 = 12.000 cént./año = 120,00 €; 12.000 / 12 = 1.000 → 10,00 €/mes. (Sumando mensuales redondeados: 3 × 333 = 999 → 9,99 €, explícitamente descartado.) Correcto.
- Semestral: 1.000 × 2 = 2.000 cént./año; 2.000 / 12 = 166,666… → 167 → 1,67 €. Correcto.
- Mensual: 12.000 / 12 = 1.000 (exacto); anual: 1.000 / 12 = 83,33… → 0,83 €.
- Desbordamiento: máximo 9.999.999 × 12 = 119.999.988 < 2^31 − 1; seguro con enteros.

### Verificación de hallazgos de la iteración 1
- H1 [mayor] — RESUELTO. RN-01 define coste anual entero (× 12/4/2/1), RN-03 gasto anual = suma de anuales y mensual = anual / 12 (también por categoría), RN-04 una sola división al final y half-up solo al mostrar, con ejemplo. RF-05.1/05.2, ARCHITECTURE §5 (`annualCostCents`, `monthlyFromAnnualCents`, regla de agregación), TESTING_GUIDELINES §3 y ROADMAP etapa 7 usan el mismo modelo y los mismos valores. Resultado único y deducible.
- H2 — RESUELTO. `test` = solo `tests/unit/`; `test:integration` separado; CI con jobs `integration`/`e2e` condicionados por `if`, sin `.skip`. Reflejado en CLAUDE.md, README, RNF-06, ARCHITECTURE §8, TESTING_GUIDELINES §1/§2/§4, ROADMAP 1/2/9.
- H3 — RESUELTO. `test:coverage` con `@vitest/coverage-v8`, umbral 90 % en `src/lib/domain/`; tarea y criterio en etapa 1; exigido en etapas 5, 7 y 9 (§2 y ROADMAP).
- H4 — RESUELTO. `(select auth.uid())` uniforme; columnas cualificadas; aclarado `and` con la condición de `user_id`.
- H5 — RESUELTO. Defaults `gen_random_uuid()`/`now()`, check `status`/`cancelled_at`, `trim` en `name`, `char_length(notes) <= 500`, FK `auth.users(id)` uniformes; test de integración del check en §3.
- H6 — RESUELTO. Paleta de 8 colores en RF-02.6, gris de "Sin categoría" no seleccionable, validación Zod contra `CATEGORY_COLORS`, check de BD en minúsculas, test y criterio en etapa 4.
- H7 — RESUELTO. "—" para `paused`/`cancelled` (RF-03.1, RN-07), al final al ordenar (RF-06.3); RF-05.4 con límites 0 y 30 incluidos, 31 fuera.
- H8 — RESUELTO. Año indicado en RN-06 y en §3.
- H9 — RESUELTO. Rutas de Testing idénticas en testing.md y AGENT_WORKFLOW regla 4; RN-04/08/13 en etapa 5, RN-04/08 en etapa 7, RN-09/11/12 en etapa 2.

Regresiones: no se detectan contradicciones nuevas. Etapas 0–11 coinciden entre ROADMAP y TESTING_GUIDELINES §2; enums, tablas, columnas, defaults, checks y RLS coherentes con RF/RN.

### Criterios de aceptación
- [x] Existen los 12 archivos — `test -f`.
- [x] CLAUDE.md define al Orchestrator, ciclo PASS/FAIL, límite de 5 iteraciones y reporte de bloqueo — CLAUDE.md "Ciclo obligatorio por tarea" pasos 4-7; plantilla de bloqueo en AGENT_WORKFLOW §3.
- [x] Develop y Testing subagentes nativos con frontmatter válido; Develop obligado a cumplir TESTING_GUIDELINES; Testing solo tests y docs de pruebas — parseo de frontmatter; develop.md:3 y :17; testing.md:14-20; AGENT_WORKFLOW regla 4.
- [x] RF, RNF y RN definidos, numerados y sin contradicciones — RF-01..RF-07, RN-01..RN-13, RNF-01..RNF-10; H1 resuelto y cálculos verificados.
- [x] Modelo de datos, RLS y arquitectura modular definidos — ARCHITECTURE §2-§3, §5.
- [x] Pruebas obligatorias y criterios por etapa definidos — TESTING_GUIDELINES §2-§3; ROADMAP etapas 0-11.
- [x] .gitignore excluye secretos; .env.example sin valores reales — `git check-ignore` y grep.
- [x] No hay código de aplicación ni Next.js inicializado — `find` sin resultados.

### Hallazgos (todos menores, no bloquean)
- [H1][menor] .claude/agents/develop.md:40 — Lista solo `lint`, `typecheck`, `test`, `build` y `test:e2e` "si hay entorno disponible", mientras TESTING_GUIDELINES §4 regla 2 y §2 exigen `test:coverage`, `test:integration` y `test:e2e` cuando la etapa lo requiere (y "no ejecutado" = FAIL). No es una contradicción bloqueante porque develop.md:17 subordina el agente a TESTING_GUIDELINES, pero la frase condicional puede llevar a Develop a omitir E2E y costar una iteración.
  Sugerencia: "ejecuta y confirma que pasan `lint`, `typecheck`, `test`, `build` y además los comandos que TESTING_GUIDELINES §2 exija para la etapa (`test:coverage`, `test:integration`, `test:e2e`)".
- [H2][menor] docs/ARCHITECTURE.md:188-197 (§7), 202-203 (§8); .env.example — `test:integration` "requiere las variables del proyecto de pruebas", pero no se nombran (¿se reutilizan `NEXT_PUBLIC_SUPABASE_URL`/`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` apuntando al proyecto de pruebas?) ni los nombres de los secretos de CI que condicionan los jobs. Puede resolverse en la etapa 1/2.
  Sugerencia: indicar en §7/§8 qué variables usa `test:integration` y el nombre de los secretos de GitHub.
- [H3][menor] docs/ARCHITECTURE.md:178 — `getNextRenewalDate(startDate, cycle, today)` "devuelve `null` si no está `active`", pero la firma no recibe el estado.
  Sugerencia: añadir `status` a la firma o mover la regla RN-07 a quien la llama.
- [H4][menor] docs/REQUIREMENTS.md:71 (RN-03), RF-05.5 — Con la regla vigente, la suma de las barras mensuales por categoría puede diferir ±1 céntimo del gasto mensual total. Ejemplo calculado: dos categorías con 10,00 € trimestral cada una → barras 3,33 + 3,33 = 6,66 €; total 8.000 / 12 = 666,67 → 6,67 €. Es aceptable (Develop lo menciona), pero no está documentado y podría provocar discrepancias en el E2E de la etapa 7.
  Sugerencia: añadir a RN-03/RN-04 una frase: "la suma de los mensuales por categoría mostrados puede diferir ±1 céntimo por categoría del total; el total es la referencia".
- [H5][menor] Cosmético: CLAUDE.md:62-69, los comentarios del bloque de comandos tienen dos alineaciones distintas; docs/TESTING_GUIDELINES.md:39 "166,67 redondeado half-up" (el valor exacto es 166,666…, como RN-04 escribe "333,33…").

### Tests añadidos
- Ninguno (etapa documental, sin código ejecutable).

### Archivos modificados por Testing
- docs/test-reports/etapa-00-configuracion-iter-2.md (nuevo)
