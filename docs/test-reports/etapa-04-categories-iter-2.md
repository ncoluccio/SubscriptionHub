## Informe Testing

Veredicto: PASS
Tarea: 4.1 — Gestión de categorías (Etapa 4), issue GitHub #11
Iteración: 2
Rama revisada: feature/04-categories
Commit base (HEAD): 680c41e (= develop) — Estado del árbol: cambios sin commit (entrega de Develop de la etapa 4 + correcciones H1–H3 y foco en diálogos; `git diff --stat` rastreado: 24 archivos +470 −112, el mismo que declara Develop) + tests de Testing + informes.

Fecha: 2026-12-02. Entorno: Windows 11, 8 CPU, Docker con Supabase local. `npm run dev` del usuario en el puerto 3000 sin tocar; E2E en 3201 y test:dev en 3100.

### Comprobaciones ejecutadas (salida real)

| Comando | Resultado | Detalle |
|---|---|---|
| `git branch --show-current` | OK | `feature/04-categories` |
| `git status` | OK | Cambios sin commit dentro del alcance (categorías, UI compartida, `src/lib/focus-wrap.ts`, 2 migraciones, seed, pgTAP, configuración de Playwright, helpers y tests, docs) |
| `git log --oneline develop..HEAD` | OK | Vacío |
| `git rev-parse main` / `develop` / `HEAD` | OK | main = 04cda6f (coincide con el brief); develop = HEAD = 680c41e |
| `git diff develop main --stat` | OK | 133 archivos: etapas 1–3 en develop y aún no en main (esperado; main sin cambios) |
| `git diff develop...HEAD --stat` / `git diff --stat` | OK | Vacío / 24 archivos +470 −112 |
| `git ls-files \| grep -E '(^\|/)\.env'` | OK | Solo `.env.example` y `.env.test.example`; `.env.local` y `.env.test.local` ignorados |
| `npm ci --dry-run` (`npm ci` real excluido) | OK | exit 0; `package-lock.json` sha256 face9b7d… antes y después y `package.json` sin diff |
| `npx supabase db reset` | OK | 3 migraciones (`initial_schema`, `default_categories`, `categories_update_columns`) + seed; 2 cuentas / 20 categorías / 13 suscripciones / 13 pagos |
| `npx supabase db lint --fail-on warning` | OK | exit 0, «No schema errors found» |
| `npm run db:types` + `git diff --exit-code src/types/database.ts` | OK | exit 0, sin diff |
| `npm run lint` | OK | exit 0 (también tras añadir mi test) |
| `npm run format:check` | OK | «All matched files use Prettier code style!» (también tras añadir mi test) |
| `npm run typecheck` | OK | exit 0 (también tras añadir mi test) |
| `npm run test` | OK | 27 archivos, 557 aprobados / 0 fallidos |
| `npm run test:coverage` | OK | 557/557; 100 % statements (235/235), branches (179/179), functions (50/50), lines (196/196) |
| `npm run test:db` | OK | 60 tests, PASS |
| Catálogo de privilegios (`information_schema`) | OK | `categories`: authenticated con SELECT/INSERT/DELETE de tabla y UPDATE solo de columnas `name` y `color`; `subscriptions` y `payments`: authenticated con SELECT/INSERT/UPDATE/DELETE (sin tocar) |
| `npm run test:integration` ×2 sin reset | OK | Ejec. 1: 8 archivos, 201/0; ejec. 2: 201/0. Limpieza inicio 0 / fin 31 en ambas; conteos 2/20/13/13 antes, entre y después |
| `npm run test:e2e` ×5 seguidas, configuración por defecto (`E2E_BASE_URL=http://localhost:3201`, 2 workers) | OK | 61/61 en las 5: 1,4 min (84 s total), 1,3 min (79 s), 1,1 min (67 s), 1,1 min (69 s), 1,2 min (76 s). 0 flaky, 0 fallidos. Log del servidor: 0 errores en las 5 (avisos esperados de cookies manipuladas 18/18/18/18/12) |
| `npm run test:e2e` con `E2E_WORKERS=4` ×2 | OK | 61/61 (1,3 min) y 61/61 (1,2 min); 0 errores en el log (avisos 18 y 12). Margen suficiente con 4 workers en esta máquina |
| `npm run test:e2e` (6.ª, tras añadir mi test) | OK | 62/62 en 50,3 s, 2 workers, log 0 errores (avisos 9) |
| Estrés del foco: `testing-categories.spec.ts:119` + `categories.spec.ts:427`, `--repeat-each=15`, 4 workers | OK | 30/30, log 0 errores |
| Estrés de mi test nuevo de ciclo de Tab, `--repeat-each=8`, 4 workers | OK | 8/8 |
| `npm run test:dev` | OK | 3/3; log de `next dev`: 0 errores ni insights |
| `npm run build` | OK | exit 0; `/categories` dinámica (ƒ) |
| Prueba independiente de H2 (fallo forzado) | OK | ver «H2» |
| Prueba de `failOnFlakyTests` | OK | ver «H1» |
| PATCH por REST de `id`/`user_id`/`created_at`/`updated_at` de una categoría propia | OK | ver «H3» |
| Sin N+1 (log de Kong, 10 min) | OK | 176 × `GET /rest/v1/categories?select=id,name,color,subscriptions(count)`; las consultas extra (`subscriptions?select=category_id`, `categories?select=id,name,color,user_id`) son todas del user-agent `node` (tests), ninguna de la app |
| Búsqueda de secretos | OK | Sin JWT, `sb_secret`, claves publicables literales, `service_role` en uso ni claves privadas en el diff ni en los archivos nuevos (único resultado: el texto de mi informe de la iter. 1). `test-logs/`, `playwright-report*/` y `test-results/` sin contraseñas `pw-<uuid>` al terminar |
| Hashes `.env.local` / `.env.test.local` / `ci.yml` | OK | a8f96614… / 4a342605… / fca931e5… al inicio y al final |
| Estado final | OK | Supabase reseteado (2/20/13/13); solo el puerto 3000 del usuario escuchando; ningún servidor ni tarea en segundo plano de Testing; specs temporales borrados |

