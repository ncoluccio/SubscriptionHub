# Revisión de seguridad — SubscriptionHub

Documento de pruebas mantenido por el agente **Testing**. Etapa 9: auditoría inicial (iteración 1) y verificación de las correcciones (iteraciones 2 y 3, §9–§11), rama `feature/09-quality-security-audit`, base `develop` = `2a18313`, 2026-12-05. Solo entornos propios: Supabase local (Docker, CLI 3.5.0), build de producción local y GitHub Actions del repositorio. Nunca se usó `service_role` ni la `SECRET_KEY` local; las pruebas de aislamiento usan usuarios reales (registro, confirmación con Mailpit e inicio de sesión) y un cliente anónimo. Hallazgos con su formato completo en [QA_REPORT.md](QA_REPORT.md) §3.

## 1. Resumen

| Área | Resultado | Hallazgos |
|---|---|---|
| Autenticación y sesiones | Sin defectos | — |
| Aislamiento entre usuarios (RLS, IDOR) | Sin defectos | — |
| Permisos de funciones y RPC | Sin defectos | — |
| Transacciones y concurrencia de pagos | Atómico y sin duplicados | QA-001 (HIGH), QA-002, QA-003: **VERIFIED** en la iteración 2 (concurrencia optimista + trigger, §9.1) |
| Cabeceras HTTP | Implementadas (§9.2) | QA-004, QA-005 y QA-014 VERIFIED (iteración 3): CSP sin violaciones en producción |
| Secretos (árbol, historial, CI) | Sin secretos privados | — |
| Dependencias | 0 vulnerabilidades | — |
| Cadena de suministro de la CI | Acciones por etiqueta | QA-011 (LOW): DEFERRED, riesgo residual (§10) |

## 2. Autenticación (§5)

- Identidad verificada en servidor con `getUser()` en el proxy, el layout `(app)`, cada página privada y cada Server Action (`src/features/*/actions.ts`); nunca `auth.getSession()` (revisión de código: en `src/` solo aparece el nombre `getSessionCookieOptions` y comentarios).
- Rutas privadas sin sesión → `307` a `/login` con `Cache-Control: private, no-cache, no-store` (comprobado con `curl -I http://localhost:3201/dashboard`). E2E `auth-protection` y `auth-session`: acceso directo, cookies borradas o manipuladas → `/login`; tras logout, «atrás» no muestra datos.
- Open redirect: `parseSafeRedirectPath` (lista blanca de secciones privadas, segmentos `[a-z0-9-]`, sin query ni codificaciones) en proxy, login y `/auth/confirm`; U `auth-routes`, `testing-auth-redirects`; E2E `auth-protection` (`next` maliciosos).
- Server Actions/RPC sin sesión: devuelven «sesión caducada» o `42501` (I `rls-security`, «cliente anónimo»; `anon` sin `EXECUTE` en la RPC).
- Enumeración: login con mensaje único; registro y recuperación con respuesta neutra (I `auth.test.ts`). Riesgo residual documentado: canal de tiempo del registro (ARCHITECTURE §4.8).
- Logs: el único `console.warn` de auth registra solo el `code` de Supabase; los E2E ocultan contraseñas en sus artefactos (`redact-secrets-reporter`). En el log de CI revisado (run 47382426113, 2.119 líneas) no hay JWT, claves `sb_` ni cadenas de conexión.
- Cookies: `SameSite=Lax`, `Secure` con `https`, sin `HttpOnly` (decisión documentada, ARCHITECTURE §4.8; mitigada sin cliente de navegador ni `dangerouslySetInnerHTML`). La ausencia de CSP (QA-004) debilita esa mitigación.
- Logout: `POST /auth/signout` con comprobación de `Origin` (CSRF) y `303`.

## 3. Aislamiento y RLS (§6)

