## Informe Testing

Veredicto: PASS
Tarea: fix/demo-production-status — reflejar en la documentación la configuración del modo demo en el Supabase de producción (pasos 1 a 3 de DEPLOYMENT §15)
Iteración: 1
Rama revisada: fix/demo-production-status
Commit base (HEAD): ce90339 (= `develop`) — Estado del árbol: cambios sin commit en `README.md`, `docs/ARCHITECTURAL_DECISIONS.md`, `docs/DEPLOYMENT.md` y `docs/SECURITY_REVIEW.md` (Develop), más el párrafo de Testing en `docs/SECURITY_REVIEW.md` y este informe

### Comprobaciones ejecutadas (salida real)

| Comando | Resultado | Detalle |
|---|---|---|
| `git branch --show-current` | OK | `fix/demo-production-status` |
| `git status` / `git diff --stat` | OK | 4 archivos de Develop (20 inserciones, 9 borrados), todos Markdown |
| `git log develop..HEAD` / `git diff develop...HEAD --stat` | OK | Vacíos: HEAD = `develop` = `ce90339` |
| `git rev-parse main` / `git diff develop main --stat` | OK | `main` = `origin/main` = `47078d0`. La diferencia es la etapa 12 y el cambio de propietario, pendientes del PR #49 (`develop` → `main`, `OPEN`): esperado |
| `git ls-files \| grep .env` | OK | Solo `.env.example` y `.env.test.example` |
| Ref real del proyecto en el diff y en los archivos versionados (`git diff \| grep -c <ref>`, `git grep -c <ref>`) | OK | 0 y 0: los documentos usan `<ref>` |
| `supabase db query --remote --read-only` (5 consultas `select`) | OK | Migración `20261210120000_demo_mode` en `supabase_migrations.schema_migrations`. `cron.job`: `purge-expired-demo-users`, `17 * * * *`, `select private.purge_expired_demo_users()`, `postgres`, `active: true`. `cron.job_run_details`: 1 ejecución, `succeeded`, 11/12/2026 08:17 UTC. `create_demo_data()`: `prosecdef: true`, `search_path=""`, propietario `postgres`, `proacl {postgres=X, authenticated=X}` (sin `anon` ni `service_role`). `private.purge_expired_demo_users()`: `prosecdef: true`, `search_path=""`, `proacl {postgres=X}`. Recuentos: 1 usuario, 0 anónimos, 10 categorías, 9 suscripciones y 33 pagos |
| `supabase config diff` (de solo lectura según su ayuda) con una configuración mínima temporal fuera del repositorio | OK | Con `enable_anonymous_sign_ins = true` y `anonymous_users = 30`: 0 actualizaciones (12 `remote_only` no declarados). Control con `false` y `31`: 2 actualizaciones, remoto `true` y `30`. La carpeta temporal se borró |
| `curl https://subscriptionhub-app.vercel.app/login` | OK | 200; «Probar demo» aparece 0 veces: el código aún no está desplegado, como dice la documentación |
| `npm run format:check` | OK | exit 0, «All matched files use Prettier code style!» |
| `npm run lint` | OK | `eslint .` → exit 0 |
| Comprobador de enlaces de Testing (rutas relativas y anclas al estilo GitHub) sobre los `.md` tocados y este informe | OK | 112 enlaces relativos, 0 rotos (exit 0) |
| typecheck, test, coverage, integration, db, e2e, build | NO APLICA | El diff solo toca Markdown; no hay código, configuración ni migraciones. El brief lo indica |

Nada de lo anterior escribió en producción: solo `select`, `config diff` y peticiones GET. No se creó ningún usuario anónimo.

### Criterios de aceptación

- [x] El diff es exacto: lo que afirman DEPLOYMENT §15, README (26, 27 y 50), SECURITY_REVIEW §12 y ADR-15 coincide con mis consultas de solo lectura (migración, `cron.job`, privilegios, recuentos y configuración de Auth).
- [x] Usa `<ref>` y no la ref real (0 coincidencias en el diff y en el repositorio).
- [x] No afirma que la demo funcione en producción: todos los textos dicen que el código no está desplegado y que el flujo no se ha verificado; producción no muestra el botón (comprobado).
- [x] Los enlaces a la nueva ancla `#15-modo-demo-etapa-12-configuración-en-producción` resuelven; no quedan enlaces a la antigua (`git grep` → 0 fuera de los informes y el log).
- [x] El párrafo de Testing en SECURITY_REVIEW §12 está actualizado: retira «no se ha ejecutado nada contra producción» y «la decisión corresponde al Orchestrator y al usuario», registra la decisión aceptada y añade la verificación de solo lectura y lo que queda sin verificar.

### Hallazgos

- [H1][menor] `docs/DEPLOYMENT.md` §15, bloque «Pendiente» — pide comprobar «la primera ejecución de la tarea en `cron.job_run_details`» después del despliegue, pero la tarea ya se ejecutó una vez con `succeeded` (11/12/2026 08:17 UTC, sin usuarios que borrar). No es incorrecto (nadie la había comprobado), pero se puede actualizar: lo pendiente es ver un borrado real de un usuario demo caducado tras el despliegue.
- [H2][menor] Configuración local, no versionada — `git remote -v` sigue apuntando al propietario antiguo (hallazgo H1 de `fix-github-repo-owner-iter-1.md`, aún abierto).

`docs/REQUIREMENTS_TRACEABILITY.md` y `docs/QA_REPORT.md` no tratan la etapa 12 (sus filas sobre la «demo» se refieren a la cuenta demo registrada de la etapa 10): no requieren cambios.

### Tests añadidos

- Ninguno: el cambio no afecta al código.

### Archivos modificados por Testing

- `docs/SECURITY_REVIEW.md` (solo el párrafo «Valoración de Testing» de §12 y un subpunto nuevo con la verificación en producción)
- `docs/test-reports/fix-demo-production-status-iter-1.md` (este informe)