### Verificación de H1 (inestabilidad E2E)

- Causa medida y documentada por Develop (contención de la máquina con 4 workers; Supabase Auth ~0,2 s) en `tests/e2e/helpers/workers.ts` y `docs/TESTING_GUIDELINES.md` §3. Corrección sin esperas arbitrarias: 2 workers locales por defecto (`E2E_WORKERS` configurable, valor inválido → error; cubierto por `tests/unit/e2e-workers.test.ts`), plazo explícito `AUTH_NAVIGATION_TIMEOUT = 20_000` solo en las navegaciones tras el login, sin `waitForTimeout`, `retries: 0` en local.
- 5 ejecuciones completas seguidas en verde + 2 con 4 workers + 1 más tras mi test: 8/8 en verde, 0 errores en el log del servidor.
- `failOnFlakyTests`: spec temporal que falla si `testInfo.retry === 0`. Con `CI=1`: 1 worker, el intento 1 falla y el reintento pasa → resumen «1 flaky», anotación `::error` de GitHub y **exit 1**. Control sin `CI` y con `--retries=1`: «flaky» y exit 0. Spec borrado (`ls tests/e2e/zz*` → no existe).

### Verificación de H2 (contraseñas en artefactos)

Spec temporal con 2 tests forzados a fallar: (1) cuenta confirmada, login con la contraseña `pw-<uuid>` rellenada con `fill` (en claro en el título del paso «Fill …»), «Mostrar contraseña» pulsado (campo `type=text`), `console.log` de la contraseña, `test.step` con la contraseña en el título, adjunto de texto con la contraseña y mensaje de `expect` con la contraseña; (2) `/register` con una contraseña literal no `pw-` en los campos «Contraseña» y «Confirmar contraseña».

