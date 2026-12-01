## Informe Testing
Veredicto: FAIL
Tarea: 0.1 — Revisión documental de la etapa 0 (Configuración multiagente)
Iteración: 1/5
Fecha: 2026-12-01 · Commit revisado: 2891cdd (árbol limpio)

### Comprobaciones ejecutadas (salida real)
| Comando | Resultado | Detalle |
|---|---|---|
| `test -f` sobre los 12 archivos | OK | Los 12 existen: CLAUDE.md (73 líneas), develop.md (79), testing.md (68), REQUIREMENTS (95), ARCHITECTURE (197), TESTING_GUIDELINES (99), ROADMAP (158), AGENT_WORKFLOW (93), DEVELOPMENT_LOG (32), README (55), .gitignore (58), .env.example (13). `git ls-files` lista exactamente estos 12. |
| Parseo de frontmatter (awk + node) | OK | Ambos empiezan por `---`, sin CRLF ni BOM. develop: name=develop, tools=[Read, Write, Edit, Glob, Grep, Bash, WebFetch], model=inherit, description 277 car. testing: name=testing, tools=[Read, Write, Edit, Glob, Grep, Bash], model=inherit, description 261 car. Sin `: ` adicionales ni caracteres YAML reservados en los valores. Además, este agente se ha cargado como `subagent_type: "testing"`. |
| `git check-ignore -v .env` | OK (exit 0) | `.gitignore:30:.env	.env` |
| `git check-ignore -v .env.local` | OK (exit 0) | `.gitignore:31:.env.*	.env.local` |
| `git check-ignore -v .env.example` | OK (exit 1) | Sin salida: no ignorado. |
| Revisión de `.env.example` + grep de patrones de secretos (`eyJ…`, `sb_secret_`, `sb_publishable_`, `supabase.co`, `service_role=`) | OK | Claves Supabase vacías; solo `http://localhost:3000` como valor. Grep sin coincidencias. |
| Coherencia entre documentos (lectura completa) | ERROR | Ver H1 (regla de negocio contradictoria) y menores H2–H9. Etapas 0–11 coinciden entre ROADMAP y TESTING_GUIDELINES §2; RN-01..RN-13 solo se definen en REQUIREMENTS y las referencias de ARCHITECTURE/ROADMAP/TESTING_GUIDELINES apuntan a IDs existentes; enums y tablas coherentes; comandos coherentes entre CLAUDE.md, README y develop.md. |
| Verificación RN-06 (`date -d` + node) | OK | Ver cálculo abajo. |
| `find . -path ./.git -prune -o (package.json, next.config.*, src, node_modules, tsconfig.json, tailwind.config.*, postcss.config.*, app, *.ts, *.tsx, *.js) -print` | OK | Sin resultados (exit 0). |

#### Cálculo RN-06
Regla: fecha = inicio + n × periodo (en meses), recortando el día al último día del mes destino, siempre desde la fecha de inicio.
- Inicio 31/01/2028, mensual. n=1 → febrero 2028. 2028 es bisiesto (divisible por 4, no por 100) → febrero tiene 29 días; min(31, 29) = **29/02/2028**. `date -d 2028-02-29` válido; `date -d 2028-02-30` inválido.
- n=2 → marzo 2028, 31 días; min(31, 31) = **31/03/2028** (no 29/03/2028, que sería el resultado acumulativo incorrecto 29/02 + 1 mes; calculado: 2028-03-29).
- Comprobación extra: n=3 → 30/04/2028; n=13 → 28/02/2029 (2029 no bisiesto).

El ejemplo del documento (31 ene → 29 feb 2028 → 31 mar 2028) es **correcto**. Solo falta indicar el año de la fecha de inicio (H8).

### Criterios de aceptación
- [x] Existen los 12 archivos — `test -f` y `git ls-files`.
- [x] CLAUDE.md define al Orchestrator, ciclo PASS/FAIL, límite de 5 iteraciones y reporte de bloqueo — CLAUDE.md:1-24, 33-36 (paso 7 "Bloqueo"); plantilla en AGENT_WORKFLOW.md:81-89.
- [x] Develop y Testing son subagentes nativos con frontmatter válido; Develop obligado a cumplir TESTING_GUIDELINES; Testing solo tests y docs de pruebas — frontmatter parseado; develop.md:3, 17; testing.md:14-20; TESTING_GUIDELINES.md:3.
- [ ] Requisitos funcionales, no funcionales y reglas de negocio definidos y numerados — RF-01..RF-07, RN-01..RN-13 y RNF-01..RNF-10 existen y están numerados, **pero** RN-04 es contradictoria con RN-01/RN-03 (H1): la regla de cálculo monetario no está definida de forma verificable.
- [x] Modelo de datos, RLS y arquitectura modular definidos — ARCHITECTURE §2-§3 (menores H4, H5).
- [x] Pruebas obligatorias y criterios por etapa definidos — TESTING_GUIDELINES §2-§3, ROADMAP etapas 0-11 (menores H2, H3).
- [x] .gitignore excluye secretos; .env.example sin valores reales — check-ignore y revisión.
- [x] No hay código de aplicación ni Next.js inicializado — `find` sin resultados.