- RLS + FORCE RLS en `categories`, `subscriptions` y `payments`; una política por operación `to authenticated`; `anon` sin privilegios; `INSERT`/`UPDATE` por columnas; `payments` solo `SELECT` (pgTAP: 111 pruebas OK en `npm run test:db`).
- Con usuarios reales A y B y anónimo (`npm run test:integration`: 17 archivos y 364 pruebas OK; con la suite nueva, 18 y 367; 4 ejecuciones): B no lee (por id, por `user_id`, embebido ni con recuentos), no modifica, no elimina, no crea con el `user_id` de A, no transfiere propiedad, no asocia categorías ni registra pagos en suscripciones de A; el estado de A se relee tras cada intento.
- Nuevas pruebas de esta auditoría (`tests/integration/testing-audit-concurrency-and-api.test.ts`): GraphQL (`/graphql/v1`) no devuelve datos de A ni a B ni al anónimo; `count: exact` de B filtrando por el `user_id` de A = 0; anónimo → `42501`. E2E Escenario 4 (`testing-audit-scenarios.spec.ts`): ids ajenos en la UI («no encontrada») y por API, con el estado real comprobado.
- El esquema `private` no es accesible por PostgREST (`Accept-Profile: private` rechazado; `testing-categories-adversarial.test.ts`).

## 4. Permisos de funciones (§6)

| Función | Tipo | `search_path` | Propietario | `EXECUTE` | Verificación |
|---|---|---|---|---|---|
| `public.register_subscription_payment` | SECURITY DEFINER | `''` | `postgres` | solo `authenticated` | pgTAP `payments_register.test.sql`; filtra por `auth.uid()` |
| `private.handle_new_user_default_categories` | SECURITY DEFINER (trigger) | `''` | `postgres` | nadie de la API | pgTAP `schema.test.sql` |
| `private.create_default_categories` | INVOKER | `''` | `postgres` | nadie de la API | pgTAP |
| `private.add_billing_period` | INVOKER, inmutable | `''` | `postgres` | nadie de la API | pgTAP |
| `public.set_updated_at` | INVOKER (trigger) | `''` | — | ni `public`, `anon`, `authenticated` | pgTAP |
| `private.guard_subscription_paid_periods` (etapa 9, iteración 2) | INVOKER (trigger `subscriptions_guard_paid_periods`) | `''` | `postgres` | nadie (revocado a `public`, `anon`, `authenticated`, `service_role`) | pgTAP `subscriptions_paid_periods_guard.test.sql` y `schema.test.sql`; integración: no invocable por `rpc` |

`npx supabase db lint --schema public --fail-on warning`: sin errores.

## 5. Transacciones y concurrencia (§13)

- La RPC bloquea la suscripción (`select … for update`), exige `billing_period = next_billing_date`, inserta y avanza en la misma transacción. pgTAP prueba el *rollback* (fallo provocado en la actualización → no queda el pago).
- Concurrencia real: `payments-concurrency.test.ts`, `testing-payments-adversarial.test.ts` (N sesiones × rondas, peticiones obsoletas, carrera pago/pausa) y, nuevo, varias suscripciones y dos usuarios a la vez con intentos cruzados: exactamente un pago y un avance por suscripción, sin efectos en la otra cuenta. Suite de integración ejecutada 4 veces sin fallos.
- **QA-001 (HIGH)**: la garantía de la RPC se pierde fuera de ella. `updateSubscription` escribe `next_billing_date` con el valor del formulario sin control de concurrencia; un diálogo de edición abierto antes de un pago lo revierte al periodo abonado (renovación «Vencida» imposible de pagar: `period_already_paid`). QA-002 y QA-003 (MEDIUM) son variantes sin concurrencia.

## 6. Secretos (§8)

| Comprobación | Resultado |
|---|---|
| Gitleaks `ghcr.io/gitleaks/gitleaks:latest` modo `git` (historial; 34 commits sin merges) | 1 coincidencia: `tests/unit/secret-redaction.test.ts:11`, contraseña ficticia `pw-<uuid>` de un test de redacción — **falso positivo** |
| Gitleaks modo `dir` (árbol completo) | 56 coincidencias; todas en archivos **no versionados** (`.env.local`, `.env.test.local`, `.next/`) salvo el falso positivo anterior. `git check-ignore` confirma que `.env.local`/`.env.test.local` están ignorados y `git log --all -- .env.local .env.test.local .env` no devuelve nada |
| Búsqueda manual en `git log -p --all` (53 commits) | JWT: 0; `sb_secret_`/`sb_publishable_`: solo valores con prefijo `…_fict…` (ficticios) en tests y documentación; `postgres://user:…@`: un ejemplo documental; claves AWS/GitHub/privadas: 0 |
| `git ls-files \| grep .env` | Solo `.env.example` y `.env.test.example`, sin valores |
| Log de CI (`gh run view 47382426113 --log`) | Sin claves ni JWT (claves enmascaradas con `::add-mask::`) |

Claves públicas frente a administrativas: la app y las pruebas solo usan la clave publicable (`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`), protegida por RLS; ninguna administrativa en el código, la CI ni el historial.

