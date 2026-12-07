## Informe Testing
Veredicto: FAIL
Tarea: 10.1 «Preparación del despliegue de producción» (fase A), issue #33
Iteración: 1
Rama revisada: feature/10-production-deployment
Commit base (HEAD): 73db38a. Estado del árbol: cambios sin commit de Develop (`.env.example`, `README.md`, `docs/ARCHITECTURE.md`, `docs/DEVELOPMENT_LOG.md`, `docs/ROADMAP.md`, `docs/TESTING_GUIDELINES.md`, `next.config.ts`, `package.json`, `package-lock.json` y `vitest.config.mts` modificados; nuevos: `CHANGELOG.md`, `docs/DEPLOYMENT.md`, `docs/PRODUCTION_CHECKLIST.md`, `playwright.smoke.config.ts`, `src/lib/production-env.ts`, `supabase/demo/`, `tests/smoke/`, `tests/integration/demo-seed.test.ts`, `tests/integration/helpers/demo-seed.ts`, `tests/unit/{demo-seed,production-env,smoke-env}.test.ts` y `vercel.json`) y los 3 archivos de Testing que se listan al final.

Revisión hecha solo en local: Supabase local, E2E en `http://localhost:3201` y smoke en `http://localhost:3202`. No se ha usado ningún servicio remoto, ni el puerto 3000, ni se han leído `.env.local` o `.env.test.local`. Al terminar no queda ningún servidor en marcha y la base de datos local ha vuelto al estado del seed (2 usuarios; 20 categorías, 13 suscripciones y 13 pagos).

### Comprobaciones ejecutadas (salida real)
| Comando | Resultado | Detalle |
|---|---|---|
| `git branch --show-current` | OK | `feature/10-production-deployment` |
| `git status` / `git diff --stat` | OK | Solo los cambios del handoff, más los archivos de Testing |
| `git log --oneline develop..HEAD` | OK | Vacío: HEAD = develop = `73db38a` y todo está sin commit |
| `git rev-parse main` / `git diff develop main --stat` | OK | `main` = `04cda6f`. El diff es el de las etapas 2–9, ya integradas en `develop` y aún no en `main`; no hay cambios en `main` durante la tarea |
| `git diff develop...HEAD --stat` | OK | Vacío (sin commits en la rama) |
| `git ls-files \| grep -E '(^\|/)\.env'` | OK | Solo `.env.example` y `.env.test.example` |
| `npm ci` | OK (0) | 638 paquetes, 0 vulnerabilidades |
| `npm run lint` | OK (0) | Ejecutado dos veces: antes y después de añadir los tests de Testing |
| `npm run typecheck` | OK (0) | Ejecutado dos veces |
| `npm run format:check` | OK (0) | Ejecutado dos veces |
| `npm run test` | OK (0) | 62 archivos, 1666 tests |
| `npm run test:coverage` | OK (0) | Líneas 100 %, sentencias 99,79 %, ramas 97,86 %; `production-env.ts` al 100 %. El umbral de `src/lib/domain/` se cumple |
| `npx supabase db reset` | OK (0) | 7 migraciones y el seed |
| `npm run test:db` | OK (0) | 4 archivos, 133 tests |
| `npm run test:integration` (1.ª, sin los tests de Testing) | OK (0) | 21 archivos, 400 tests |
| `npm run test:integration` (2.ª, con `testing-demo-seed-robustness`) | OK (0) | 22 archivos, 403 tests |
| `E2E_BASE_URL=http://localhost:3201 npx playwright test testing-iter2-edit-and-csp.spec.ts:86 --repeat-each 6` (2 workers) | **ERROR (1)** | 4 fallos y 2 éxitos. Ver H1 |
| `E2E_BASE_URL=http://localhost:3201 npm run test:e2e` (2 workers, por defecto) | **ERROR (1)** | 187 tests: 185 OK y 2 fallos, `testing-iter2-edit-and-csp.spec.ts:86` y la regresión nueva `testing-stage10-stale-edit.spec.ts:72`. Ambos fallan por H1 |
| `E2E_WORKERS=1 … testing-stage10-stale-edit.spec.ts --repeat-each 5` | ERROR (1), esperado | 3 de 5 ejecuciones fallan, con un solo worker. Ver H1 |
| `npm run test:dev` (sin otras suites en paralelo) | OK (0) | 9 tests; 0 errores e insights en el log de `next dev` |
| `npm run build` | OK (0) | Compila y genera 16 páginas |
| `VERCEL_ENV=production npx next build` (con los valores locales `http`) | OK: falla como se espera (1) | `ProductionEnvError` que nombra `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SITE_URL`; en el log no aparece ninguna URL ni clave |
| `npm audit` / `npm audit --omit=dev` | OK (0 / 0) | 0 vulnerabilidades |
| Smoke local sin cuenta demo: `SMOKE_BASE_URL=http://localhost:3202 npm run test:smoke` (build contra el Supabase local) | OK (0) | 5 pasan y 2 se omiten: HTTPS/HSTS y cuenta demo |
| Smoke local con cuenta demo (cuenta local creada por Testing, cargada con `seed-demo.sql`; credenciales solo en variables de la terminal) | OK (0) | 6 pasan y 1 se omite (HTTPS/HSTS). La cuenta conserva 9 suscripciones y 33 pagos después: la smoke no escribe |
| Smoke con contraseña incorrecta (comprobación de la ocultación) | OK: falla como se espera (1) | La contraseña no aparece en la salida (0) ni en `test-results/smoke` (0 archivos) |
| Gitleaks `git` (`ghcr.io/gitleaks/gitleaks:latest`, `MSYS_NO_PATHCONV=1`, `--redact`) | OK con el falso positivo conocido (exit 1, 1 coincidencia) | `tests/unit/secret-redaction.test.ts`, el mismo de la etapa 9; 36 commits |
| Gitleaks `dir` (`--redact`) | OK con el falso positivo conocido (exit 1, 56 coincidencias) | Todas en archivos ignorados (`.env.local`, `.env.test.local`, `.next/`), salvo el falso positivo anterior. Ninguna en los archivos nuevos |
| Script demo en 1070 fechas simuladas (del 01/01/2024 al 05/12/2026) | OK | 1070 de 1070 sin fallos: 9 suscripciones y 33 pagos en todas |
| Script demo: 3 ejecuciones simultáneas, y otra con una transacción retenida 4 s | OK | Una «creado» y el resto «omitido». La segunda espera al bloqueo y termina 10 ms después del commit de la primera |

