## Informe Testing
Veredicto: PASS
Tarea: 2.2 — Corrección de hallazgos menores de la revisión de la tarea 2.1 (H1 limpieza de cuentas de prueba, H2 regla «main sin cambios»)
Iteración: 1
Rama revisada: feature/02-database-security
Commit base (HEAD): f726c9a — Estado del árbol: cambios sin commit: M `.claude/agents/testing.md`, `README.md`, `docs/TESTING_GUIDELINES.md`, `tests/integration/helpers/supabase.ts`, `vitest.integration.config.mts`; nuevos `tests/integration/global-setup.ts`, `tests/integration/helpers/test-users-cleanup.ts`, `tests/unit/test-users-cleanup.test.ts` y (de Testing) `tests/unit/integration-global-setup.test.ts`

### Comprobaciones ejecutadas (salida real)
| Comando | Resultado | Detalle |
|---|---|---|
| `git branch --show-current` | OK | `feature/02-database-security` |
| `git status` | OK | Solo los archivos listados arriba |
| `git log --oneline develop..HEAD` | OK | `f726c9a` (tarea 2.1) |
| `git rev-parse main` / `git diff develop main --stat` | OK | `04cda6f01e31…` = valor del brief; diff vacío (nueva regla aplicada) |
| `git diff develop...HEAD --stat` / `git diff --stat` | OK | 37 archivos de la 2.1; árbol: 5 modificados (+15/−6) + 3 nuevos, todo en el alcance del brief |
| `git ls-files \| grep -E '(^\|/)\.env'` | OK | Solo `.env.example`, `.env.test.example` |
| `npm ci` | OK | 0 vulnerabilidades |
| `npm run lint` | OK | exit 0 |
| `npm run format:check` | OK | «All matched files use Prettier code style!» |
| `npm run typecheck` | OK | exit 0 |
| `npm run test` | OK | Antes de añadir tests: 8 archivos, 95 passed / 0 failed. Final: 9 archivos, 99 passed / 0 failed |
| `npm run test:coverage` | OK | exit 0 (0/0 en `src/lib/domain/`, aún sin código de dominio) |
| `npx supabase db reset` | OK | Inicial y final; conteos finales 2 / 8 / 13 / 13 |
| `npm run test:db` | OK | pgTAP 34/34, `Result: PASS` |
| `npm run test:integration` (1.ª) | OK | 5 archivos, 133 passed / 0 failed; `[limpieza inicio] 0`, `[limpieza fin] 8` |
| `npm run test:integration` (2.ª, sin reset) | OK | 5 archivos, 133 passed / 0 failed; inicio 0, fin 8 |
| Conteos SQL antes / tras 1.ª / tras 2.ª | OK | auth.users 2/2/2 (solo ana@, bruno@); categories/subscriptions/payments 8/13/13 en los tres momentos |
| Prueba adversaria de la limpieza | OK | Ver criterio H1 |
| Destino no local (real y simulado) | OK | Ver criterio H1 |
| La CLI no puede redirigirse a un remoto por variables | OK | `db query` con `SUPABASE_REMOTE`, `SUPABASE_DB_URL`, `DATABASE_URL`, `SUPABASE_PROJECT_REF`, `SUPABASE_LINKED`, `SUPABASE_STACK`, `SUPABASE_WORKDIR` (valores ficticios / IP TEST-NET 192.0.2.1): siempre «Target: local stack (127.0.0.1:54322)» |
| `npm run test:e2e` | OK | 2 passed |
| `npm run build` | OK | exit 0 |
| Búsqueda de secretos (diff de árbol, `develop...HEAD`, archivos nuevos) | OK | Sin `sb_secret_`, JWT, `postgres://user:pass@`, tokens; solo menciones documentales de `service_role` |

