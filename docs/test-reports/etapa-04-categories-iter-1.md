## Informe Testing

Veredicto: FAIL
Tarea: 4.1 — Gestión de categorías (Etapa 4), issue GitHub #11
Iteración: 1
Rama revisada: feature/04-categories
Commit base (HEAD): 680c41e (= develop) — Estado del árbol: cambios sin commit (entrega de Develop de la etapa 4; único cambio en el índice: `git mv` de `form-alert.tsx`) + 2 archivos de test de Testing + este informe.

Fecha: 2026-12-02. Entorno: Windows 11, Node 24, Docker, 8 CPU; Supabase local (API 127.0.0.1:54321, Mailpit). `npm run dev` del usuario en el puerto 3000 sin tocar; E2E en 3201, test:dev en 3100.

### Comprobaciones ejecutadas (salida real)

| Comando | Resultado | Detalle |
|---|---|---|
| `git branch --show-current` | OK | `feature/04-categories` |
| `git status` | OK | Cambios sin commit coherentes con el handoff (módulo de categorías, UI compartida, migración, seed, pgTAP, tests, docs) |
| `git log --oneline develop..HEAD` | OK | Vacío |
| `git rev-parse main` / `develop` / `HEAD` | OK | main = 04cda6f (coincide con el brief); develop = HEAD = 680c41e |
| `git diff develop main --stat` | OK | 133 archivos: etapas 1–3 integradas en develop y aún no en main (esperado; main sin cambios) |
| `git diff develop...HEAD --stat` / `git diff --stat` | OK | Vacío / 18 archivos rastreados (+390 −95) + nuevos sin rastrear, todos en alcance |
| `git ls-files \| grep -E '(^\|/)\.env'` | OK | Solo `.env.example` y `.env.test.example` |
| `npm ci --dry-run` (exclusión explícita de `npm ci`) | OK | exit 0, «up to date»; `package-lock.json` y `package.json` sin diff (sha256 face9b7d… antes y después) |
| `npx supabase db reset` | OK | Aplica `20261201120000_initial_schema.sql` y `20261202120000_default_categories.sql` + seed; conteos 2 cuentas / 20 categorías / 13 suscripciones / 13 pagos |
| `npx supabase db lint --fail-on warning` | OK | exit 0, «No schema errors found» (extensions, private, public) |
| `npm run db:types` + `git diff --exit-code src/types/database.ts` | OK | exit 0, sin diff |
| `npm run lint` | OK | exit 0 |
| `npm run format:check` | OK | «All matched files use Prettier code style!» |
| `npm run typecheck` | OK | exit 0 |
| `npm run test` | OK | 25 archivos, 542 aprobados / 0 fallidos |
| `npm run test:coverage` | OK | 100 % statements (235/235), branches (179/179), functions (50/50), lines (196/196); 11 archivos medidos |
| `npm run test:db` | OK | 53 tests, PASS |
| Catálogo D16 (consultas en `pg_catalog`) | OK | ver «Seguridad SECURITY DEFINER» |
| `npm run test:integration` ×2 sin reset | OK | 8 archivos, 195 / 0 en ambas (186 de Develop + 9 de Testing); limpieza inicio 0 / fin 31; conteos 2/20/13/13 antes, entre y después |
| `npm run test:e2e` (E2E_BASE_URL=http://localhost:3201) ×5 | **ERROR** | Ejec. 1: 60/0 (1,7 min); 2: 60/0 (1,7 min); **3: 58/2 (1,9 min)**; 4: 60/0 (1,8 min); 5: 60/0 (2,0 min). 4 workers, 0 flaky (sin reintentos en local). Log del servidor: 0 errores en las 5 (avisos esperados 15/27/18/12/12). Ver H1 |
| `npm run test:dev` | OK | 3 aprobados (incluido el recorrido de categorías); log de `next dev`: 0 errores ni insights |
| `npm run build` | OK | exit 0; `/categories` dinámica (ƒ) |
| Sin N+1 (log de Kong) | OK | 283 × `GET /rest/v1/categories?select=id,name,color,subscriptions(count)&user_id=eq.<uuid>&order=name.asc`; las únicas `GET /rest/v1/subscriptions?select=category_id` (7) son de los tests de integración (user-agent node), ninguna de la app |
| Búsqueda de secretos | OK | Sin claves, JWT, `sb_secret`, `service_role` usado ni URLs privadas en el diff ni en archivos nuevos; `test-logs/` sin tokens ni contraseñas; `test-logs/`, `test-results/`, `playwright-report*/` ignorados. Ver H2 (contraseña de cuentas efímeras en `error-context.md`) |
| Hashes `.env.local` / `.env.test.local` | OK | a8f96614… y 4a342605… al inicio y al final |
| Estado final | OK | Supabase reseteado (2/20/13/13); solo el puerto 3000 del usuario escuchando; ningún servidor de Testing activo |

### Seguridad SECURITY DEFINER (D16), verificada en `pg_catalog`

- `private.handle_new_user_default_categories()`: `prosecdef = true`, propietario `postgres`, `proconfig = {search_path=""}`, ACL `{postgres=X/postgres}`; `has_function_privilege(..., 'EXECUTE') = false` para anon, authenticated, service_role, authenticator y supabase_auth_admin.
- `private.create_default_categories(uuid)`: `prosecdef = false`, mismo propietario, `search_path` y ACL; sin EXECUTE para los mismos roles.
- Esquema `private`: ACL `{postgres=UC/postgres}`, sin USAGE para anon, authenticated, service_role ni supabase_auth_admin; sin privilegios por defecto; 2 funciones y 0 relaciones.
- Trigger `on_auth_user_created_default_categories` en `auth.users`: habilitado, `tgtype = 5` (ROW + INSERT, AFTER). `postgres` tiene `BYPASSRLS` (sin superusuario).
- Por la API (test añadido): `/rest/v1/rpc/<función>` con y sin JWT y con `Content-Profile: private` → ≥ 400, sin filas creadas; `Accept-Profile: private` → ≥ 400; `POST /rest/v1/users` con `Content-Profile: auth` (anónimo y autenticado) → ≥ 400. Registrar otra cuenta no cambia las categorías de las demás; `auth.updateUser` no recrea una predeterminada borrada. El índice único lo respeta el `on conflict (user_id, lower(name)) do nothing` (pgTAP de Develop, reejecución con mayúsculas). La colación de la BD (`en_US.UTF-8`) hace que `lower('MÚSICA') = lower('Música')`.

### Criterios de aceptación

- [x] Listado `/categories` solo con las propias, nombre, color, nº de suscripciones en una sola consulta, acciones, título, descripción, buscador, orden, contador, carga, vacío, error y sin resultados: E2E «listado y búsqueda» (5) en verde; Kong: una petición por render.
- [x] Crear en diálogo con validación cliente/servidor, trim, 1–50, duplicados sin distinguir mayúsculas rechazados también en BD, hex válido, identidad desde la sesión, listado actualizado, cierre tras éxito, datos conservados ante error, sin envíos duplicados, concurrencia: unit (schemas), integración (inserciones simultáneas: una sola), E2E «creación» (4).
- [x] Selector de color (9 colores con nombre, personalizado, vista previa, sin APIs externas): unit `category-colors`; E2E de Testing (nombres accesibles de los 10 radios, flechas del teclado, vista previa).
- [x] Editar (valores actuales, validaciones, nombre propio, nombre de otra rechazado, relaciones, id/user_id/created_at intactos, updated_at por trigger): integración y E2E «edición»; E2E de Testing con `user_id`, `created_at` y `updated_at` inyectados en el cuerpo de la Server Action → ignorados.
- [x] Eliminar (confirmación con nombre, en uso impedido con mensaje de reasignar, 23503 gestionado si la asociación aparece después): E2E «eliminación» (3); integración de Testing con borrado y alta de suscripción simultáneos en 6 rondas: nunca se aplican ambas.
- [x] Predeterminadas (10, por usuario, sin duplicados ni ante concurrencia, editables/eliminables, nunca recreadas, sin claves administrativas, documentado): pgTAP, integración, catálogo y ARCHITECTURE §9.6/§10.5.
- [x] Seguridad (identidad, solo propias, sin transferencia, ids manipulados, user_id no modificable, nada sin sesión, RLS intacta): integración de Develop + REST directa de Testing con el JWT de B (GET/PATCH/DELETE/POST con `user_id` de A) y anónimo; E2E de id ajeno y de `user_id`/`id` inyectados en `createCategory`.
- [x] UX/accesibilidad (foco en diálogos, teclado, etiquetas, 375 px, español): E2E de foco/Escape, 375 px sin desbordamiento y E2E de Testing (foco atrapado en el diálogo con Tab).
- [ ] Quality Gates: **`test:e2e` no está en verde de forma estable** (ejecución 3 de 5 en rojo, H1). El resto en verde.

### Hallazgos

- [H1][bloqueante] `tests/e2e/helpers/auth.ts:77` (`loginAs`) / `playwright.config.ts` — La suite E2E falla de forma intermitente.
  Reproducción: `E2E_BASE_URL=http://localhost:3201 npx playwright test` cinco veces seguidas (4 workers). En la ejecución 3 fallaron `auth-session.spec.ts:30` («cerrar sesión lleva a /login…») y `auth-session.spec.ts:52` («el menú de usuario…») en `loginAs`: `expect(page).toHaveURL(/\/dashboard$/)` superó 10 s con la URL en `/login`; el `error-context.md` muestra el botón «Iniciando sesión…» deshabilitado (la Server Action de login + navegación seguía pendiente). Develop observó lo mismo en 1 de 5 ejecuciones (3 tests): 2 de 10 ejecuciones completas en rojo.
  Esperado: suite en verde en todas las ejecuciones / Obtenido: 58/2 en 1 de 5.
  Diagnóstico: no es Supabase Auth: en los logs de GoTrue de las ejecuciones, 904 peticiones `/token` con p50 92 ms, p99 169 ms y máximo 236 ms. El retraso está en el servidor `next start` / navegación a `/dashboard` con 4 workers en paralelo (la etapa 4 sube la suite de ~37 a 57–60 tests, casi todos con registro + confirmación + login). La CI (1 worker, 2 reintentos) lo ocultaría.
  Sugerencia (Develop): averiguar qué parte supera los 10 s (tiempos de la Server Action de login y del render de `/dashboard` en `e2e-server.log`); si es solo carga, dar a `loginAs` un tiempo de espera explícito acorde a la navegación tras la Server Action (p. ej. 30 s, como `playwright.dev.config.ts`) y/o limitar los workers locales en `playwright.config.ts`; demostrar después al menos 5 ejecuciones completas seguidas en verde.

- [H2][menor, preexistente desde la etapa 3] `playwright.config.ts` / `.github/workflows/ci.yml:161-167` — Cuando un test falla, Playwright 1.65.1 escribe `error-context.md` con la instantánea ARIA de la página y lo **adjunta al resultado** (`_attach({ name: "error-context" })`, `node_modules/playwright/lib/index.js:714-720`), así que se copia al informe HTML `playwright-report/`, que la CI publica como artefacto (7 días). Comprobado en los dos `error-context.md` de la ejecución 3: incluyen `textbox "Contraseña": <valor>` (contraseña de la cuenta de prueba, además del email). `test-results/` no se publica; `playwright-report-dev` puede contener lo mismo. Además, con `trace: "on-first-retry"` las trazas de CI pueden incluir el valor del campo en sus instantáneas del DOM.
  Impacto: contraseñas aleatorias de cuentas efímeras de un Supabase local que se destruye al acabar el job; no es una fuga de datos reales, pero contradice la intención de §3 de TESTING_GUIDELINES (que no aparezcan en el informe HTML).
  Sugerencia: vaciar los campos de contraseña en un `afterEach` cuando el test ha fallado (se ejecuta antes de la instantánea final), o no adjuntar ese contexto; abrir una issue aparte si no se aborda en esta etapa.

- [H3][menor, informativo] `supabase/migrations/20261201120000_initial_schema.sql:181` — `authenticated` tiene UPDATE sobre todas las columnas de `categories`: con la API REST directa un usuario puede cambiar `id` o `created_at` de **sus propias** categorías (`user_id` lo impide RLS). La aplicación nunca los envía (Server Actions con lista blanca de campos, verificado con E2E) y no hay impacto entre usuarios; está documentado como garantía de la aplicación (ARCHITECTURE §10). Opcional: privilegios de columna o trigger si se quiere garantía también en la BD.

### Tests añadidos

- `tests/integration/testing-categories-adversarial.test.ts` (9 tests): RPC de las funciones de `private` no invocables (anónimo y autenticado, perfil `public` y `private`); esquema `private` no accesible; inserción en `auth.users` por REST imposible; registrar otra cuenta no altera las demás; `updateUser` no recrea predeterminadas; borrado de categoría y alta de suscripción simultáneos (6 rondas: nunca ambas; borrado rechazado con 23503, alta rechazada con 42501/23503); acceso cruzado por REST directa con el JWT de B (GET/PATCH/DELETE/POST con `user_id` ajeno) y anónimo, releyendo el estado.
- `tests/e2e/testing-categories.spec.ts` (3 tests): `updateCategory` con `user_id`, `created_at` y `updated_at` inyectados en el cuerpo de la Server Action → solo cambian nombre/updated_at; `createCategory` con `user_id` e `id` inyectados → categoría del usuario de la sesión con id propio; selector de color con nombres accesibles, teclado, vista previa y foco atrapado en el diálogo.

Ninguno reveló un fallo de la aplicación (en una primera versión, el test de concurrencia esperaba 23503 en la suscripción rechazada; la política RLS de `subscriptions` responde 42501, que es correcto y se ajustó el test).

### Archivos modificados por Testing

- `tests/integration/testing-categories-adversarial.test.ts` (nuevo)
- `tests/e2e/testing-categories.spec.ts` (nuevo)
- `docs/test-reports/etapa-04-categories-iter-1.md` (este informe)