- Búsqueda de la contraseña `pw-<uuid>` de la ejecución en `playwright-report/` (incluidos `data/*.md`), en el JSON del informe HTML (zip base64 incrustado en `index.html`, extraído y descomprimido) y en `test-results/`: **0 coincidencias**. No se generó ningún zip de traza (`trace: "off"`).
- `error-context.md`: `textbox "Contraseña" [active] [ref=e20]: [contraseña oculta]`; mensajes de error, pasos, adjunto y stdout guardado: `[contraseña oculta]`.
- La contraseña literal del test 2 solo aparece en artefactos como código fuente del propio test (fragmento de código y título del paso `Fill "…"`); en la instantánea ARIA de los campos está oculta. No es un secreto (literal en el repositorio) y la suite solo usa literales ficticios.
- Limitación conocida y documentada: la salida en vivo del reporter `list`/`github` no se limpia (el `console.log` forzado apareció en la consola). Ningún test imprime contraseñas.
- Spec borrado; `testing-categories.spec.ts` y el adversarial no se tocaron durante la prueba.

### Verificación de H3 (privilegios de columna)

- Migración `20261202130000_categories_update_columns.sql`: `revoke update` de tabla y `grant update (name, color)` a `authenticated`. pgTAP 60/60 (`table_privs_are` + 6 `column_privs_are` + anon/service_role/PUBLIC sin privilegios de columna). `subscriptions` y `payments` sin cambios; patrón anotado en ARCHITECTURE §10 para las etapas 5–6.
- REST directa con el JWT de la cuenta sembrada Ana sobre una categoría propia: PATCH de `id`, `user_id` (propio y ajeno), `created_at`, `updated_at` y `name`+`id` → los 6 **HTTP 403 / 42501**; relectura idéntica a la previa (estado intacto). PATCH de `name`+`color` → 200 y `updated_at` actualizado por el trigger. La edición en la app sigue funcionando (E2E «edición» en verde).
- Integración de Develop («columnas protegidas (H3)») en verde.

### Verificación del arreglo de foco (`src/lib/focus-wrap.ts`)

- Revisión: solo actúa con `Tab` sin Alt/Ctrl/Meta y si el evento no está ya `defaultPrevented`; el `onKeyDown` de props se llama primero y puede anularlo con `preventDefault`; fuera de los extremos no hace nada (Tab nativo); Escape y el resto de teclas no se tocan; no cambia roles, ARIA ni el árbol de accesibilidad (sin efecto en el cursor virtual de los lectores de pantalla). Respeta `disabled`/`inert`, elementos no renderizados y el orden de los grupos de radios (solo el marcado es tabulable).
- Foco inicial («Nombre» / «Cancelar»), Escape y foco de retorno al disparador: cubiertos por los E2E de Develop (`categories.spec.ts:143`, `:284`, `:296`, `:410–418`, `:427`) en verde.
- Mi test de la iteración 1 (`testing-categories.spec.ts:119`, bucle de 8 Tab) estable: 5 ejecuciones completas + 2 con 4 workers + 15 repeticiones con 4 workers, todas en verde. No es necesario `expect.poll`; se mantiene la aserción síncrona, que es la que comprueba que el foco nunca sale.
- Test de regresión añadido (ver abajo): recorrido completo con Tab y con Mayús+Tab en el diálogo de alta en modo «Personalizado» (incluye el campo hexadecimal) y en el de edición; los dos sentidos visitan exactamente los mismos elementos en orden inverso, un único radio en el orden de tabulación, el botón «Cerrar» incluido, y el foco nunca sale; Escape cierra y devuelve el foco a «Nueva categoría».

### Criterios de aceptación

