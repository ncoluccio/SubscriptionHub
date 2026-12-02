# Directrices de pruebas — SubscriptionHub

Documento mantenido por el agente **Testing**. **Develop debe cumplirlo**: una entrega que no lo respete es `FAIL`.

## 1. Niveles de prueba

| Nivel | Herramienta | Ubicación | Qué cubre |
|---|---|---|---|
| Estático | ESLint, `tsc --noEmit`, Prettier (`npm run format:check`) | — | Errores de tipos, estilo y formato |
| Unitario | Vitest (`npm run test`; cobertura con `npm run test:coverage`) | `tests/unit/` | `src/lib/domain/*`, esquemas Zod, utilidades |
| Integración | Vitest (`npm run test:integration`) | `tests/integration/` | RLS y restricciones de BD contra el Supabase local de pruebas (ver §1.1), con clientes de usuarios reales |
| Base de datos | pgTAP (`npm run test:db` = `supabase test db`) | `supabase/tests/database/` | Catálogo (RLS, políticas, privilegios, índices) y comprobaciones que requieren privilegios (borrado en cascada de una cuenta), como `postgres` local en una transacción deshecha |
| E2E | Playwright | `tests/e2e/` | Flujos de usuario en navegador |
| Modo dev | Playwright (`npm run test:dev`, `playwright.dev.config.ts`) | `tests/dev/` | Que `next dev` no registre errores ni insights de Next.js (validación «Instant» de Cache Components, `blocking-prerender-dynamic`…) en ninguna ruta, con y sin sesión, en navegación directa y cliente (issue #9) |
| Build | `next build` | — | Que la app compila para producción |

### 1.1 Entorno de pruebas con base de datos

- Es **obligatorio** un entorno Supabase independiente y aislado para cualquier prueba que interactúe con la BD. Desde la etapa 2 es **Supabase local (CLI + Docker)**, en local y en CI (`npx supabase start`; `npx supabase db reset` para partir de cero). Un proyecto remoto exclusivo de pruebas solo se admite declarado en `SUPABASE_TEST_PROJECT_REF`. **Prohibido ejecutar pruebas automatizadas contra la BD de producción.**
- Desarrollo usa `.env.local` (plantilla `.env.example`); las pruebas usan `.env.test.local` (plantilla `.env.test.example`, con `API_URL` y `PUBLISHABLE_KEY` de `npx supabase status -o env`). `npm run test:integration` y `npm run test:e2e` cargan explícitamente `.env.test.local` y nunca `.env.local`; en CI el workflow genera `.env.test.local` desde el Supabase local del runner, sin imprimir claves.
- La guardia `resolveSupabaseTestEnv` (`tests/helpers/test-env.ts`) combina `assertSupabaseTestEnv` (aborta si faltan variables, si `SUPABASE_ENV` no es `test`, si la URL no es válida, si `SUPABASE_PRODUCTION_PROJECT_REF` no es interpretable —ref o URL `https://<ref>.supabase.co`— o si la URL coincide con ella) y `assertAllowedSupabaseTestTarget` (solo acepta Supabase local o un proyecto remoto cuya ref esté en `SUPABASE_TEST_PROJECT_REF`). Detalle en `ARCHITECTURE.md` §7 y §8.
- Nunca se usa `service_role` ni la `SECRET_KEY` local: ni en tests, ni en scripts, ni en CI. Las aserciones de seguridad se hacen con clientes de usuarios reales (clave publicable + `signUp`, confirmación con el enlace real del correo y `signInWithPassword`) y un cliente anónimo; lo que requiere privilegios (p. ej. borrar una cuenta de `auth.users`) se verifica con pgTAP como `postgres` local.
- El servidor que arranca Playwright usa `NODE_ENV=test`, por lo que Next.js no carga `.env.local` (`tests/unit/playwright-config.test.ts` verifica que el `webServer` usa `NODE_ENV=test`, y `tests/unit/next-env-loading.test.ts` fija el comportamiento de `@next/env`, declarada en `devDependencies` con la misma versión que `next`, que con ese valor no carga `.env.local`).
- Sin `.env.test.local` (ni variables en el entorno), `npm run test:integration` falla con un mensaje claro; nunca devuelve un éxito simulado.
- **Confirmación de correo y Mailpit (etapa 3)**: el Supabase local tiene la confirmación de correo **activada** (igual que producción) y entrega los correos en Mailpit (`http://127.0.0.1:54324`, incluido en `npx supabase start`; sin servicios externos). `tests/helpers/mailpit.ts` busca el correo de cada cuenta (sondeo con plazo máximo, sin esperas fijas), extrae el enlace `/auth/confirm?token_hash=…&type=…` y borra el mensaje. `createTestUser` (integración) y `createConfirmedAccount` (E2E) registran la cuenta, la confirman con ese enlace (`verifyOtp`, el mismo flujo que `/auth/confirm`) e inician sesión. La URL de Mailpit sale de `MAILPIT_URL` (por defecto la local) y solo se acepta loopback. Por eso las suites de integración y E2E necesitan el Mailpit local: en CI ambos jobs lo arrancan (no se excluye con `-x`).
- **Limpieza de las cuentas de prueba**: los tests (integración y E2E) crean sus usuarios con el patrón de email exclusivo de la suite `shub-it-<etiqueta>+<marca>@example.test` (`buildTestUserEmail`; los E2E usan etiquetas `e2e-…`). El `globalSetup`/`globalTeardown` de Playwright (`tests/e2e/global-setup.ts`, `global-teardown.ts`) aplica la misma limpieza, con las mismas salvaguardas, al inicio y al final de `npm run test:e2e`. Como borrar una cuenta de `auth.users` exige privilegios que los tests no tienen (ni `service_role` ni funciones `SECURITY DEFINER`), el `globalSetup` de `vitest.integration.config.mts` (`tests/integration/global-setup.ts`) las borra **al inicio** (huérfanas de ejecuciones interrumpidas) **y al final**, solo si la guardia identifica el destino como **Supabase local** y ese destino es **el mismo stack local que usa la CLI**: compara `NEXT_PUBLIC_SUPABASE_URL` con el `API_URL` de `supabase status -o json` (host de loopback —`localhost`, `127.0.0.1` y `[::1]` equivalen—, mismo esquema y mismo puerto). Con un destino no local, con un stack local distinto (p. ej. otro puerto) o si `supabase status` falla o no devuelve `API_URL`, no borra nada y lo indica en la salida (`[limpieza inicio|fin] omitida: …`) sin hacer fallar la suite. De `supabase status` solo se lee `API_URL`; su salida (que incluye claves locales) se captura y nunca se imprime. El borrado usa `supabase db query` de la CLI (devDependency), que se conecta como `postgres` al stack local del proyecto: no hay cadenas de conexión ni claves en el repositorio ni en variables. Solo borra los emails que coinciden **exactamente** con el patrón que genera `buildTestUserEmail`, `^shub-it-[a-z0-9-]+\+[a-z0-9-]+@example\.test$` (expresión regular anclada, la misma en `isSuiteTestUserEmail` y en el SQL constante, sin LIKE), distinguiendo mayúsculas (la suite solo genera minúsculas y Supabase Auth guarda los emails en minúsculas); nunca las cuentas del seed (`ana@`, `bruno@`, además excluidas explícitamente) ni otras (p. ej. `shub-it-x@example.test`, sin `+`, no se borra); el borrado arrastra en cascada cualquier dato residual (D3). Es el mismo criterio que pgTAP (privilegios de `postgres` solo en local) y nunca se usa para aserciones. Tras cada ejecución, `auth.users` y `public` vuelven al estado del seed (2 cuentas; 8/13/13). `npx supabase db reset` también elimina cualquier cuenta residual.

## 2. Comprobaciones obligatorias por etapa

| Etapa | Git | lint | typecheck | format | unit | integración RLS | build | E2E | Otras |
|---|---|---|---|---|---|---|---|---|---|
| 0 | ✔ | — | — | — | — | — | — | — | Revisión documental (ver §6) |
| 1 | ✔ | ✔ | ✔ | ✔ | ✔ (smoke) | — | ✔ | ✔ (smoke) | CI configurada |
| 2 | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ (smoke, sin regresiones) | Revisión de migraciones y políticas; `npx supabase db reset` desde cero; `npx supabase db lint`; `npm run test:db`; tipos al día (`npm run db:types` + `git diff --exit-code src/types/database.ts`) |
| 3 | ✔ | ✔ | ✔ | ✔ | ✔ + cobertura | ✔ | ✔ | ✔ (flujos de autenticación, con Supabase local y Mailpit) | `npm run test:db`; `npx supabase db reset` con la configuración nueva; `test:integration` dos veces seguidas sin reset (reproducible y con limpieza); YAML de CI válido; búsqueda de secretos |
| 4, 6 | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ (flujos de la etapa) | — |
| 5, 7 | ✔ | ✔ | ✔ | ✔ | ✔ + cobertura | ✔ | ✔ | ✔ (flujos de la etapa) | — |
| 8 | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ (responsive y tema) | Revisión de accesibilidad |
| 9 | ✔ | ✔ | ✔ | ✔ | ✔ + cobertura | ✔ | ✔ | ✔ (suite completa) | `npm audit`, búsqueda de secretos |
| 10 | ✔ | — | — | — | — | — | ✔ (Vercel) | ✔ (smoke contra producción) | URL pública accesible |
| 11 | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | Documentación de entrega |

Correspondencia con comandos: Git = verificaciones de §2.1; format = `npm run format:check` (Prettier; existe desde la etapa 1 junto a `npm run format`); unit = `npm run test`; cobertura = `npm run test:coverage` (umbral 90 % de líneas en `src/lib/domain/` y, desde la etapa 3, en los módulos puros de autenticación `src/features/auth/schemas.ts`, `routes.ts`, `errors.ts` y `src/lib/site-url.ts`); integración RLS = `npm run test:integration` (desde la etapa 2, junto con `npm run test:db`); E2E = `npm run test:e2e`. Desde la corrección del issue #9 (etapa 3), toda etapa con E2E ejecuta también `npm run test:dev` (comprobación del modo dev, §3 «Modo dev») con los mismos requisitos (Supabase local con Mailpit); en CI corre en el job `e2e`.

Si una comprobación obligatoria no puede ejecutarse (p. ej. faltan credenciales del proyecto de pruebas), el resultado es `NO EJECUTADO` y el veredicto es `FAIL`, salvo que el brief del Orchestrator la excluya expresamente indicando el motivo.

### 2.1 Verificaciones Git (todas las etapas)

Estrategia de ramas en `CLAUDE.md` («Estrategia de ramas»). Testing revisa la misma rama en la que trabajó Develop y ejecuta, registrando la salida real:

| Verificación | Comando | Resultado esperado |
|---|---|---|
| Rama correcta | `git branch --show-current` | Coincide con el campo `Rama:` del brief (`feature/<NN>-<slug>` o `fix/<slug>`); nunca `main` ni `develop` |
| Árbol de trabajo | `git status` | Solo cambios coherentes con el handoff de Develop y con los tests/informes de Testing |
| Commits de la rama | `git log --oneline develop..HEAD` | Solo commits de la rama, en formato Conventional Commits |
| Diff respecto a develop | `git diff develop...HEAD --stat` y `git diff --stat` | Ningún archivo fuera del alcance del brief |
| Sin secretos rastreados | `git ls-files \| grep -E '(^\|/)\.env'` | Solo `.env.example` y `.env.test.example` (plantillas sin valores reales); ningún `.env.local`, `.env.test.local` ni otro `.env*` |
| Sin secretos en el diff | Revisión de `git diff` y `git diff develop...HEAD` | Sin claves, tokens, `service_role` ni URLs privadas |
| Sin cambios en `main` | `git rev-parse main` y `git diff develop main --stat` | `git rev-parse main` coincide con el commit de `main` indicado en el brief (nada se ha commiteado ni integrado en `main` durante la tarea) y `git diff develop main` está vacío o solo contiene lo que el brief indique. (`git log develop..main` no sirve: tras un merge autorizado `--no-ff` a `main` siempre muestra ese commit de merge aunque `main` no haya cambiado) |

Cualquier incumplimiento es un hallazgo `bloqueante`. Testing no crea ni cambia de rama, no commitea, no hace merge, rebase ni push.

### 2.2 Quality Gates

Una rama solo se integra en `develop` (por el Orchestrator, mediante un PR de GitHub ligado a su issue, con la CI en verde y merge commit) cuando: (1) Testing ha emitido `PASS` en la última iteración de cada tarea de la rama; (2) las comprobaciones de la tabla de §2 para la etapa (Git, `lint`, `typecheck`, `format:check`, `test`, `test:coverage`, `test:integration`, `test:e2e`, `build`, según aplique) se han ejecutado en esa rama con resultado real en verde; (3) el Orchestrator ha verificado que el diff de Testing solo toca rutas permitidas, y (4) que no hay secretos ni `.env.local` en el diff. La integración en `main` requiere además autorización explícita del usuario.

## 3. Pruebas obligatorias

### Unitarias (dominio) — cobertura ≥ 90 % de líneas en `src/lib/domain/` (`npm run test:coverage`)
- Coste anual y equivalente mensual para las 4 periodicidades (RN-01), incluyendo importes no divisibles. Valores esperados obligatorios (RN-04):
  - 10,00 € trimestral → coste anual 4.000 céntimos (40,00 €); equivalente mensual mostrado 3,33 €.
  - Tres suscripciones activas de 10,00 € trimestral → gasto anual 12.000 céntimos (120,00 €); gasto mensual 10,00 € (no 9,99 €).
  - 10,00 € semestral → 2.000 céntimos/año; mensual mostrado 1,67 € (166,66… redondeado half-up).
- Gasto mensual y anual: solo `active` suma; `paused` y `cancelled` no (RN-02, RN-03); el mensual se obtiene dividiendo el anual total entre 12, no sumando mensuales redondeados (RN-04).
- Próxima renovación: inicio futuro (= fecha de inicio), inicio hoy (= hoy), inicio pasado, fin de mes (31 → 28/29/30), año bisiesto (inicio mensual 31 ene 2028 → 29 feb 2028 → 31 mar 2028), cambio de año, las 4 periodicidades (RN-05, RN-06); `paused`/`cancelled` → sin próxima renovación (RN-07).
- Próximas renovaciones en 30 días: límites 0 y 30 incluidos, 31 excluido, excluye pausadas/canceladas (RF-05.4, RN-07).
- Dinero: conversión a céntimos, redondeo, formato `es-ES` EUR.
- `todayInMadrid` con reloj simulado cerca de medianoche UTC (RN-08).

### Unitarias (esquemas Zod)
- Categoría: nombre vacío, solo espacios, 51 caracteres, color inválido, color hex válido pero fuera de la paleta (RF-02.6).
- Suscripción: importe 0, negativo, 3 decimales, > 99.999,99; periodicidad/estado inválidos; nombre > 100; descripción > 500; sitio web no http/https o > 2048; fecha inválida.
- Pago: fecha futura, importe ≤ 0, nota > 500.
- Mensajes de error en español.

### Integración (RLS y restricciones) — Supabase local de pruebas (§1.1), dos usuarios autenticados + cliente anónimo (`npm run test:integration`)
Reglas: clientes con los permisos reales (clave publicable, sin clientes administrativos ni mocks de la BD); tras cada operación se relee el estado con el cliente propietario (no basta con el código de error ni con `data` vacío); usuarios con email único por ejecución; tests independientes del orden y del seed; limpieza de los datos creados con los propios clientes (pagos → suscripciones → categorías) y de las cuentas de prueba con el `globalSetup` de la suite (solo en el Supabase local que usa la CLI y solo emails con el patrón exacto de la suite, §1.1); los usuarios se crean siempre con `createTestUser` para que su email siga el patrón de la suite.

Integridad:
- Categorías: creación válida (`user_id` desde la sesión); duplicado del mismo usuario (mayúsculas distintas) rechazado; mismo nombre en usuarios diferentes permitido; color inválido rechazado; nombre vacío, solo espacios o de 51 caracteres rechazado.
- Suscripciones: creación válida (valores por defecto EUR y `active`); importe 0, negativo y > 99.999,99 rechazados; moneda distinta de EUR rechazada; estado y periodicidad inexistentes rechazados (incluido `annual`); nombre, descripción y sitio web fuera de límites rechazados; `status`/`cancelled_at` incoherentes rechazados (RN-09); `billing_anchor_day`/`next_billing_date` incoherentes rechazados y casos de fin de mes y bisiesto aceptados (D5); categoría inexistente rechazada.
- Categoría en uso: eliminarla se rechaza y la categoría y la suscripción siguen intactas; tras pasar la suscripción a "Sin categoría" sí se puede eliminar (D2).
- Pagos: creación válida; pago duplicado de la misma renovación rechazado; importe ≤ 0 rechazado; suscripción inexistente rechazada; el importe histórico se conserva al cambiar el precio de la suscripción.
- Eliminación de suscripciones: con pagos se rechaza y se conservan suscripción y pagos; tras eliminar sus pagos, o sin pagos, sí se puede (D3).
- `updated_at`: cambia en cada modificación de categorías y suscripciones, `created_at` no cambia y se ignora el valor enviado por el cliente.

Seguridad (RN-12, D9):
- Cada usuario accede a sus propios registros (leer, modificar, eliminar).
- B no puede consultar (por id ni por `user_id`), modificar ni eliminar categorías, suscripciones ni pagos de A; el estado de A no cambia.
- B no puede crear registros con el `user_id` de A.
- Nadie puede transferir la propiedad de un registro (`update` de `user_id`).
- B no puede asociar una suscripción (nueva o existente) a una categoría de A.
- B no puede leer los pagos de una suscripción de A ni registrar o mover pagos a ella.
- Sin sesión (anon) no se puede leer, crear, modificar ni eliminar nada (`42501`).

### Base de datos (pgTAP) — `npm run test:db`
- RLS y FORCE RLS en las 3 tablas; una política por operación, solo para `authenticated`, con `using`/`with check`; sin privilegios para `anon`, `service_role` ni `PUBLIC`; sin `SECURITY DEFINER`; `set_updated_at` con `search_path` fijado; índices y enums del modelo.
- Borrar una cuenta de `auth.users` con categorías, suscripciones y pagos funciona en cascada; borrar una categoría usada o una suscripción con pagos falla (`23503`).

### E2E (Playwright) — flujos críticos
- Registro → dashboard vacío; logout; login; acceso a ruta protegida sin sesión redirige a `/login`.
- CRUD de categoría.
- CRUD de suscripción y cambio de estado; el dashboard refleja los totales esperados.
- Registrar y eliminar un pago; aparece en historial de la suscripción y global.
- Búsqueda y filtros (incluido que persisten en la URL).
- Responsive (viewport móvil 375 px) y cambio de tema en las pantallas principales (etapa 8).
- Smoke contra producción (etapa 10): carga `/login`, registro e inicio de sesión de un usuario de prueba.

Cada E2E crea su propio usuario con email único del patrón de la suite (`shub-it-e2e-<etiqueta>+<timestamp>-<aleatorio>@example.test`, `tests/e2e/helpers/auth.ts`) para no depender de estado previo; la limpieza de §1.1 lo borra. Las páginas conservadas por `<Activity>` (Cache Components) siguen en el DOM ocultas: los selectores por etiqueta o texto se filtran con `.filter({ visible: true })` y los mensajes de estado se buscan dentro de `getByRole("main")` (Next añade su propio `role="alert"` para anunciar rutas). El informe HTML de Playwright (artefacto de CI) incluye el texto de `fill`, `keyboard.type` y `page.goto`: las contraseñas se escriben con `fillSecret` y los enlaces de correo con `token_hash` se abren con `openEmailLink` (`tests/e2e/helpers/auth.ts`), para que no aparezcan en él.

### Autenticación (etapa 3)

Unitarias (`tests/unit/auth-schemas.test.ts`, `auth-routes.test.ts`, `auth-errors.test.ts`, `site-url.test.ts`, `mailpit-helper.test.ts`; cobertura ≥ 90 % de los módulos puros de autenticación):
- Esquemas Zod de login, registro, solicitud de recuperación y cambio de contraseña: email obligatorio, válido, ≤ 254 y normalizado (recortado y en minúsculas); contraseña obligatoria, 8–72 (el login solo exige que no esté vacía); confirmación obligatoria y coincidente; campos ajenos ignorados; mensajes en español.
- Destinos de redirección (`parseSafeRedirectPath`): solo rutas privadas de la lista blanca; rechazo de URLs absolutas, `//`, `/\`, esquemas, codificaciones, `..`, query, fragmento, espacios y control. Comprobación de origen del cierre de sesión (`isSameOriginRequest`).
- Traducción segura de errores (`getAuthErrorMessage`): mensaje genérico sin enumeración de cuentas, límites de envío, enlaces caducados; nunca el texto interno del error. Avisos de la URL solo con códigos conocidos.

Integración (`tests/integration/auth.test.ts`, Supabase local con Mailpit, sin mocks de Supabase Auth): registro real sin sesión y correo de confirmación con enlace `token_hash`; usuario no confirmado no puede iniciar sesión; confirmación con el enlace real (y no reutilizable); login válido; credenciales incorrectas y email inexistente con el mismo código; identidad con `getUser()` y `getClaims()`; token manipulado rechazado; renovación con `refreshSession` y con `@supabase/ssr` sobre cookies con el access token caducado; sesión no renovable que no autentica y borra las cookies; logout que revoca access y refresh token; recuperación y cambio de contraseña con el correo de Mailpit (enlace de un solo uso); acceso a datos propios, imposibilidad de acceder a datos ajenos y rechazo sin autenticación. Además, todas las suites de la etapa 2 confirman sus cuentas con el flujo real (`createTestUser`).

E2E (`tests/e2e/auth-*.spec.ts`): login (pantalla, obligatorios, credenciales incorrectas, válidas → dashboard, mostrar/ocultar contraseña, teclado, sin envíos duplicados); registro (formulario, contraseñas distintas, registro válido, login rechazado antes de confirmar, confirmación con el enlace de Mailpit, enlace reutilizado); protección (anónimo → `/login`, `/` según sesión, `next` interno conservado, páginas privadas con sesión, `/login` y `/register` con sesión → `/dashboard`, `next` maliciosos rechazados, `Cache-Control` privado); sesión (persistencia al recargar, nada en `localStorage`, logout → `/login` sin cookie y sin contenido privado con "atrás", menú de usuario, cookies borradas o manipuladas → `/login`); recuperación (solicitud neutra, enlace inválido, cambio real con el enlace de Mailpit y de un solo uso); responsive a 375 px (login, registro y menú móvil accesible del dashboard).

### Modo dev (`npm run test:dev`, issue #9)

Los insights de Next.js en desarrollo (overlay «Error Type: Instant», `blocking-prerender-dynamic` y otros enlazados a `nextjs.org/docs/messages/`) no aparecen en el build de producción de los E2E. `tests/dev/dev-validation.spec.ts` arranca `next dev` (`playwright.dev.config.ts`: puerto 3100 o `DEV_CHECK_PORT`, `NODE_ENV=test` sin `.env.local`, directorio de compilación propio `.next/dev-check` para poder convivir con un `npm run dev` en marcha) y recorre:
- Sin sesión: `/login`, `/register`, `/forgot-password`, `/reset-password`, `/` y las rutas privadas (redirección a `/login`), más una navegación cliente entre pantallas públicas.
- Con sesión (cuenta de la suite confirmada con Mailpit): login, navegación cliente por la barra lateral entre todas las rutas privadas en ambos sentidos, carga directa de cada una, `/`, `/login` y `/register` (→ `/dashboard`), `/reset-password` y cierre de sesión.

Falla si la consola del navegador recibe un `console.error`, un error no capturado o un insight de Next.js, o si el log de `next dev` (`test-logs/dev-server.log`, revisado en el `globalTeardown` cuando deja de crecer) contiene errores o insights (`findDevServerErrors`, `tests/dev/helpers/dev-log.ts`; tests en `tests/unit/dev-check.test.ts`). Un worker y sin reintentos. Toda ruta nueva (pública o privada) se añade a esta spec. Red rápida sin servidor: `tests/unit/testing-instant-private-pages.test.ts` exige `export const instant = false` en toda página o layout de `(app)` que haga `await requireUser(...)` (regla 14 de §4).

## 4. Reglas para Develop

1. Todo cambio en `src/lib/domain/` o en un esquema Zod incluye sus tests unitarios.
2. Ejecutar antes de entregar: `npm run lint`, `npm run typecheck`, `npm run format:check`, `npm run test`, `npm run build`, y además los comandos que §2 exija para la etapa (`test:coverage`, `test:integration`, `test:e2e`), y reportar la salida real. `npm run test` no depende de red ni credenciales; las pruebas que las necesitan van en `test:integration`/`test:e2e`.
3. Sin `any`, `@ts-ignore`, `eslint-disable` ni `.skip`/`.only` en tests sin justificación aceptada por el Orchestrator.
4. Validación Zod en servidor en todas las Server Actions; nunca aceptar `user_id` del cliente.
5. RLS activado en toda tabla nueva, con políticas para las 4 operaciones.
6. Elementos interactivos con nombre accesible (label, `aria-label`) para que los tests usen `getByRole`/`getByLabel`.
7. Textos visibles en español; importes con `formatEUR`; fechas con el formateador de `dates.ts`.
8. No modificar ni borrar tests de Testing; discrepancias, al handoff.
9. Sin secretos en el código; variables nuevas en `.env.example` (desarrollo) o `.env.test.example` (pruebas), con valor vacío.
10. Los tests no dependen del orden de ejecución, de la fecha real (usar reloj simulado) ni de datos preexistentes.
11. Trabajar solo en la rama indicada en el brief (comprobarlo con `git branch --show-current`), nunca en `main` ni `develop`; no crear ni cambiar ramas, no commitear, no hacer merge, rebase, push ni force push; no versionar secretos ni `.env.local`.
12. Las pruebas con BD solo se ejecutan contra el entorno de pruebas aislado (§1.1), cargando `.env.test.local` y pasando por la guardia `resolveSupabaseTestEnv`; nunca contra producción ni con `.env.local`.
13. Toda migración nueva va acompañada de `npx supabase db reset` sin errores, `npm run db:types` (tipos versionados al día) y, si cambia el modelo o la seguridad, de sus tests de integración y pgTAP.
14. Toda página o layout que lea la sesión u otros datos de la petición (`cookies()`, `connection()`, `requireUser()`) fuera de `<Suspense>` declara `export const instant = false` (ARCHITECTURE §4.5) y `npm run test:dev` pasa sin errores ni insights de Next.js; las rutas nuevas se añaden a `tests/dev/dev-validation.spec.ts`.

## 5. Convenciones de tests

- Nombres descriptivos en español: `it('excluye las suscripciones pausadas del gasto mensual')`.
- Patrón Arrange-Act-Assert; un comportamiento por test.
- Playwright: selectores por rol/label/texto; `data-testid` solo como último recurso.
- Tests de regresión: nombrar con el ID del hallazgo (`// Regresión H3 etapa 5`).

## 6. Revisión documental (etapa 0)

- Existen todos los archivos exigidos por la etapa.
- Las definiciones de agentes tienen frontmatter válido (`name`, `description`, `tools`).
- Coherencia entre documentos: mismas etapas, mismas reglas de negocio, mismo modelo de datos, mismos comandos.
- Testing tiene prohibido modificar código de aplicación; Develop está obligado a cumplir este documento; el límite de 5 iteraciones está definido.
- `.gitignore` excluye `.env*` salvo `.env.example`; `.env.example` no contiene valores reales.
- No existe código de aplicación ni inicialización de Next.js.
- La estrategia de ramas (`CLAUDE.md`) y los Quality Gates (§2.2) están documentados de forma coherente en `CLAUDE.md`, los agentes, `AGENT_WORKFLOW.md`, `ROADMAP.md` y `README.md`.

## 7. Clasificación de hallazgos

| Severidad | Criterio | Bloquea |
|---|---|---|
| bloqueante | Falla una comprobación obligatoria, fuga de datos/secretos, funcionalidad del criterio no funciona | Sí |
| mayor | Regla de negocio incorrecta, caso límite roto, falta test obligatorio, incumplimiento de estas directrices | Sí |
| menor | Estilo, texto, mejora no requerida | No |
