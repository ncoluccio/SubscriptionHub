## Informe Testing
Veredicto: PASS
Tarea: 2.3 — Hallazgos menores M1 y M2 de la limpieza de cuentas de prueba (issue GitHub #3)
Iteración: 1
Rama revisada: fix/test-users-cleanup-pattern
Commit base (HEAD): 7492023 — Estado del árbol: cambios sin commit: README.md, docs/TESTING_GUIDELINES.md, tests/integration/helpers/test-users-cleanup.ts, tests/unit/test-users-cleanup.test.ts (Develop); tests/unit/integration-global-setup.test.ts (Testing)

### Comprobaciones ejecutadas (salida real)
| Comando | Resultado | Detalle |
|---|---|---|
| git branch --show-current | OK | fix/test-users-cleanup-pattern (ni main ni develop) |
| git status / git diff --stat | OK | 4 archivos de Develop (+296/−53) y 1 de Testing; nada más |
| git log --oneline develop..HEAD / git diff develop...HEAD --stat | OK | vacíos: HEAD = develop = origin/develop = 7492023 |
| git rev-parse main | OK | 04cda6f01e31…, igual al del brief |
| git diff develop main --stat / git diff origin/develop main --stat | OK | 43 archivos: solo lo integrado en develop tras la etapa 1 (etapa 2 y docs) |
| git ls-files \| grep -E '(^\|/)\.env' | OK | solo .env.example y .env.test.example |
| sha256sum .env.test.local | OK | 4a342605…c2f593 al inicio, tras cada prueba con el archivo modificado y al final (idéntico) |
| npm ci | OK | 0 vulnerabilidades |
| npm run lint | OK | exit 0 |
| npm run format:check | OK | "All matched files use Prettier code style!" |
| npm run typecheck | OK | exit 0 |
| npm run test | OK | 9 archivos, 141/141 |
| npm run test:coverage | OK | 141/141, exit 0 (umbral de src/lib/domain sin código aún) |
| npx supabase db reset + npm run test:db | OK | pgTAP: 34 tests, Result: PASS |
| npm run test:integration (con 12 sondas M1) | OK | 133/133; inicio 1 borrada, fin 8 |
| npm run test:integration (puerto 55321, M2) | OK (comportamiento esperado) | limpieza inicio/fin "omitida: el stack local de la CLI (http://127.0.0.1:54321) no es el destino de NEXT_PUBLIC_SUPABASE_URL (http://127.0.0.1:55321)…"; 5 archivos fallan (sin API en 55321, esperado); sonda exacta conservada |
| npm run test:integration (localhost:54321, M2) | OK | 133/133; inicio 1 (sonda exacta borrada), fin 8 |
| db reset + 2 ejecuciones seguidas de test:integration | OK | ambas 133/133, inicio 0 y fin 8; conteo final auth.users 2, categories 8, subscriptions 13, payments 13 |
| npm run test:e2e | OK | 2 passed |
| npm run build | OK | exit 0 |
| Búsqueda de secretos | OK | diff sin claves/JWT/URLs de conexión (solo la palabra service_role en la doc); logs de test:integration (5 ejecuciones) sin sb_secret/SECRET_KEY/SERVICE_ROLE/JWT_SECRET/eyJ |
| Estado final | OK | Supabase local arrancado y reseteado (auth.users 2, categories 8); sin servidor en :3000 |

Tests por suite: unitarios 141 aprobados / 0 fallidos (test-users-cleanup 61, integration-global-setup 6, resto 74); integración 133/0 en cada ejecución válida; pgTAP 34/0; E2E 2/0.

### Criterios de aceptación
- [x] M1 resuelto con tests de regresión — `SUITE_EMAIL_PATTERN_SOURCE` = `^shub-it-[a-z0-9-]+\+[a-z0-9-]+@example\.test$`, compartido por JS y SQL (constante, `~`, sin LIKE ni lower()). Prueba adversaria real: se insertaron en auth.users 11 cuentas parecidas (`shub-it-x@`, `shub-it-+1@`, `shub-it-a_b+1@`, `shub-it-a%+1@`, `shub-it-A+1@`, `shub-it-a+1+2@`, `…@sub.example.test`, `…@example.testx`, `…@exampleXtest`, `xshub-it-a+1@`, `…@example.test\n`) y una del patrón exacto: solo se borró la exacta (inicio: 1) y las 11 siguieron presentes tras dos ejecuciones.
- [x] M2 resuelto con tests de regresión — se lee `API_URL` de `supabase status -o json` y se compara (loopback, esquema, puerto). Puerto 55321: no se borró nada y se indicó; `localhost` vs `127.0.0.1` en el mismo puerto: sí limpia.
- [x] Dos ejecuciones seguidas sin reset dejan auth.users en 2 y public en 8/13/13.
- [x] Con destino local de puerto distinto no borra y lo indica (real y unitario, sin llegar a `db query`).
- [x] npm ci, lint, format:check, typecheck, test, test:coverage, test:db, test:integration, test:e2e, build en verde.
- [x] Documentación (TESTING_GUIDELINES §1.1/§3, README) describe el comportamiento exacto implementado.
- [x] Sin secretos: la salida de status se captura (`stdio: ["ignore","pipe","pipe"]`) y los motivos de error son textos fijos; verificado en código, tests unitarios y logs reales.

Revisión de código: `execFileSync(process.execPath, [cli, ...args])` sin `shell`; ningún argumento `--remote/--linked/--db-url/--stack/--workdir`; destino no local se descarta antes de invocar procesos; SQL constante sin interpolar emails (comprobación de que el patrón no lleva comillas); errores de `db query` solo incluyen las filas devueltas.

### Hallazgos
Ninguno.

### Tests añadidos
- tests/unit/integration-global-setup.test.ts (actualizado por decisión del Orchestrator): local → 2 llamadas (`status -o json` y `db query`), todas con `process.execPath`, sin shell, stdio capturado y sin flags remotos; respuesta inesperada de `db query` con stack coincidente → error claro sin claves; puerto distinto → solo `status`, nunca `db query`, aviso en inicio y fin, sin fallar; `status` que falla con claves en su salida → no se invoca `db query`, aviso sin claves, sin fallar. El mock de status incluye claves ficticias y se comprueba que no aparecen en logs ni en errores.

### Archivos modificados por Testing
- tests/unit/integration-global-setup.test.ts
- docs/test-reports/etapa-02-test-users-cleanup-iter-1.md