### Criterios de aceptación
- [x] H1 — limpieza solo con destino Supabase LOCAL — `purgeSuiteTestUsers` devuelve `purged:false` si `target !== "local"`; probado (a) con el `setup`/`teardown` reales y un `.env.test.local` remoto ficticio (`zzzz….supabase.co` declarado en `SUPABASE_TEST_PROJECT_REF`): conteo `shub-it-%` 6 → 6, y (b) en el nuevo test unitario con `child_process` simulado: no se invoca ningún proceso; con destino no permitido la guardia aborta antes de ejecutar nada.
- [x] H1 — solo cuentas de la suite — tras insertar como `postgres` 15 cuentas + 1 de solo teléfono, la limpieza de inicio borró 4 (`SHUB-IT-UPPER+1@EXAMPLE.TEST`, `shub-it-orphan+1@`, `shub-it-inj'; delete from auth.users; --+1@`, `shub-it-cascade+1@`) y conservó `ana@`, `bruno@`, `otro@example.test`, `shub-it-x@example.com`, `xshub-it-x@example.test`, `shub-itx+1@`, `shub_it-x@`, `shubXit-x@`, `shub-it-x@example.test.evil.com`, `shub-it-x@sub.example.test`, `shub-it-x@example.testx`, `shub-it-x@example_test`, `" shub-it-lead@example.test"` (espacio inicial) y la cuenta sin email. Comparación literal `left/right` sin LIKE (`_` no actúa de comodín); SQL constante (los emails nunca entran en el SQL); etiquetas con `'`, `%`, `_`, mayúsculas rechazadas por `buildTestUserEmail` (tests unitarios).
- [x] H1 — cascada sin fallar — `shub-it-cascade+1@` con categoría, suscripción y pago: tras la ejecución, `public` 8/13/13 y suite verde.
- [x] H1 — sin service_role, no usada en aserciones — solo `supabase db query` (rol `postgres` del stack local) en `globalSetup`; ningún test la usa.
- [x] H1 — ejecución de procesos segura — `execFileSync(process.execPath, [cli, "db", "query", "--agent", "no", "--output-format", "json", sql])` sin `shell`; nunca `--remote`/`--linked`/`--db-url` (verificado en el test unitario); la CLI 3.5.0 documenta «Local by default» y además exige `--yes` para cambios en hosted. Respuesta inesperada → error claro.
- [x] H1 — documentada — TESTING_GUIDELINES §1.1 (viñeta «Limpieza de las cuentas de prueba») y §3 (regla de `createTestUser`), README «Pruebas y entornos».
- [x] H1 — dos ejecuciones seguidas sin reset → auth.users 2 y public 8/13/13 — evidencia en la tabla.
- [x] H2 — regla «main sin cambios» con `git rev-parse main` + `git diff develop main` en TESTING_GUIDELINES §2.1 y `.claude/agents/testing.md`; aplicada en esta revisión.
- [x] Siguen pasando npm ci, lint, format:check, typecheck, test, test:coverage, test:db, test:integration, test:e2e, build — tabla.
- [x] Sin secretos ni cadenas de conexión versionadas — tabla.

### Hallazgos
- [M1][menor] `tests/integration/helpers/test-users-cleanup.ts` (`buildPurgeTestUsersSql`) — el SQL borra cualquier email con prefijo `shub-it-` y dominio `@example.test` (sin distinguir mayúsculas), más amplio que el patrón documentado `shub-it-<etiqueta>+<marca>@example.test`: p. ej. `shub-it-x@example.test` (sin `+`) o `SHUB-IT-UPPER+1@EXAMPLE.TEST` también se borran.
  Reproducción: insertar esas cuentas como `postgres` y ejecutar `npm run test:integration`.
  Esperado: coherencia entre la documentación y el criterio / Obtenido: el criterio es el prefijo y el dominio. Es coherente con `isSuiteTestUserEmail` y el prefijo es exclusivo de la suite, así que no hay riesgo práctico.
  Sugerencia: documentar que el criterio es el prefijo + dominio (sin distinguir mayúsculas), o exigir también `+` en el SQL.
- [M2][menor] `tests/integration/helpers/test-users-cleanup.ts` (`runLocalSupabaseQuery`) — la limpieza actúa sobre el stack local del proyecto (el que encuentra la CLI) sin comprobar que coincide con `NEXT_PUBLIC_SUPABASE_URL` (puerto). Si `.env.test.local` apunta a otro stack local, las cuentas de ese stack no se limpian (solo se tocan cuentas de la suite en este stack, sin riesgo para datos ajenos). Develop ya lo indicó en el handoff.
  Sugerencia: documentarlo o comparar el puerto de la API con `npx supabase status`.

### Tests añadidos
- `tests/unit/integration-global-setup.test.ts` (4 tests, sin red): `setup`/`teardown` reales con `.env.test.local` temporal y `node:child_process` simulado. Destino remoto de pruebas: ningún proceso y aviso «omitida: destino no local» al inicio y al final. Destino no permitido: la guardia aborta antes de ejecutar nada. Destino local: la CLI se invoca con `process.execPath`, sin `shell`, con `db query` y sin `--remote|--linked|--db-url|--stack|--workdir`. Respuesta inesperada: error claro.

### Archivos modificados por Testing
- `tests/unit/integration-global-setup.test.ts` (nuevo)
- `docs/test-reports/etapa-02-database-security-iter-2.md` (este informe)
- Temporal creado y borrado en la misma orden: `tests/unit/zz-tmp-remote.test.ts` (prueba real con destino remoto ficticio).

Estado final del entorno: Supabase local arrancado y reseteado (2 / 8 / 13 / 13). Sin servidores de Next en marcha. Sin `.env.local`. `.env.test.local` no se modificó.