## 7. Dependencias (§9)

- `npm ci`: OK (638 paquetes). `npm audit` y `npm audit --omit=dev`: **0 vulnerabilidades**.
- `npm outdated`: versiones menores/parches disponibles (`next`/`@next/env`/`eslint-config-next` 16.5.0, `react` 19.3.1, `lucide-react`, `prettier`, `shadcn`, `tailwindcss` 4.3.5) y mayores (`eslint` 10, `typescript` 7, `@types/node` 26). Sin vulnerabilidades asociadas: no se recomienda actualizar en esta etapa (§9: no actualizar por estar desactualizado). `eslint@9.39.5` aparece como *deprecated* en `npm ci` (solo desarrollo).
- Paquete `cn@0.5.2` (sustituto de `clsx` + `tailwind-merge`): repositorio `shadcn-ui/cn`, licencia MIT, sin scripts de instalación; legítimo.

## 8. Cabeceras de seguridad (§7) — QA-004 y QA-005

_Iteración 1 (antes de las correcciones; estado actual en §9.2)._ Estado en la iteración 1 (`curl -I` contra el build de producción local): ninguna cabecera de seguridad; `X-Powered-By: Next.js`. Riesgos: *clickjacking* de `/login` y de las pantallas privadas, ausencia de defensa en profundidad contra XSS (relevante porque la cookie de sesión no es `HttpOnly`), fuga de `Referer` a sitios externos (enlace «Sitio web» de la suscripción).

Configuración recomendada (Next 16 `next.config.ts` → `headers()` para `/:path*`, o en `src/proxy.ts` si se usa CSP con *nonce*; compatible con Vercel):

| Cabecera | Valor recomendado | Notas |
|---|---|---|
| `Content-Security-Policy` | `default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self' <NEXT_PUBLIC_SUPABASE_URL>; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'` | `'unsafe-inline'` en scripts es necesario sin *nonce* (script de `next-themes` y la hidratación de Next). Alternativa más estricta: CSP con *nonce* generada en el proxy (`node_modules/next/dist/docs/` → guía «Content Security Policy»), a costa de renderizar todo dinámicamente. En desarrollo Next necesita además `'unsafe-eval'`. `connect-src` debe incluir la URL de Supabase si algún día se usa el cliente de navegador |
| `X-Frame-Options` | `DENY` | Redundante con `frame-ancestors`, para navegadores antiguos |
| `X-Content-Type-Options` | `nosniff` | |
| `Referrer-Policy` | `strict-origin-when-cross-origin` | |
| `Permissions-Policy` | `camera=(), microphone=(), geolocation=(), payment=(), usb=()` | La app no usa ninguna de esas APIs |
| `Strict-Transport-Security` | `max-age=63072000; includeSubDomains; preload` | Vercel ya la envía en sus dominios; repetirla si se usa un dominio propio |
| `X-Powered-By` | eliminar (`poweredByHeader: false`) | QA-005 |

Regresión: `tests/e2e/testing-audit-security-headers.spec.ts` (falla hoy). Tras implementar, ejecutar la suite E2E y `npm run test:dev` completas (la CSP puede romper la hidratación o el tema si es demasiado estricta).

## 9. Correcciones (iteración 2, verificadas por Testing)

### 9.1 Integridad de la edición frente a los pagos (QA-001, QA-002, QA-003): VERIFIED

- **Concurrencia optimista** en `updateSubscription`: versión `updated_at` obligatoria (`subscriptionVersionSchema`), comprobación previa y `UPDATE` filtrado por `updated_at`; si la fila cambió, `reason: "conflict"` y no se escribe nada. `updated_at` lo fija el trigger `set_updated_at` en cada `UPDATE` (también en el que hace la RPC de pagos), así que cualquier pago invalida la versión.
- **Trigger `subscriptions_guard_paid_periods`** (`before update of next_billing_date, start_date`), función `private.guard_subscription_paid_periods()`: `SECURITY INVOKER`, `search_path=''`, propiedad de `postgres`, `EXECUTE` revocado a `public`, `anon`, `authenticated` y `service_role` (pgTAP `subscriptions_paid_periods_guard.test.sql` y `schema.test.sql`). Al ser *invoker*, lee `payments` con la RLS del usuario, y basta con eso: todos los pagos de una suscripción son de su dueño (FK compuesta `payments(subscription_id, user_id)`). En READ COMMITTED, la función (volátil) toma una instantánea nueva en cada sentencia, así que tras esperar al bloqueo de la fila ve el pago ya confirmado.
- **Intentos de saltárselo** (`tests/integration/testing-paid-periods-guard.test.ts`, usuarios reales, sin `service_role`): `UPDATE` directo por REST, `UPDATE` masivo, *upsert*, cambio simultáneo de las dos fechas, llamada a la función por `rpc` (esquemas `public` y `private`), cliente anónimo y otro usuario. Ninguno deja la renovación en un periodo pagado ni el inicio después de un pago. Carreras con dos sesiones independientes (20 rondas): siempre 1 pago y la renovación avanzada.
- **No bloquea operaciones legítimas**: RPC de pagos (varios pagos seguidos), nombre, importe, categoría, periodicidad (con la renovación alineada), pausar, cancelar, reactivar con una fecha posterior a lo abonado y suscripciones sin pagos.