- [x] Listado `/categories` (solo las propias, nombre, color, nº de suscripciones en una sola consulta, buscador, orden, contador, estados de carga/vacío/error/sin resultados): E2E «listado y búsqueda» en verde; Kong sin N+1.
- [x] Crear (validación cliente/servidor, trim, 1–50, duplicados sin distinguir mayúsculas también en BD, hex válido, identidad desde la sesión, cierre tras éxito, datos conservados ante error, sin envíos duplicados, concurrencia): unit, integración y E2E en verde.
- [x] Selector de color (9 colores con nombre + personalizado, vista previa, teclado): unit `category-colors` y E2E (Develop y Testing).
- [x] Editar (valores actuales, validaciones, nombre de otra rechazado, `id`/`user_id`/`created_at` intactos, `updated_at` por trigger): integración, E2E y, ahora también en la BD, PATCH REST rechazado con 42501 (H3).
- [x] Eliminar (confirmación con nombre, en uso impedido, 23503 gestionado, concurrencia borrado/alta): E2E e integración adversarial de Testing en verde.
- [x] Predeterminadas (10 por usuario, sin duplicados, editables/eliminables, nunca recreadas, sin claves administrativas): pgTAP, integración, catálogo.
- [x] Seguridad (identidad, solo propias, ids manipulados, `user_id` no modificable, nada sin sesión, RLS intacta, SECURITY DEFINER D16): integración adversarial de Testing y de Develop en verde; privilegios de columna verificados en catálogo y por REST.
- [x] UX/accesibilidad (foco en diálogos, teclado, etiquetas, 375 px, español): E2E en verde y arreglo de foco verificado.
- [x] Quality Gates: todas las comprobaciones obligatorias ejecutadas en esta rama en verde, E2E estable (8 ejecuciones completas seguidas en verde).
- [x] H1, H2 y H3 resueltos según las decisiones del Orchestrator (ver secciones anteriores).

### Hallazgos

- [H4][menor, informativo] `supabase/migrations/20261202130000_categories_update_columns.sql` — Los privilegios de columna solo cubren `UPDATE`: `authenticated` conserva `INSERT` en todas las columnas, así que por REST directa un usuario puede **crear** una categoría propia con `created_at`/`updated_at` falsos (o un `id` elegido).
  Reproducción: `POST /rest/v1/categories` con el JWT de Bruno y `{"user_id":<propio>,"name":"Fecha falsa","color":"#123456","created_at":"2000-01-01T00:00:00Z","updated_at":"2000-01-01T00:00:00Z"}`.
  Esperado (si se quisiera la misma garantía que en UPDATE): rechazo o valores del servidor / Obtenido: HTTP 201 con las fechas de 2000.
  Impacto: solo afecta a filas propias, `user_id` sigue protegido por RLS, la app nunca envía esas columnas (E2E de la iter. 1 con campos inyectados en `createCategory`). Fuera del alcance de H3 (que era UPDATE). Sugerencia: si se desea, `grant insert (user_id, name, color)` en una etapa posterior y aplicar el mismo patrón al definir el de `subscriptions`/`payments` (etapas 5–6).
- [N1][menor, nota] La salida en vivo de los reporters de consola no se limpia (limitación documentada por Develop); el `console.log` del spec forzado apareció en la consola. Ningún test imprime contraseñas; no bloquea.

### Tests añadidos

- `tests/e2e/testing-categories.spec.ts` — nuevo `describe` «Testing etapa 4 (iter. 2): ciclo de Tab en los diálogos»: recorrido completo con Tab y Mayús+Tab en alta (modo personalizado, con campo hexadecimal) y edición; mismo conjunto de elementos en orden inverso, un solo radio tabulable, «Cerrar» incluido, foco siempre dentro; Escape cierra y devuelve el foco al disparador. Los 3 tests de la iteración 1 no se modificaron.
- Temporales (creados, ejecutados y borrados): `tests/e2e/zz-tmp-h2-forced.spec.ts` (fallo forzado H2) y `tests/e2e/zz-tmp-flaky.spec.ts` (`failOnFlakyTests`).

### Archivos modificados por Testing

- `tests/e2e/testing-categories.spec.ts` (test añadido)
- `docs/test-reports/etapa-04-categories-iter-2.md` (este informe)