### Hallazgos
- [H1][mayor] docs/REQUIREMENTS.md:68,70,71 (y docs/TESTING_GUIDELINES.md:33, docs/ARCHITECTURE.md:174) — RN-04 es contradictoria con RN-01 y RN-03. RN-04 exige "cálculos en céntimos enteros" y "redondeo solo al mostrar", pero RN-01 divide entre 3/6/12, lo que produce céntimos no enteros (10,00 € trimestral = 1000/3 = 333,33 céntimos). Para cumplir "céntimos enteros" hay que redondear durante el cálculo, lo que rompe "solo al mostrar" y la equivalencia de RN-03 ("× 12 equivale a suma de costes anuales").
  Reproducción: 3 suscripciones de 10,00 € trimestrales. Redondeando por suscripción: 3 × 333 = 999 cént./mes → 9,99 €/mes; × 12 = 119,88 €/año. Suma de costes anuales: 3 × 40,00 = 120,00 €/año.
  Esperado: un único resultado deducible de las reglas (TESTING_GUIDELINES §3 exige testear precisamente "10,00 € trimestral"). / Obtenido: dos resultados válidos según qué regla se priorice (119,88 € vs 120,00 €; 9,99 € vs 10,00 €).
  Sugerencia: redefinir RN-04 de forma inequívoca, p. ej.: "Se agrega en céntimos enteros de coste anual (`annualCostCents` = importe en céntimos × 12/4/2/1 según periodicidad, siempre entero). Gasto anual = suma de costes anuales. Gasto mensual = gasto anual / 12, redondeado half-up a céntimo solo al mostrar. El equivalente mensual de una suscripción individual se muestra redondeado half-up." Ajustar ARCHITECTURE:174 (documentar qué devuelve `monthlyEquivalentCents` o derivarlo de `annualCostCents`) y añadir en TESTING_GUIDELINES:33 los valores esperados (10,00 € trimestral → 3,33 € mostrado; 3 × 10,00 € trimestral → 10,00 €/mes y 120,00 €/año).

- [H2][menor] CLAUDE.md:65, docs/ARCHITECTURE.md:196, docs/TESTING_GUIDELINES.md:68 — `npm run test` incluye integración contra Supabase ("unitarios e integración"), pero el CI ejecuta `test` en cada push/PR sin condicionarlo a secretos (solo el job E2E es condicional) y las directrices prohíben `.skip` sin justificación. Sin secretos del proyecto de pruebas, el CI fallaría o habría que saltar tests.
  Reproducción: leer las tres líneas citadas. / Esperado: comportamiento definido sin credenciales. / Obtenido: indefinido.
  Sugerencia: separar scripts (`test` = unitarios; `test:integration` = RLS con secretos, job de CI condicional como el E2E) o documentar que las integraciones se omiten explícitamente cuando faltan las variables; reflejarlo en CLAUDE.md, README:51 y TESTING_GUIDELINES §1-§2.

- [H3][menor] docs/ROADMAP.md:43,94,134; docs/TESTING_GUIDELINES.md:24,32 — Se exige cobertura ≥ 90 % (etapas 5 y 9) pero no hay comando ni proveedor de cobertura previsto (no figura en los scripts de CLAUDE.md/README ni en las tareas de la etapa 1).
  Sugerencia: añadir a la etapa 1 un script `test:coverage` (Vitest + `@vitest/coverage-v8`, umbral 90 % de líneas en `src/lib/domain/**`) y listarlo en CLAUDE.md y README.

- [H4][menor] docs/ARCHITECTURE.md:138 vs 141-142 — Las políticas base usan `(select auth.uid())` y las de propiedad cruzada `auth.uid()`. Además, en las subconsultas conviene calificar `category_id`/`subscription_id` con la tabla protegida (`subscriptions.category_id`, `payments.subscription_id`) para evitar ambigüedades.
  Sugerencia: usar `(select auth.uid())` de forma uniforme y calificar las columnas.

- [H5][menor] docs/ARCHITECTURE.md:105,108,114,116,124,130 — `subscriptions.id`/`payments.id` no indican `default gen_random_uuid()`; `created_at`/`updated_at` de subscriptions/payments no indican `default now()` (sí en categories); `cancelled_at` dice "coherente con status (check)" sin definir la expresión; `subscriptions.name` no indica `trim` como sí `categories.name`.
  Sugerencia: completar defaults y escribir el check, p. ej. `check ((status = 'cancelled') = (cancelled_at is not null))`, y `char_length(trim(name)) between 1 and 100`.

- [H6][menor] docs/REQUIREMENTS.md:22 — "hex de una paleta predefinida": la paleta no está definida en ningún documento y el check de BD (ARCHITECTURE:96) acepta cualquier hex. Sugerencia: listar la paleta en REQUIREMENTS o indicar que se valida con Zod contra una constante en `src/features/categories/schemas.ts`.

- [H7][menor] docs/REQUIREMENTS.md:28,46,72 — RF-03.1 muestra "próxima renovación" en el listado para todas las suscripciones, pero no se define qué mostrar para `paused`/`cancelled` (RN-05 no distingue estado). RF-05.4 "próximos 30 días" no explicita límites (TESTING_GUIDELINES:36 sí: 0 y 30 incluidos). Sugerencia: indicar p. ej. "—" para no activas y llevar los límites a RF-05.4.

- [H8][menor] docs/REQUIREMENTS.md:73 — El ejemplo de RN-06 es correcto, pero "31 ene" no indica año; escribir "31 ene 2028" (el 29 feb depende de que el año sea bisiesto).

- [H9][menor] .claude/agents/testing.md:17 vs docs/AGENT_WORKFLOW.md:47 — Rutas permitidas a Testing distintas: testing.md `**/*.test.ts`, `**/*.test.tsx`, `**/*.spec.ts`; AGENT_WORKFLOW `*.test.*`/`*.spec.*`. Sugerencia: unificar. Además, RN-04, RN-08 y RN-13 no se citan en ningún objetivo de etapa de ROADMAP (recomendable citarlas en etapas 5/7).

### Tests añadidos
- Ninguno (etapa documental, sin código ejecutable).

### Archivos modificados por Testing
- docs/test-reports/etapa-00-configuracion-iter-1.md (nuevo)
