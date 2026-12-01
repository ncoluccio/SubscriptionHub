## Informe Testing
Veredicto: PASS
Tarea: 0.2 — Corrección de hallazgos menores de la revisión documental de la etapa 0
Iteración: 1

### Comprobaciones ejecutadas (salida real)
| Comando | Resultado | Detalle |
|---|---|---|
| `git status --short` | OK | 5 archivos `M`: .claude/agents/develop.md, CLAUDE.md, docs/ARCHITECTURE.md, docs/REQUIREMENTS.md, docs/TESTING_GUIDELINES.md. Todos permitidos. |
| `git diff --stat` | OK | 5 files changed, 15 insertions(+), 11 deletions(-). Coincide con el handoff. |
| `git diff` (revisión completa) | OK | Los cambios se limitan a H1–H5; no hay cambios colaterales. |
| `git diff HEAD --stat -- .gitignore .env.example` | OK | Sin salida: ninguno de los dos cambia. |
| `head -8` de develop.md y testing.md | OK | Frontmatter válido en ambos (`name`, `description`, `tools`, `model`). |
| `git check-ignore -v .env` | OK (exit 0) | `.gitignore:30:.env` |
| `git check-ignore -v .env.local` | OK (exit 0) | `.gitignore:31:.env.*` |
| `git check-ignore -v .env.example` | OK (exit 1) | No se ignora. |
| `cat .env.example` | OK | Las 4 variables; claves Supabase vacías; solo `http://localhost:3000` como valor; nota de no añadir `SUPABASE_SERVICE_ROLE_KEY`. |
| `find . -path ./.git -prune -o ( package.json / next.config* / src / tsconfig.json / node_modules ) -print` | OK | Sin resultados. |
| `grep -rn` de `getNextRenewalDate`, `service_role`, `SUPABASE_`, `SITE_URL`, `E2E_BASE_URL`, `secrets` en *.md y .env.example | OK | `getNextRenewalDate` solo en ARCHITECTURE:178 (firma nueva). Todas las menciones de `service_role` lo prohíben. Los nombres de variables coinciden en ARCHITECTURE §7, §8 y .env.example. |
| `cat -A` del bloque de comandos de CLAUDE.md | OK | Todos los comentarios empiezan en la misma columna; los comandos no cambian. |
| Cálculo a mano de RN-03 y TESTING_GUIDELINES:39 | OK | Ver los criterios. |
| lint / typecheck / test / build | No aplica | No existe package.json. TESTING_GUIDELINES §2 marca «—» para la etapa 0 y se aplica la revisión documental de §6. |