### Criterios de aceptación
- [ ] **El test intermitente está diagnosticado y la suite E2E es estable con 2 workers**: no se cumple. Es un defecto de la aplicación, no del test (H1). La suite completa falla.
- [x] **Script demo: idempotencia y concurrencia.** Una 2.ª ejecución devuelve «omitido» sin cambios (`demo-seed.test.ts`). Con 3 ejecuciones simultáneas solo hay una «creado». Con la 1.ª transacción retenida 4 s, la 2.ª espera al advisory lock y no duplica nada (comprobación manual y `testing-demo-seed-robustness.test.ts`).
- [x] **Script demo: coherencia con las invariantes** en 1070 fechas: calendario y ancla (n pagos son los periodos 1..n y la renovación es el periodo n+1, recalculado con `private.add_billing_period`), un pago por periodo, `start_date` < periodos y ≤ fecha de pago, ningún pago futuro, importes entre 0 y 99.999,99, categorías sin duplicados y todas las suscripciones con categoría, y `cancelled_at` entre el inicio y hoy. El trigger de la etapa 9 está activo (estado `O`) y el script no lo dispara mal: solo actualiza `status` y `cancelled_at`.
- [x] **Script demo: solo afecta a la cuenta indicada** (huella del resto de cuentas en `demo-seed.test.ts`). No admite inyección: un email con `'); drop table …` da «no existe ninguna cuenta» y `payments` sigue existiendo.
- [x] **Script demo: errores claros.** Sin email; cuenta inexistente; cuenta sin confirmar (`demo-seed.test.ts`); rol sin BYPASSRLS («ejecuta el script como postgres», comprobado con `set role authenticated`).
- [x] **Script demo: no deja objetos ni `request.jwt.claims` fijados.** El número de funciones no cambia y no queda ninguna en `pg_temp` tras cerrar las sesiones. En la misma sesión, después del commit, `request.jwt.claims` y `request.jwt.claim.sub` están vacíos.
- [x] **Script demo: no desactiva RLS, triggers ni restricciones** (revisión del código; RLS y FORCE siguen activos en las 3 tablas).
- [x] **Script demo: el dashboard es representativo.** En las 1070 fechas: pagos en los últimos 6 meses, una renovación en 0–7 días y otra en 8–30, una vencida, y una pausada y una cancelada con historial. En el navegador, el recorrido de la smoke con la cuenta demo pasa.
- [x] **Script demo: robusto ante la fecha de ejecución**: febrero de 2024 (bisiesto), febrero de 2025, todos los fines de mes de 2024–2026 y los cambios de año 2024/25 y 2025/26 están dentro de las 1070 fechas.
- [x] **Script demo: respeta `register_subscription_payment`.** Usa el mismo «hoy» de Madrid, los periodos pendientes exactos, la fecha de pago igual al periodo (≤ hoy), y lo ejecuta como el propio usuario con `request.jwt.claims` local a la transacción. No usa trucos: ni triggers desactivados ni inserciones directas en `payments`.
- [x] **`vercel.json` comprobado en la documentación oficial** (https://vercel.com/docs/project-configuration/git-configuration, consultada hoy). Los patrones usan minimatch y, si una rama coincide con varias reglas y una es `true`, se despliega. Por tanto `main` se despliega y `"**"` (que, a diferencia de `"*"`, coincide con `/`) desactiva el resto, incluidas `feature/…`. Queda la comprobación real en Vercel, que ya figura en `PRODUCTION_CHECKLIST.md` §2.
- [x] **`production-env.ts`.** Detiene el build de Vercel producción con un mensaje sin valores. No actúa fuera de `PHASE_PRODUCTION_BUILD` ni sin `VERCEL_ENV=production`: CI, E2E y `test:dev` pasan. Nadie puede saltárselo desde el repositorio, porque `VERCEL_ENV` la fija Vercel. Ver la observación H2.
- [x] **Smoke.** Sin escrituras (los recuentos no cambian). Sin credenciales en archivos, salida o artefactos (contraseña oculta también cuando falla). Fuera de `test:e2e` (cuyo `testDir` es `tests/e2e`) y de la CI (`ci.yml` no la menciona). Los `skip` condicionales están justificados. Cubre acceso público, HTTPS/HSTS, cabeceras, login, rutas privadas, 404, secretos en el HTML y el JS, y el recorrido con la cuenta demo hasta el logout.
- [x] **Documentación.** `DEPLOYMENT.md`: comandos de la CLI 3.5.0 comprobados con `--help` (`--remote[=<ref>]`, «Local by default», `--dry-run`, `--include-seed`, `db dump --data-only`, `link --project-ref`). Prohíbe `db reset` y el seed en producción. Redirect URL exacta `/auth/confirm`. Standard Protection con producción pública. Recuperación: revertir Vercel no revierte migraciones. Límites gratuitos y SMTP. Triggers y número de migraciones (7) coinciden con el repositorio. `PRODUCTION_CHECKLIST.md` solo tiene «pendiente». El CHANGELOG solo cita funcionalidades existentes (comprobadas por muestreo, p. ej. las claves foráneas compuestas). No hay contraseñas, claves ni enlaces personales: solo marcadores como `<app>` y ejemplos como `demo@ejemplo.com`.
- [ ] **Regresión completa en verde**: no se cumple. `test:e2e` termina con exit 1 (H1). El resto de comprobaciones pasa.

### Hallazgos
- [H1][mayor] `src/features/subscriptions/components/use-subscription-dialogs.tsx:62-66` (`onSuccess` cierra el diálogo), `:73-77` (`openEdit` guarda una copia de `subscription` con `setEditing`) y `:129-132` (cierre del diálogo de pago); `src/features/payments/components/register-payment-dialog.tsx:215-222`. Hay un falso conflicto al editar justo después de guardar una edición, registrar un pago o cambiar el estado. Es el mismo síntoma de QA-001 («sin falsos conflictos»), que reaparece con carga.
  Causa, medida con un diagnóstico temporal ya borrado: el diálogo se cierra en cuanto la Server Action devuelve su resultado, pero la página revalidada se aplica después. Con 2 workers, el encabezado del detalle sigue mostrando el nombre anterior entre 76 y 526 ms después del cierre (en 4 de 12 mediciones). Si se pulsa «Editar» en ese intervalo, el formulario toma la suscripción anterior, cuyo `updated_at` ya no es el actual, y al guardar la acción responde con `CONFLICT`. En las instantáneas de los fallos, el formulario mostraba `Próxima renovación: 2026-12-15` cuando la BD ya tenía `2027-01-15`, o el `updated_at` de antes de pausar. No es un fallo del test: el test espera a que el diálogo se cierre, como un usuario. Y no se debe a CPU lenta en el cliente: con un ralentizado ×6 por CDP no se reproduce. Lo que alarga el intervalo es la carga del servidor.
  Reproducción: `E2E_BASE_URL=http://localhost:3201 npx playwright test tests/e2e/testing-iter2-edit-and-csp.spec.ts:86 --repeat-each 6` falla 4 de 6. `E2E_WORKERS=1 … tests/e2e/testing-stage10-stale-edit.spec.ts --repeat-each 5` falla 3 de 5 con un solo worker. La suite completa falla.
  Esperado: tras cerrar cualquier diálogo, «Editar» abre los datos actuales, o el diálogo no se cierra hasta que la página está actualizada, y guardar no da conflicto. Obtenido: «La suscripción ha cambiado mientras la editabas…».
  Sugerencia: corregir la causa, no la espera del test. Algunas opciones:
  1. que el formulario lea la suscripción vigente de las props al abrirse, o que se re-monte con `key` por `updated_at`, en lugar de quedarse con la copia de `openEdit`;
  2. que las acciones devuelvan la fila actualizada (con `updated_at` y `next_billing_date`) y el hook use esa versión hasta que lleguen las props nuevas;
  3. no cerrar el diálogo ni rehabilitar «Editar» hasta que se haya aplicado la página revalidada.

  Además, «Editar» del listado y del dashboard usa el mismo hook (`useSubscriptionDialogs`), así que conviene revisarlo también. Los tests `testing-iter2-edit-and-csp.spec.ts:86` y `testing-stage10-stale-edit.spec.ts` deben pasar varias veces seguidas con 2 workers (`--repeat-each`), sin cambiar sus esperas.
- [H2][menor] `src/lib/production-env.ts:91-95` / `docs/PRODUCTION_CHECKLIST.md` §2. La comprobación depende de que Vercel exponga `VERCEL_ENV` durante el build. La documentación de Vercel la describe como variable de sistema disponible en build, pero aquí no se ha podido verificar en Vercel. Si el ajuste «Automatically expose System Environment Variables» estuviera desactivado, la comprobación no actuaría y el build publicaría la app igualmente, porque `getSiteUrl()` solo avisa.
  Sugerencia: añadir a `PRODUCTION_CHECKLIST.md` §2 una comprobación real, por ejemplo que el log del build muestre `VERCEL_ENV=production`, o un despliegue de prueba sin una variable que deba fallar. También se puede citar el ajuste en `DEPLOYMENT.md` §6.3.
- [H3][menor] `supabase/demo/seed-demo.sql:131` y `:319`. `subscriptionhub.demo_email` se vacía al terminar, pero solo si el script tiene éxito: tras un error queda fijado en la sesión. El impacto es nulo en el SQL Editor (sesión efímera) y no afecta a la seguridad. Solo se anota.

### Tests añadidos
- `tests/e2e/testing-stage10-stale-edit.spec.ts`: regresión de H1. Carga el servidor con peticiones GET de páginas privadas en paralelo mientras se guarda y pulsa «Editar» nada más cerrarse el diálogo, en 5 rondas de edición y 2 de pago anticipado. Hoy falla (3 de 5 con 1 worker; también en la suite completa) y, con la causa corregida, no puede fallar porque no hay esperas fijas.
- `tests/integration/testing-demo-seed-robustness.test.ts` (3 tests, pasan):
  - 3 ejecuciones simultáneas del script real: una «creado» y dos «omitido», sin suscripciones ni periodos duplicados;
  - en la misma sesión, después del commit, `request.jwt.claims` y `request.jwt.claim.sub` están vacíos y el número de funciones no cambia;
  - el script con «hoy» simulado (solo se sustituye la línea de `v_today`, el resto es el real) en 121 fechas (febrero de 2024 bisiesto, febrero de 2025, cambios de año y fines de mes de 2024–2025), cada una en una subtransacción deshecha, cumple las invariantes de calendario, pagos, estados, historial, `cancelled_at`, categorías y claims.

### Archivos modificados por Testing
- `tests/e2e/testing-stage10-stale-edit.spec.ts` (nuevo)
- `tests/integration/testing-demo-seed-robustness.test.ts` (nuevo)
- `docs/test-reports/etapa-10-deployment-iter-1.md` (este informe)

No se han modificado `docs/QA_REPORT.md`, `docs/SECURITY_REVIEW.md` ni `docs/REQUIREMENTS_TRACEABILITY.md`; H1 queda registrado en este informe.