### 9.2 Cabeceras HTTP (QA-004, QA-005, QA-014): VERIFIED

Implementadas en `next.config.ts` → `headers()` (`/:path*`) con `src/lib/security-headers.ts`, y `poweredByHeader: false`. Valores comprobados con `curl -I` en el build de producción local:

| Cabecera | Valor |
|---|---|
| `Content-Security-Policy` | `default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self' <origen de Supabase>; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'` (`'unsafe-eval'` solo en `next dev`) |
| `X-Frame-Options` | `DENY` |
| `X-Content-Type-Options` | `nosniff` |
| `Referrer-Policy` | `strict-origin-when-cross-origin` |
| `Permissions-Policy` | `camera=(), microphone=(), geolocation=(), payment=(), usb=()` |
| `X-Powered-By` | ausente |

- El anti-iframe funciona de verdad: una página de otro origen que incrusta `/login` no llega a mostrar la app (E2E con control positivo).
- `'unsafe-inline'` en `script-src`: aceptado (QA_REPORT §8.4). Los scripts RSC en línea cambian en cada petición, así que los *hashes* no sirven, y un *nonce* es incompatible con el *shell* estático de PPR.
- **QA-014 (VERIFIED en la iteración 3)**: la comprobación de JIT de Zod 4 (`Function("")`) provocaba una violación `script-src eval` en todas las pantallas de producción (Lighthouse, buenas prácticas: 96). Corregido sin relajar la CSP: `src/lib/zod.ts` aplica `z.config({ jitless: true })` y es el único punto de entrada de Zod en tiempo de ejecución (`tests/unit/zod-entry.test.ts`). Verificado: 0 violaciones en 8 pantallas (E2E), buenas prácticas 100 en `/login`, `/dashboard`, `/subscriptions` y `/payments`, y resultados de validación idénticos con y sin JIT (`tests/unit/testing-zod-jitless-parity.test.ts`).
- Las cabeceras se calculan en el **build**: `connect-src` toma `NEXT_PUBLIC_SUPABASE_URL` del entorno de compilación.

## 10. Riesgos residuales

Aceptados y documentados antes de esta etapa:

- Cookie de sesión sin `HttpOnly` (ARCHITECTURE §4.8). La CSP reduce el riesgo, pero `'unsafe-inline'` en `script-src` limita esa defensa en profundidad frente a XSS.
- Access token válido hasta que caduca (≤ 1 h) tras un logout o un cambio de contraseña (PostgREST solo verifica la firma y la caducidad).
- Canal de tiempo en el registro (enumeración por latencia).
- `/reset-password` accesible con cualquier sesión (`secure_password_change = false`).

Añadidos en la etapa 9:

- **QA-011 (DEFERRED)**: las acciones de GitHub (`actions/checkout`, `actions/setup-node`, `actions/upload-artifact`) se fijan por etiqueta, no por SHA. Son acciones oficiales de GitHub (la CLI de Supabase se instala con `npm ci`, fijada en `package-lock.json`), el repositorio es personal y el `GITHUB_TOKEN` tiene `contents: read`. Riesgo bajo: si una etiqueta se moviera de forma maliciosa, el código ejecutado podría leer los secretos de la CI (solo claves del Supabase efímero de pruebas). Revisar si el repositorio pasa a tener colaboradores o secretos de producción en la CI.
- `'unsafe-inline'` en `script-src` (ver §9.2).
- Datos anteriores al trigger: la migración no valida filas existentes. En local y en CI la BD se crea desde cero. En producción (etapa 10), si hubiera datos previos, comprobar que ninguna suscripción tiene `next_billing_date` ≤ su último periodo abonado ni `start_date` posterior a un pago.

