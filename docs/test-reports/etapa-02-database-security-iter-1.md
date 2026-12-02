## Informe Testing
Veredicto: PASS
Tarea: 2.1 — Base de datos y seguridad (Etapa 2)
Iteración: 1
Rama revisada: feature/02-database-security
Commit base (HEAD): f88f238 — Estado del árbol: cambios sin commit (entrega de Develop: migración, seed, config.jsonc, pgTAP, tipos, clientes Supabase, guardia, tests de integración y unitarios, CI, docs; más 1 archivo de test y este informe de Testing)

### Comprobaciones ejecutadas (salida real)
| Comando | Resultado | Detalle |
|---|---|---|
| `git branch --show-current` | OK | `feature/02-database-security` |
| `git log --oneline develop..HEAD` | OK | vacío (todo sin commit sobre `develop` = f88f238) |
| `git log --oneline develop..main` | OK con observación (H2) | `04cda6f chore: integrar develop en main (etapa 1)`; `git rev-parse main` = 04cda6f01e31… (el esperado en el brief); `git diff develop main` vacío (árbol idéntico): es solo el commit de merge autorizado, anterior a esta tarea |
| `git diff develop...HEAD --stat` / `git diff --stat` | OK | 0 commits en la rama; 18 archivos rastreados modificados/eliminados (+667/−173) y archivos nuevos coherentes con el handoff |
| `git ls-files \| grep -E '(^\|/)\.env'` | OK | solo `.env.example` y `.env.test.example`; `.env.test.local` ignorado (`.gitignore:31`) |
| `npm ci` | OK | 0 vulnerabilidades; `npx supabase --version` = 3.5.0 |
| `npx supabase db reset` | OK | exit 0; aplica `20261201120000_initial_schema.sql` y `seed.sql` desde cero (ejecutado 4 veces) |
| `npx supabase db lint --schema public --fail-on warning` (y sin `--schema`) | OK | "No schema errors found", exit 0 |
| `npm run test:db` | OK | pgTAP: Files=1, Tests=34, Result: PASS (2 ejecuciones) |
| pg_catalog | OK | 3 tablas `relrowsecurity` y `relforcerowsecurity` = t; 12 políticas PERMISSIVE `{authenticated}`, `(select auth.uid())` en using/with check y subconsultas de propiedad cruzada; grants solo `authenticated` (CRUD) y `postgres`; 0 grants a anon/service_role/PUBLIC; 11 índices D10; 26 constraints según D1–D8; 0 funciones SECURITY DEFINER en public; `set_updated_at` con `search_path=""` y ACL solo `postgres` |
| Casos límite D5 (psql, transacción deshecha) | OK | 25/25 casos con el resultado esperado (29/02, anclas 30/31, fin de año, ciclo, next < start, ancla 0) |
| Seed | OK | Ana 4/8/9 y Bruno 4/5/4 (cat/sub/pagos); 4 periodicidades × 3 estados; 2 sin categoría; 3 pagos con importe ≠ precio actual; ambos usuarios inician sesión vía GoTrue (`/auth/v1/token`) con `subscriptionhub-demo` |
| Ataques PostgREST directos (fetch, JWT de Bruno, anon con clave publicable) | OK | 48/48 comprobaciones; select/insert/update/delete, upsert merge/ignore, cambio de user_id/category_id/subscription_id, embebidos, `or`, JWT falsificado (401), anon 401/42501 en todo, `rpc/set_updated_at` 404; estado de Ana idéntico antes/después. (2 falsos positivos iniciales de mi script por columnas inexistentes en el cuerpo, PGRST204; repetidos con cuerpo válido → 401/42501) |
| `npm run db:types` + comparación | OK | regenerado idéntico byte a byte al archivo actual |
| `npm run lint` | OK | exit 0 (también tras añadir el test de Testing) |
| `npm run format:check` | OK | "All matched files use Prettier code style!" |
| `npm run typecheck` | OK | exit 0 |
| `npm run test` | OK | 7 archivos, 74 tests aprobados, 0 fallidos |
| `npm run test:coverage` | OK | exit 0 (0/0: aún no existe `src/lib/domain/`) |
| `npm run test:integration` (suite de Develop) ×2 sin reset | OK | 4 archivos, 110 aprobados / 0 fallidos en ambas ejecuciones; public vuelve a 8/13/13 |
| `npm run test:integration` (con el test de Testing) ×2 tras reset, la 2.ª sin reset | OK | 5 archivos, 133 aprobados / 0 fallidos en ambas: categories 19, payments 8, rls-security 37, subscriptions 46, testing-adversarial 23 |
| Mutación (políticas `using (true)` y check D5 eliminado) | OK | el test de Testing detecta 9 fallos; restaurado con `db reset` |
| `npm run test:e2e` | OK | 2 aprobados, 0 fallidos |
| `npm run build` | OK | exit 0 |
| CI: YAML y simulación local | OK (ejecución remota pendiente) | `js-yaml` parsea; 3 jobs sin `if`/`needs`, 0 referencias a `secrets.`; nombres de `-x` válidos según `supabase start --help`; `status -o env` contiene `API_URL` y `PUBLISHABLE_KEY`; paso «Generar .env.test.local» simulado: 5 valores enmascarados, archivo temporal borrado, resultado idéntico al `.env.test.local` local. actionlint no disponible. La ejecución en GitHub queda pendiente (push no autorizado) |
| Búsqueda de secretos | OK | ninguna de las 5 claves locales (`ANON_KEY`, `PUBLISHABLE_KEY`, `SECRET_KEY`, `SERVICE_ROLE_KEY`, `JWT_SECRET`) aparece en archivos rastreados o no ignorados; sin JWT, `sb_secret_`, ni cadenas de conexión en el diff |
| Guardia contra producción (`.env.test.local` alternativos, original restaurado con hash idéntico) | OK | abortan con `UnsafeTestEnvironmentError`: remoto sin `SUPABASE_TEST_PROJECT_REF`; remoto = producción declarada (aunque también esté en TEST_PROJECT_REF); remoto no listado; sufijo engañoso `.supabase.co.evil.com`; `SUPABASE_ENV=production`; remoto http; `test:e2e` con remoto no identificado |

