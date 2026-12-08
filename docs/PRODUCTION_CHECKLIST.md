# Lista de comprobación de producción — SubscriptionHub

Se rellena **después** de publicar, solo con resultados reales observados (salidas de comandos, panel de Supabase/Vercel, navegador). Un valor no comprobado se queda como «pendiente» con su motivo; nada se da por hecho. Procedimiento en [DEPLOYMENT.md](DEPLOYMENT.md).

Estado: **rellenada el 07/12/2026** con las comprobaciones hechas durante la publicación (Orchestrator y usuario). Valores: **OK** (verificado), **NO OPERATIVO** / **NO APLICADO** (verificado que no funciona o no se pudo aplicar; limitación conocida) y **pendiente** (no verificado, con el motivo).

## 1. Identificación

| Campo | Valor |
|---|---|
| URL pública de producción | https://subscriptionhub-app.vercel.app |
| Fecha de la verificación (Europe/Madrid) | 07/12/2026 (hora no registrada) |
| Persona que verifica | Orchestrator, con las operaciones en los paneles hechas por el usuario |
| Commit de `main` desplegado (SHA) | `d28a362` (merge del PR #36) |
| PR `develop` → `main` | #36 |
| Versión (`package.json`) | `1.0.0` (rama `feature/10-production-release`, pendiente de integrar) |
| Tag | pendiente (`v1.0.0`: lo crea el Orchestrator tras integrar la rama) |
| Proyecto Supabase (nombre / región) | `subscriptionhub-production` (Free) / `eu-central-1` |
| Proyecto Vercel / región de funciones | `subscriptionhub-app` (Hobby) / `fra1` |

## 2. Build y despliegue

| Comprobación | Resultado | Evidencia |
|---|---|---|
| Build de producción de Vercel en verde (sin errores de variables) | OK | Despliegue de producción de `main` publicado y servido en la URL pública |
| La validación de variables se ejecutó: el log del build contiene `[configuración] Variables de producción validadas (VERCEL_ENV=production): …` (solo nombres, sin valores) (DEPLOYMENT §6.3) | OK | Línea presente en el log del build de producción |
| Node.js del build = 24.x | OK | Proyecto con Node.js 24.x (fijado con la API de Vercel porque `vercel project add` lo dejó por defecto, DEPLOYMENT §6.1) |
| Framework del proyecto = Next.js | OK | Fijado con la API de Vercel (el proyecto se creó con `framework: null`, DEPLOYMENT §6.1) |
| Despliegue de producción asignado al dominio público | OK | La smoke se ejecutó contra https://subscriptionhub-app.vercel.app (§10) |
| Solo `main` despliega automáticamente (push a otra rama sin despliegue) | pendiente | No se ha hecho push de otra rama con `vercel.json` y observado la ausencia de despliegue |
| Variables de Vercel: solo las 3 de la app, solo en Production, sin `service_role` | OK | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_SITE_URL`, solo en Production |
| Deployment Protection: Standard Protection (producción pública, vistas previas protegidas) | OK | Producción pública (smoke: acceso sin login de Vercel); URL generada por despliegue → 302 al login de Vercel |

## 3. Base de datos (migraciones)

| Comprobación | Resultado | Evidencia |
|---|---|---|
| `npx supabase db push --remote=<ref> --dry-run` revisado | OK | Dry-run previo al `db push` |
| Las 7 migraciones aplicadas | OK | `db push --remote=<ref>` aplicó las 7 migraciones de `supabase/migrations/` |
| `npx supabase db lint --remote` | OK | Sin errores |
| RLS activado en `categories`, `subscriptions` y `payments` | OK | RLS en las 3 tablas, 4 políticas cada una, sin `select` para `anon` |
| Trigger `subscriptions_guard_paid_periods` presente | OK | Triggers presentes tras `db push` |
| Trigger de categorías predeterminadas en `auth.users` presente | OK | Triggers presentes; además, la cuenta demo recibió sus categorías al crearse (`seed-demo.sql` terminó en `creado`) |
| Security Advisor sin avisos relevantes | pendiente | No se revisó el Security Advisor del panel. Evidencia equivalente por consulta: `db lint --remote --fail-on warning` → 0 avisos; RLS + FORCE en las 3 tablas, 4 políticas por tabla; `anon` y `service_role` sin privilegios en las tablas; `search_path` vacío en todas las funciones |
| El seed de desarrollo **no** se ha aplicado (sin `ana@example.test` ni `bruno@example.test`) | OK | `npx supabase db query --read-only` contra producción: 1 usuario en `auth.users` (la cuenta demo), 10 categorías, 9 suscripciones y 33 pagos; los usuarios del seed no existen |

## 4. GitHub Actions

| Comprobación | Resultado | Evidencia (enlace a la ejecución) |
|---|---|---|
| Run `pull_request` 47904352749 del PR #36 (`d0d04ac`) | cancelado | GitHub lo creó a las 19:51:32Z, después del merge (19:49:31Z), y quedó cancelado (`quality` success; `integration` y `e2e` cancelados). La validación del código integrado es el run `push` 47572749730 sobre el mismo commit (success, 188 E2E passed, `test:dev` 9 passed) y `git merge-tree` = árbol de `develop` (`dc715d8`) (filas siguientes) |
| CI del código integrado (`push` a `develop`, run 47572749730 sobre `d0d04ac`): `quality` | OK | success |
| Ídem: `integration` | OK | success |
| Ídem: `e2e` | OK | success: E2E 188 passed, `test:dev` 9 passed |
| `main` contiene exactamente el código validado | OK | `git merge-tree --write-tree origin/main origin/develop` = árbol de `develop` (`dc715d8`) |
| CI del push a `main` tras el merge | OK | Run 47904672184 sobre `d28a362`: success, los 3 jobs (`quality`, `integration`, `e2e`) en success |

## 5. Verificación pública

| Comprobación | Resultado | Evidencia |
|---|---|---|
| La URL abre sin login de Vercel | OK | Smoke (§10) |
| HTTPS y `Strict-Transport-Security` | OK | Smoke: HSTS y redirección de HTTP a HTTPS |
| CSP, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`; sin `X-Powered-By` | OK | Smoke |
| `connect-src` con la URL de Supabase **de producción** | OK | Smoke |
| Rutas privadas sin sesión → `/login?next=…` | OK | Smoke |
| 404 propio en una ruta inexistente | OK | Smoke |
| Consola del navegador sin violaciones de CSP (login, registro, dashboard, suscripciones, pagos, categorías, tema) | OK parcial | `/login`, `/register`, `/forgot-password` y cambio de tema: 0 violaciones de CSP y 0 errores de consola (`tests/smoke/testing-console.spec.ts`, en `test:smoke`). Pantallas privadas (dashboard con gráficos, suscripciones, pagos, categorías): pendiente de revisión manual con la cuenta demo |

## 6. Autenticación

| Comprobación | Resultado | Evidencia |
|---|---|---|
| Site URL = URL pública | OK | `https://subscriptionhub-app.vercel.app`, aplicado con `supabase config push` desde una configuración mínima (DEPLOYMENT §5.2). Verificado después con `config diff --remote=<ref>` sobre esa configuración: 0 actualizaciones en lo declarado (Site URL, Redirect URLs, confirmación y contraseña mínima) |
| Redirect URLs = exactamente `https://<app>/auth/confirm` (sin comodines) | OK | Solo `https://subscriptionhub-app.vercel.app/auth/confirm` (`config diff`: 0 actualizaciones) |
| Confirmación de correo activada; contraseña mínima 8 | OK | Aplicado con `config push` (`config diff`: 0 actualizaciones) |
| Plantillas «Confirm signup» y «Reset password» de `supabase/templates/` con sus asuntos | NO APLICADO | La API respondió `400 entitlement_required` (`auth.email_templates`): el plan Free con el correo por defecto no permite modificarlas (DEPLOYMENT §5.3) |
| Login y logout con la cuenta demo | OK | Smoke con la cuenta demo (§10) |
| Registro con confirmación | NO OPERATIVO | Limitación conocida: el enlace de la plantilla por defecto no lleva `token_hash` y el correo por defecto solo entrega al equipo (DEPLOYMENT §5.3). No se probó con un correo real |
| Recuperación de contraseña | NO OPERATIVO | Misma causa (DEPLOYMENT §5.3). No se probó con un correo real |
| SMTP propio | pendiente | No configurado; es la solución futura de la limitación (DEPLOYMENT §5.3) |

## 7. Funcionalidades

| Comprobación | Resultado | Evidencia |
|---|---|---|
| Dashboard con indicadores, próximas, vencidas, gráfico por categoría y evolución de 6 meses | OK (lectura) | Smoke con la cuenta demo: recorre el dashboard |
| Listado de suscripciones | OK (lectura) | Smoke con la cuenta demo. Búsqueda y filtros: pendiente, sin prueba manual |
| Historial de pagos | OK (lectura) | Smoke con la cuenta demo. Filtros y subtotal: pendiente, sin prueba manual |
| Categorías | OK (lectura) | Smoke con la cuenta demo |
| Alta de suscripción y registro de pago (solo con una cuenta de prueba propia, nunca sobre la demo) | pendiente | No hay cuenta de prueba propia en producción (el registro por correo no funciona, §6) |
| Tema claro/oscuro y responsive (móvil) | pendiente | Comprobación manual no realizada |
| Firefox: login, dashboard y tema | pendiente | Comprobación manual no realizada |
| Safari: login, dashboard y tema | pendiente | Comprobación manual no realizada |

## 8. Seguridad

| Comprobación | Resultado | Evidencia |
|---|---|---|
| Smoke: ningún `service_role`, clave secreta ni JWT privilegiado en HTML/JS | OK | Smoke (§10) |
| Ninguna variable secreta en Vercel | OK | Solo las 3 `NEXT_PUBLIC_*` (§2) |
| Repositorio público sin secretos (`git ls-files` sin `.env.local`; búsqueda de secretos) | OK | `gh repo view`: PUBLIC; solo `.env.example` y `.env.test.example` rastreados; Gitleaks en modo git (todas las refs) y en modo directorio sin hallazgos, salvo el falso positivo conocido de `tests/unit/secret-redaction.test.ts` y archivos ignorados por Git |
| Datos de un usuario no visibles para otro (dos cuentas de prueba) | pendiente | Solo existe la cuenta demo en producción; el aislamiento está cubierto por RLS (§3) y por las pruebas de integración en local |

## 9. Cuenta demo

| Comprobación | Resultado | Evidencia |
|---|---|---|
| Cuenta creada en Authentication → Users, confirmada | OK | Creada por el usuario con Auto Confirm User. Credenciales fuera del repositorio; se entregan en privado |
| Contraseña generada en local y guardada en el gestor de contraseñas (nunca en el repositorio) | pendiente | Lo gestiona el usuario; no verificable desde el repositorio. La contraseña no figura en ningún archivo versionado |
| `supabase/demo/seed-demo.sql`: resultado `creado` (suscripciones / pagos) | OK | `creado`: 9 suscripciones, 33 pagos |
| Segunda ejecución: resultado `omitido` | pendiente | No se ejecutó una segunda vez en producción (la idempotencia está probada en local, `tests/integration/demo-seed.test.ts`) |

## 10. Resultados de la smoke (`npm run test:smoke`)

| Ejecución | Comando | Resultado real |
|---|---|---|
| Sin cuenta demo (07/12/2026, etapa 10) | `SMOKE_BASE_URL=https://subscriptionhub-app.vercel.app npm run test:smoke` | Suite de 7 tests: 6 passed, 1 skipped (recorrido de la cuenta demo). Con el test de consola de Testing (suite de 8): 7 passed, 1 skipped |
| Con cuenta demo (07/12/2026, etapa 10) | igual, con `SMOKE_DEMO_EMAIL` y `SMOKE_DEMO_PASSWORD` en la terminal | Suite de 7 tests (antes del test de consola): 7 passed; datos demo sin cambios tras la smoke (misma cuenta y mismos conteos con `db query --read-only`; última modificación = hora de carga de `seed-demo.sql`) |
| Etapa 11 (suite de 17 tests, con `tests/smoke/testing-demo-tour.spec.ts`) | los mismos dos comandos | Con la cuenta demo: 17 passed. Sin ella: 7 passed, 10 skipped ([DEVELOPMENT_LOG.md](DEVELOPMENT_LOG.md), etapa 11) |

## 11. Veredicto

| Campo | Valor |
|---|---|
| Veredicto | pendiente de la revisión de Testing |
| Incidencias abiertas | Limitación conocida: registro con confirmación y recuperación de contraseña por correo no operativos en producción hasta configurar un SMTP propio y aplicar las plantillas (DEPLOYMENT §5.3). Comprobaciones pendientes (§2, §3, §5, §7, §8, §9) |
| Decisión sobre la release `v1.0.0` | pendiente (tag `v1.0.0` tras integrar `feature/10-production-release`) |