## 11. Comprobaciones pendientes de producción (etapa 10)

- `curl -sI https://<url>/login` y una ruta privada con sesión: las cinco cabeceras de §9.2, `connect-src` con la URL **de producción** de Supabase, HSTS de Vercel y sin `X-Powered-By`.
- Consola del navegador sin violaciones de CSP en login, registro, dashboard (gráficos), suscripciones, pagos, categorías y cambio de tema (QA-014 ya está corregido en local). Abrir DevTools, porque Playwright no muestra estos mensajes como `console`.
- Supabase de producción: confirmación de correo activada, Site URL y Redirect URLs exactas, plantillas de `supabase/templates/`, SMTP propio, límites de tasa por defecto (no los elevados del entorno local), CAPTCHA en el registro (recomendado) y `secure_password_change` a valorar.
- `NEXT_PUBLIC_SITE_URL` = URL https pública (cookie `Secure`).
- Aplicar solo migraciones (nunca el seed), las 7 incluidas, y comprobar en el panel que RLS está activado en las 3 tablas, que existe el trigger `subscriptions_guard_paid_periods` y que `graphql_public` no expone datos a `anon`.
- Variables de Vercel sin `service_role`; ninguna variable secreta en el cliente.
- Smoke E2E contra producción con una cuenta de prueba, y prueba manual en Firefox y Safari (QA-012).

## 12. Modo demo con usuarios anónimos (etapa 12, ADR-15)

Apartado añadido por Develop en la etapa 12 (rama `feature/12-demo-mode`) y **revisado por Testing en la iteración 1** (informe `docs/test-reports/etapa-12-demo-iter-1.md`, verificación en el Supabase local; nada contra producción). Diseño en ARCHITECTURE §15 y D19. En producción, la migración y los usuarios anónimos se configuraron en Supabase el 11/12/2026, pero el código aún no está desplegado y el flujo no se ha verificado allí (DEPLOYMENT §15).

Revisión de Testing (iteración 1): controles verificados con la ejecución real de pgTAP (`demo_mode.test.sql`), integración (`demo-mode.test.ts`) y E2E (`demo.spec.ts` y `demo-security.spec.ts`, añadido por Testing: `next` del cierre de sesión en lista cerrada —URL absolutas, `//host`, `/register`, mayúsculas o en la query llevan al login—, `403` de otro origen sin cerrar la sesión demo y `/reset-password` sin formulario con una sesión demo). Sin `service_role` ni secretos en el diff; CSP sin cambios. Valoración del límite de tasa en «Riesgos residuales».

| Aspecto | Control | Verificación prevista |
|---|---|---|
| Identidad | Cada visitante obtiene un usuario anónimo propio de Supabase Auth (`signInAnonymously` en una Server Action, cookies de `@supabase/ssr`); es `authenticated` con el claim `is_anonymous`. Se verifica con `getUser()` como cualquier sesión | Integración `demo-mode.test.ts` (claims y `getUser`) |
| Aislamiento | Sin políticas nuevas: la RLS de siempre (D9) aísla a cada usuario demo de los demás y de las cuentas registradas | Integración: dos usuarios demo y una cuenta registrada (lectura por id y por `user_id`, modificación, borrado, pago en suscripción ajena) |
| `public.create_demo_data()` | `SECURITY DEFINER`, `search_path` vacío, propietario `postgres`, `EXECUTE` solo `authenticated`, sin argumentos; solo escribe en `auth.uid()`; rechaza (`not_anonymous`) toda cuenta que no sea anónima según el claim **y** `auth.users.is_anonymous`; idempotente con bloqueo por usuario | pgTAP `demo_mode.test.sql` (propiedades, privilegios, rechazos con claims falsos o ausentes, idempotencia); integración (cuenta registrada, `anon` → `42501`, llamadas simultáneas) |
| `private.purge_expired_demo_users()` | `SECURITY DEFINER`, `search_path` vacío, propietario `postgres`, sin `EXECUTE` para `PUBLIC`, `anon`, `authenticated` ni `service_role`, en el esquema no expuesto `private`; borra solo `is_anonymous is true` con más de 24 h | pgTAP (privilegios, `42501` para `anon` y `authenticated`, borra solo anónimos caducados, cascada, conserva registrados y anónimos recientes); integración (no invocable por PostgREST: 404 en `public`, 406 en `private`) |
| Programación | `pg_cron`, tarea `purge-expired-demo-users` cada hora como `postgres` | pgTAP (la tarea existe y está activa) |
| Abuso | Límite de tasa nativo `rate_limit.anonymous_users` (producción: 30/h por IP; local: 300/h para las suites). Sin CAPTCHA (mejora opcional) | Unitarias: mensaje del 429 (`demo-messages.test.ts`) |
| Salida de la demo | «Crear una cuenta» = `POST /auth/signout` (comprobación de `Origin`) con `next=register`; destino en lista cerrada (`getSignOutRedirectPath`), nunca un valor libre del cliente | Unitarias `sign-out-redirect.test.ts`; E2E `demo.spec.ts` |
| Secretos y CSP | Sin `service_role`, sin variables nuevas y sin dominios nuevos en la CSP (la sesión se abre en el servidor) | Revisión del diff |