### Criterios de aceptación
- [x] Supabase CLI devDependency (3.5.0 exacta); `supabase/` versionable sin secretos (`.branches`/`.temp` ignorados); el stack local está arrancado y responde — evidencia: package.json, `docker ps` (7 contenedores), `db reset` OK.
- [x] 3 tablas con columnas, tipos, PK/FK, CHECK, NOT NULL, UNIQUE e índices D1–D10; snake_case; DATE para facturación y TIMESTAMPTZ para auditoría — evidencia: consultas a `information_schema.columns`, `pg_constraint`, `pg_index`.
- [x] `npx supabase db reset` desde cero + seed sin errores — 4 ejecuciones, exit 0.
- [x] RLS + FORCE en las 3 tablas, políticas por operación, anon sin privilegios, sin service_role — pg_catalog, pgTAP y ataques REST.
- [x] Tipos generados, versionados, idénticos al regenerar; clientes server/client tipados con `Database`; typecheck OK.
- [x] Seed reproducible con los datos pedidos (D13) — recuentos y login real.
- [x] `npm run test:integration` real contra el Supabase local, pasa y es reproducible (4 ejecuciones, 2 sin reset), cubre todos los requisitos del usuario (ver mapeo abajo).
- [x] Producción protegida frente a pruebas accidentales — 7 escenarios rechazados.
- [x] CI con integración obligatoria no omitible; quality intacto; e2e sin secretos; YAML válido; sin claves en logs (validado localmente; ejecución remota pendiente de push autorizado).
- [x] Sin regresiones respecto a la etapa 1 — lint, format, typecheck, 74 unitarios, E2E y build en verde.
- [x] Documentación coherente (ARCHITECTURE §3, §7, §8, §9 con D1–D15; TESTING_GUIDELINES; ROADMAP; README; plantillas `.env`) — revisada contra la migración y el comportamiento observado.

Cobertura de los requisitos de pruebas del usuario (archivo de la suite):
- Integridad: categoría válida, duplicado mismo usuario (mayúsculas), mismo nombre otro usuario, colores inválidos (categories); suscripción válida, importes 0/negativos, estados/periodicidades inválidos, relación inexistente (subscriptions, payments); categoría ajena (rls-security); borrar categoría usada (categories); pago válido, duplicado, importe histórico (payments, subscriptions); borrado de suscripciones (subscriptions + pgTAP); updated_at (categories, subscriptions).
- Seguridad: registros propios, consultar/modificar/eliminar ajenos, crear con user_id ajeno, transferir propiedad, asociar categorías ajenas, pagos de suscripciones ajenas, anon (rls-security; ampliado con upsert/embebidos/`or` en testing-adversarial). Relectura del estado tras cada operación; clientes reales con clave publicable; sin mocks.
- Entorno: guardia + identificación explícita (`assertAllowedSupabaseTestTarget`), reproducibilidad (emails únicos, 4 ejecuciones verdes), limpieza de datos de `public` (ver H1 para `auth.users`).