### Criterios de aceptación
- [x] **H1 resuelto**. En develop.md:40 se quitó «si hay entorno disponible» y ahora se exigen los comandos de TESTING_GUIDELINES §2 (`test:coverage`, `test:integration`, `test:e2e`). Una comprobación no ejecutada cuenta como FAIL y el handoff va con estado `BLOQUEADO`, que es un estado ya definido en develop.md:52. Es coherente con TESTING_GUIDELINES §4 regla 2 (línea 73).
- [x] **H2 resuelto**. ARCHITECTURE §7 nombra las variables que usan integración y E2E (`NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, apuntando al proyecto de pruebas) y los secretos de GitHub (esos mismos dos nombres). `NEXT_PUBLIC_SITE_URL` y `E2E_BASE_URL` no son secretos y se fijan en el workflow. Estos nombres coinciden con la tabla de §7 y con .env.example, así que no hace falta cambiar .env.example. Nunca se usa `service_role`. Lo de `signUp` con confirmación de email desactivada es coherente con ARCHITECTURE:155 (§4).
  - **Afirmación de §8 (job previo con `output`): correcta.** En GitHub Actions no se puede usar el contexto `secrets` en el `if` de un job (en `jobs.<id>.if` solo están `github`, `needs`, `vars` e `inputs`). El patrón habitual es que un job previo compruebe si los secretos existen (p. ej. `env: X: ${{ secrets.X }}` y `[ -n "$X" ]`) y publique el resultado como `outputs`, que luego leen `integration` y `e2e` con `needs.<job>.outputs.<x> == 'true'`. Es coherente con «el job se omite entero, nunca `.skip`» y con ROADMAP:49.
- [x] **H3 resuelto**. La firma ahora es `getNextRenewalDate(startDate, cycle, status, today)`: devuelve `null` si `status` no es `active` (RN-07) y, si no, aplica RN-05 y RN-06. Es coherente con TESTING_GUIDELINES:41 (`paused`/`cancelled` no tienen próxima renovación) y con :42.
- [x] **H4 resuelto**. RN-03, RF-05.5 y ARCHITECTURE §5 documentan que la suma de las barras puede diferir del total y que el total es la referencia. Es coherente con RN-04 (una sola división sobre el total, half-up al mostrar). No cambia valores esperados de TESTING_GUIDELINES ni de ROADMAP etapa 7 (ROADMAP:118 solo pide el gráfico con colores).
  - Verificación a mano: cada categoría con 10,00 € trimestral suma 4.000 céntimos al año; 4.000 / 12 = 333,33… → 333 → 3,33 €. Dos categorías: 3,33 + 3,33 = 6,66 €. El total es 8.000 / 12 = 666,67 → 667 → 6,67 €. Diferencia de 1 céntimo, **correcto**.
  - La cota «hasta 1 céntimo por categoría» es correcta, aunque holgada. Cada redondeo half-up introduce un error de 0,5 céntimos como máximo, así que |Σ redondeo(aᵢ) − redondeo(Σ aᵢ)| ≤ (n+1)/2 ≤ n para n ≥ 1.
- [x] **H5 resuelto**. CLAUDE.md tiene los comentarios alineados en una sola columna y los comandos no cambian. TESTING_GUIDELINES:39: 2.000 / 12 = 166,666… → half-up 167 → 1,67 €, **correcto**, y el formato es el mismo que el «333,33…» de RN-04.
- [x] **La coherencia entre documentos se mantiene**. Etapas, RN, modelo de datos, scripts (CLAUDE.md, README, ARCHITECTURE §8, TESTING_GUIDELINES §2/§4, ROADMAP), variables de entorno y rutas no cambian salvo lo descrito, y no hay contradicciones.
- [x] **.env.example sigue sin valores reales y .gitignore no cambia** (`git diff HEAD` vacío en ambos).
- [x] **Sigue sin haber código de aplicación ni Next.js** (`find` sin resultados).
- [x] **La etapa 0 sigue cumpliendo TESTING_GUIDELINES §6 sin regresiones**: archivos presentes, frontmatter válido, coherencia, prohibiciones de Testing y límite de 5 iteraciones intactos, `.gitignore` y `.env.example` correctos, sin Next.js.

### Hallazgos
- [H1][menor] docs/ARCHITECTURE.md:197 frente a :199. La línea 197 «recomienda» un proyecto Supabase de pruebas separado, mientras que la 199 exige que integración y E2E apunten al proyecto de pruebas, «nunca al de producción». Esto, en la práctica, hace obligatorio el proyecto separado.
  Sugerencia: cambiar «Se recomienda» por «Se usa» en la línea 197. Puede hacerse en la etapa 1 o 2.
- [H2][menor] README.md:46. El comentario dice «completar con los datos del proyecto Supabase» y no aclara que, para `test:integration` y `test:e2e`, `.env.local` debe apuntar al proyecto de pruebas (ARCHITECTURE §7).
  Sugerencia: añadir una referencia a ARCHITECTURE §7 en la etapa 1, cuando se escriba la puesta en marcha real.

### Tests añadidos
- Ninguno (etapa documental, sin código ejecutable).

### Archivos modificados por Testing
- docs/test-reports/etapa-00-menores-iter-1.md (nuevo)