Riesgos residuales:

- **Límite de tasa compartido**: como `signInAnonymously` se llama desde el servidor, Supabase cuenta la IP de Vercel; el límite actúa como tope global de demos nuevas por hora. Un abuso puede agotarlo durante una hora (denegación del modo demo, no de la aplicación). Mitigación opcional: CAPTCHA o subir el límite.
  - *Valoración de Testing (iteración 1, hallazgo menor H1 del informe)*: aceptable para un portafolio **solo como riesgo conocido**, no como protección por visitante. Basta un script que envíe unas 30 peticiones por hora a la Server Action (sin cookies) para que ningún visitante legítimo pueda abrir una demo durante esa hora, y el atacante no necesita más que una IP. Las cuentas registradas y el resto de la aplicación no se ven afectados, y el volumen de la BD queda acotado, que es lo que protege el tope. Tampoco es exactamente «global»: Vercel puede salir por varias IP, así que el tope y la cota de volumen dependen de cuántas use (no verificado: exigiría crear usuarios anónimos en producción). **Decisión**: el usuario aceptó este diseño, informado del riesgo, y el 11/12/2026 se activaron los anónimos en producción con él. Alternativas como mejora futura: llamar a `signInAnonymously` desde el cliente de navegador (el origen de Supabase ya está en `connect-src`, así que no hace falta cambiar la CSP), con lo que el límite pasa a ser por IP del visitante a cambio de que el volumen ya no tenga tope global; o CAPTCHA (Turnstile) de Supabase Auth, que es lo que Supabase recomienda para los inicios de sesión anónimos.
  - *Verificación de Testing en producción (11/12/2026, rama `fix/demo-production-status`, iteración 1; solo lectura)*: `supabase db query --read-only` → migración `20261210120000_demo_mode` aplicada; `cron.job` `purge-expired-demo-users` con `17 * * * *`, usuario `postgres` y activa, con 1 ejecución `succeeded` en `cron.job_run_details`; `create_demo_data()` y `private.purge_expired_demo_users()` con `SECURITY DEFINER`, `search_path` vacío y propietario `postgres`; `EXECUTE` en `create_demo_data` solo para `authenticated` (ni `anon` ni `service_role`) y en `purge_expired_demo_users` solo para `postgres`; 1 usuario, 0 anónimos, 10 categorías, 9 suscripciones y 33 pagos. `supabase config diff` (de solo lectura, con una configuración mínima temporal) → `enable_anonymous_sign_ins = true` y `rate_limit.anonymous_users = 30` en remoto. **No verificado**: el flujo «Probar demo» en producción (el código aún no está desplegado; Testing no crea usuarios anónimos en producción) ni el borrado real de un usuario demo caducado.
- **Volumen**: cada usuario demo ocupa unas 10 categorías, 9 suscripciones y unos 33 pagos (según el día) durante un máximo de ~25 h (la tarea es horaria). Con el límite de 30/h, como mucho unas 750 cuentas a la vez; asumible en los 500 MB del plan Free.
- **Datos de ejemplo visibles solo para su dueño**: los usuarios demo pueden escribir lo que quieran en sus propios datos (mismas validaciones que una cuenta registrada); nadie más los ve.
- **Limpieza en local**: las suites borran en el Supabase local todos los usuarios anónimos sin email (`ANONYMOUS_USERS_CONDITION`), con las mismas salvaguardas que las cuentas de prueba; nunca se ejecuta contra producción.