### Hallazgos
- [H1][menor] tests/integration/helpers/supabase.ts:62 (`createTestUser`) — cada ejecución de `test:integration` deja sus usuarios en `auth.users` (6 con la suite de Develop, 8 con la ampliada). Sus datos de `public` sí se limpian (verificado: vuelven a 8/13/13).
  Reproducción: `npx supabase db reset`; `npm run test:integration` dos veces; `select count(*) from auth.users` → 2 → 8 → 14.
  Esperado: "limpieza de los datos generados" / Obtenido: limpieza completa de categorías, suscripciones y pagos; cuentas de prueba (email `@example.test`, contraseña aleatoria, sin datos) acumuladas hasta el siguiente `db reset`.
  Valoración de severidad (pregunta del Orchestrator): menor. No afecta a resultados ni a reproducibilidad (emails únicos, 4 ejecuciones verdes), solo ocurre en el Supabase local (en CI es efímero) y borrar una cuenta exige privilegios que el proyecto prohíbe en los tests (service_role) o una función SECURITY DEFINER (prohibida por D9). Sin embargo, no está documentado: TESTING_GUIDELINES §3 dice "limpieza de los datos creados con los propios clientes" sin mencionar las cuentas.
  Sugerencia: documentar la limitación en TESTING_GUIDELINES §1.1/§3 y README (las cuentas de prueba se eliminan con `npx supabase db reset`), o bien añadir un `globalTeardown` en `vitest.integration.config.mts` que, solo si la guardia identifica destino local, borre por `psql`/conexión `postgres` local los usuarios `%@example.test` distintos de los dos del seed (mismo criterio que pgTAP: privilegios de `postgres` solo en local y nunca para aserciones).
- [H2][menor] docs/TESTING_GUIDELINES.md §2.1 (fila «Sin cambios en `main`») — tras la integración autorizada `develop → main` con `--no-ff` (04cda6f), `git log develop..main` ya no puede salir vacío (siempre mostrará ese commit de merge), aunque `git diff develop main` es vacío y `main` no ha cambiado durante la tarea.
  Esperado: verificación aplicable / Obtenido: regla literal incumplible tras cualquier merge a `main`.
  Sugerencia (Orchestrator, documento de coordinación): verificar `git rev-parse main` contra el valor esperado del brief y `git diff develop main` vacío, o integrar `main` en `develop` tras cada merge a `main`.
- [H3][menor] CLAUDE.md (sección Comandos) — modificado por Develop; según la tabla de agentes es documentación del Orchestrator. El cambio es correcto (añade `test:db`, `db:types`, `supabase start`, `db reset`). El Orchestrator debe confirmar que lo autorizó.
- Observación (no hallazgo): un `INSERT` con un `id` ajeno conocido devuelve `23505` (PK duplicada), lo que revelaría la existencia de ese UUID; no es explotable en la práctica (UUID v4 no adivinables) y no expone datos.

### Tests añadidos
- tests/integration/testing-adversarial.test.ts (23 tests): upsert (merge con y sin user_id ajeno, ignoreDuplicates) sobre categoría, suscripción y pago de otro usuario → 42501 o sin efecto, estado releído; select embebido categorías→suscripciones→pagos y filtro `or` solo devuelven filas propias; 8 casos límite D5 aceptados (29/02 anual a 28/02 y 29/02, ancla 30 en feb bisiesto y marzo, ancla 31 semestral a 30/06, fin de año mensual/trimestral/anual) y 8 rechazados (29/02→28/02/2028, 29/02→01/03, ancla 31→28/02/2028, ancla 30→31/03, trimestral 31/12→28/02, anual 31/12→31/01, next < start, ancla 0). Verificado que fallan con políticas debilitadas y sin la check de día/ancla.

### Archivos modificados por Testing
- tests/integration/testing-adversarial.test.ts (nuevo)
- docs/test-reports/etapa-02-database-security-iter-1.md (nuevo)

Estado final del entorno: Supabase local arrancado y reseteado (`db reset` exit 0; auth.users 2, 8/13/13), `.env.test.local` original restaurado, sin `.env.local`, sin servidores de Next.
