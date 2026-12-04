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
- **Confirmación de correo y Mailpit (etapa 3)**: el Supabase local tiene la confirmación de correo **activada** (igual que producción) y entrega los correos en Mailpit (`http://127.0.0.1:54324`, incluido en `npx supabase start`; sin servicios externos). `tests/helpers/mailpit.ts` busca el correo de cada cuenta (sondeo con plazo máximo, sin esperas fijas), extrae el enlace `/auth/confirm?token_hash=…&type=…` y borra el mensaje. Los E2E abren ese enlace contra el servidor de la suite (`rebaseAuthLink`: misma ruta y query, origen de `E2E_BASE_URL`), porque el correo usa la Site URL de Supabase (`http://localhost:3000`) y, con los E2E en otro puerto, la confirmación acabaría en el `npm run dev` del puerto 3000 (con `.env.local`) o fallaría si no hay nada escuchando. `createTestUser` (integración) y `createConfirmedAccount` (E2E) registran la cuenta, la confirman con ese enlace (`verifyOtp`, el mismo flujo que `/auth/confirm`) e inician sesión. La URL de Mailpit sale de `MAILPIT_URL` (por defecto la local) y solo se acepta loopback. Por eso las suites de integración y E2E necesitan el Mailpit local: en CI ambos jobs lo arrancan (no se excluye con `-x`).
- **Limpieza de las cuentas de prueba**: los tests (integración y E2E) crean sus usuarios con el patrón de email exclusivo de la suite `shub-it-<etiqueta>+<marca>@example.test` (`buildTestUserEmail`; los E2E usan etiquetas `e2e-…`). El `globalSetup`/`globalTeardown` de Playwright (`tests/e2e/global-setup.ts`, `global-teardown.ts`) aplica la misma limpieza, con las mismas salvaguardas, al inicio y al final de `npm run test:e2e`. Como borrar una cuenta de `auth.users` exige privilegios que los tests no tienen (ni `service_role` ni funciones `SECURITY DEFINER`), el `globalSetup` de `vitest.integration.config.mts` (`tests/integration/global-setup.ts`) las borra **al inicio** (huérfanas de ejecuciones interrumpidas) **y al final**, solo si la guardia identifica el destino como **Supabase local** y ese destino es **el mismo stack local que usa la CLI**: compara `NEXT_PUBLIC_SUPABASE_URL` con el `API_URL` de `supabase status -o json` (host de loopback —`localhost`, `127.0.0.1` y `[::1]` equivalen—, mismo esquema y mismo puerto). Con un destino no local, con un stack local distinto (p. ej. otro puerto) o si `supabase status` falla o no devuelve `API_URL`, no borra nada y lo indica en la salida (`[limpieza inicio|fin] omitida: …`) sin hacer fallar la suite. De `supabase status` solo se lee `API_URL`; su salida (que incluye claves locales) se captura y nunca se imprime. El borrado usa `supabase db query` de la CLI (devDependency), que se conecta como `postgres` al stack local del proyecto: no hay cadenas de conexión ni claves en el repositorio ni en variables. Solo borra los emails que coinciden **exactamente** con el patrón que genera `buildTestUserEmail`, `^shub-it-[a-z0-9-]+\+[a-z0-9-]+@example\.test$` (expresión regular anclada, la misma en `isSuiteTestUserEmail` y en el SQL constante, sin LIKE), distinguiendo mayúsculas (la suite solo genera minúsculas y Supabase Auth guarda los emails en minúsculas); nunca las cuentas del seed (`ana@`, `bruno@`, además excluidas explícitamente) ni otras (p. ej. `shub-it-x@example.test`, sin `+`, no se borra); el borrado arrastra en cascada cualquier dato residual (D3). Desde la etapa 6 (D18) los pagos no se pueden borrar con los clientes de los tests: la limpieza de cada test (`deleteDeletableUserData`/`deleteAllUserData`) borra solo las suscripciones sin pagos y las categorías sin uso, y el resto (pagos, sus suscripciones y categorías) lo borra en cascada esta limpieza de cuentas. Es el mismo criterio que pgTAP (privilegios de `postgres` solo en local) y nunca se usa para aserciones. Tras cada ejecución, `auth.users` y `public` vuelven al estado del seed (2 cuentas; categorías/suscripciones/pagos 20/13/13 desde la etapa 4, que añade las 10 categorías predeterminadas por cuenta; 8/13/13 antes). `npx supabase db reset` también elimina cualquier cuenta residual.

## 2. Comprobaciones obligatorias por etapa

| Etapa | Git | lint | typecheck | format | unit | integración RLS | build | E2E | Otras |
|---|---|---|---|---|---|---|---|---|---|
| 0 | ✔ | — | — | — | — | — | — | — | Revisión documental (ver §6) |
| 1 | ✔ | ✔ | ✔ | ✔ | ✔ (smoke) | — | ✔ | ✔ (smoke) | CI configurada |
| 2 | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ (smoke, sin regresiones) | Revisión de migraciones y políticas; `npx supabase db reset` desde cero; `npx supabase db lint`; `npm run test:db`; tipos al día (`npm run db:types` + `git diff --exit-code src/types/database.ts`) |
| 3 | ✔ | ✔ | ✔ | ✔ | ✔ + cobertura | ✔ | ✔ | ✔ (flujos de autenticación, con Supabase local y Mailpit) | `npm run test:db`; `npx supabase db reset` con la configuración nueva; `test:integration` dos veces seguidas sin reset (reproducible y con limpieza); YAML de CI válido; búsqueda de secretos |
| 4 | ✔ | ✔ | ✔ | ✔ | ✔ + cobertura | ✔ | ✔ | ✔ (categorías: listado, búsqueda, crear, editar, eliminar, seguridad, responsive y foco) | `npm run test:db`; `npx supabase db reset` desde cero; `npx supabase db lint --fail-on warning`; tipos al día; `test:integration` dos veces seguidas sin reset (conteos antes/después); `test:dev`; una sola petición para el listado con su conteo; búsqueda de secretos |
| 6 | ✔ | ✔ | ✔ | ✔ | ✔ + cobertura | ✔ | ✔ | ✔ (pagos: registro, confirmación, conflicto, doble clic, historiales, filtros, detalle, seguridad, 375 px) | `npx supabase db reset` desde cero; `npx supabase db lint --schema public --fail-on warning`; `npm run test:db` (incluida la atomicidad de la función); tipos al día; `test:dev`; concurrencia y paridad TS/SQL en `test:integration`; búsqueda de secretos |
| 5, 7 | ✔ | ✔ | ✔ | ✔ | ✔ + cobertura | ✔ | ✔ | ✔ (flujos de la etapa) | — |
| 8 | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ (responsive y tema) | Revisión de accesibilidad |
| 9 | ✔ | ✔ | ✔ | ✔ | ✔ + cobertura | ✔ | ✔ | ✔ (suite completa) | `npm audit`, búsqueda de secretos |
| 10 | ✔ | — | — | — | — | — | ✔ (Vercel) | ✔ (smoke contra producción) | URL pública accesible |
| 11 | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | Documentación de entrega |

Correspondencia con comandos: Git = verificaciones de §2.1; format = `npm run format:check` (Prettier; existe desde la etapa 1 junto a `npm run format`); unit = `npm run test`; cobertura = `npm run test:coverage` (umbral 90 % de líneas en `src/lib/domain/` y, desde la etapa 3, en los módulos puros de autenticación `src/features/auth/schemas.ts`, `routes.ts`, `errors.ts` y `src/lib/site-url.ts`; desde la etapa 4, también en `src/lib/validation.ts` y `src/features/categories/{schemas,errors,filters,colors,defaults}.ts`; desde la etapa 5, en `src/features/subscriptions/{schemas,errors,filters,status,labels}.ts`; desde la etapa 6, en `src/features/payments/{schemas,errors,filters}.ts`; desde la etapa 7, en `src/features/dashboard/{labels,model}.ts`); integración RLS = `npm run test:integration` (desde la etapa 2, junto con `npm run test:db`); E2E = `npm run test:e2e`. Desde la corrección del issue #9 (etapa 3), toda etapa con E2E ejecuta también `npm run test:dev` (comprobación del modo dev, §3 «Modo dev») con los mismos requisitos (Supabase local con Mailpit); en CI corre en el job `e2e`.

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
- Próxima renovación: inicio futuro, inicio hoy e inicio pasado (desde la etapa 5 siempre posterior al inicio, n ≥ 1: la primera es inicio + 1 periodo), fin de mes (31 → 28/29/30), año bisiesto (inicio mensual 31 ene 2028 → 29 feb 2028 → 31 mar 2028), cambio de año, las 4 periodicidades (RN-05, RN-06); `paused`/`cancelled` → sin próxima renovación (RN-07).
- Próximas renovaciones en 30 días: límites 0 y 30 incluidos, 31 excluido, excluye pausadas/canceladas (RF-05.4, RN-07).
- Dinero: conversión a céntimos, redondeo, formato `es-ES` EUR.
- `todayInMadrid` con reloj simulado cerca de medianoche UTC (RN-08).

### Unitarias (esquemas Zod)
- Categoría: nombre vacío, solo espacios, 51 caracteres, color inválido; desde la etapa 4 (RF-02.6), hex personalizado válido aceptado y normalizado y gris reservado `#94a3b8` rechazado (detalle en «Categorías (etapa 4)»).
- Suscripción: importe 0, negativo, 3 decimales, > 99.999,99; periodicidad/estado inválidos; nombre > 100; descripción > 500; sitio web no http/https o > 2048; fecha inválida.
- Pago: fecha futura, importe ≤ 0, nota > 500.
- Mensajes de error en español.

### Integración (RLS y restricciones) — Supabase local de pruebas (§1.1), dos usuarios autenticados + cliente anónimo (`npm run test:integration`)
Reglas: clientes con los permisos reales (clave publicable, sin clientes administrativos ni mocks de la BD); tras cada operación se relee el estado con el cliente propietario (no basta con el código de error ni con `data` vacío); usuarios con email único por ejecución; tests independientes del orden y del seed; limpieza de los datos creados con los propios clientes (suscripciones sin pagos → categorías sin uso; desde la etapa 6 los pagos no se borran, §1.1) y de las cuentas de prueba con el `globalSetup` de la suite (solo en el Supabase local que usa la CLI y solo emails con el patrón exacto de la suite, §1.1); los usuarios se crean siempre con `createTestUser` para que su email siga el patrón de la suite.

Integridad:
- Categorías: creación válida (`user_id` desde la sesión); duplicado del mismo usuario (mayúsculas distintas) rechazado; mismo nombre en usuarios diferentes permitido; color inválido rechazado; nombre vacío, solo espacios o de 51 caracteres rechazado.
- Suscripciones: creación válida (valores por defecto EUR y `active`); importe 0, negativo y > 99.999,99 rechazados; moneda distinta de EUR rechazada; estado y periodicidad inexistentes rechazados (incluido `annual`); nombre, descripción y sitio web fuera de límites rechazados; `status`/`cancelled_at` incoherentes rechazados (RN-09); `billing_anchor_day`/`next_billing_date` incoherentes rechazados y casos de fin de mes y bisiesto aceptados (D5); categoría inexistente rechazada.
- Categoría en uso: eliminarla se rechaza y la categoría y la suscripción siguen intactas; tras pasar la suscripción a "Sin categoría" sí se puede eliminar (D2).
- Pagos: creación válida; pago duplicado de la misma renovación rechazado; importe ≤ 0 rechazado; suscripción inexistente rechazada; el importe histórico se conserva al cambiar el precio de la suscripción. Desde la etapa 6, todo a través de `register_subscription_payment` (`callRegisterPayment`/`insertPayment` en `tests/integration/helpers/supabase.ts`); los errores de la función se comprueban con `expectRpcError` (`P0001` + código estable).
- Eliminación de suscripciones: con pagos se rechaza y se conservan suscripción y pagos; sin pagos sí se puede (D3). Desde la etapa 6 (D18) los pagos no se pueden eliminar (`42501`), así que una suscripción con pagos solo se puede cancelar.
- `updated_at`: cambia en cada modificación de categorías y suscripciones y `created_at` no cambia; desde las etapas 4–5 (privilegios de columna) enviar `created_at` o `updated_at` se rechaza con `42501` sin cambios.

Seguridad (RN-12, D9):
- Cada usuario accede a sus propios registros (leer, modificar, eliminar).
- B no puede consultar (por id ni por `user_id`), modificar ni eliminar categorías, suscripciones ni pagos de A; el estado de A no cambia.
- B no puede crear registros con el `user_id` de A.
- Nadie puede transferir la propiedad de un registro (`update` de `user_id`).
- B no puede asociar una suscripción (nueva o existente) a una categoría de A.
- B no puede leer los pagos de una suscripción de A ni registrar o mover pagos a ella.
- Sin sesión (anon) no se puede leer, crear, modificar ni eliminar nada (`42501`).

### Base de datos (pgTAP) — `npm run test:db`
- RLS y FORCE RLS en las 3 tablas; una política por operación, solo para `authenticated`, con `using`/`with check`; sin privilegios (de tabla ni de columna) para `anon`, `service_role` ni `PUBLIC`; en `categories`, `authenticated` no tiene `INSERT` ni `UPDATE` de tabla: solo `INSERT` de `user_id`, `name` y `color` (H4, issue #12) y `UPDATE` de `name` y `color` (privilegios de columna, H3 etapa 4); el mismo patrón se exige a `subscriptions` (aplicado en la etapa 5, `subscriptions_privileges.test.sql`) y, en la etapa 6, en `payments` `authenticated` solo tiene `SELECT` (D18; ARCHITECTURE §3, §10.6, §11.7, §12.9); funciones `SECURITY DEFINER`: desde la etapa 4 `private.handle_new_user_default_categories` (D16: `search_path` vacío, propietario `postgres`, sin `EXECUTE` para `PUBLIC`, `anon`, `authenticated` ni `service_role` y sin `USAGE` del esquema `private` para ellos) y, desde la etapa 6, `public.register_subscription_payment` (D17: `search_path` vacío, propietario `postgres`, `EXECUTE` solo para `authenticated`), ninguna más; toda función `SECURITY DEFINER` nueva exige su test de propiedades, privilegios y comportamiento; `set_updated_at` con `search_path` fijado; índices y enums del modelo.
- Categorías predeterminadas (D16): trigger `after insert` (no `update`) en `auth.users`; una cuenta nueva recibe las 10 con su color; reejecutar la inicialización no duplica (tampoco con un nombre que solo difiere en mayúsculas); una eliminada no se recrea al actualizar la cuenta; cada cuenta tiene sus propias filas.
- Borrar una cuenta de `auth.users` con categorías, suscripciones y pagos funciona en cascada; borrar una categoría usada o una suscripción con pagos falla (`23503`).

### E2E (Playwright) — flujos críticos
- Registro → dashboard vacío; logout; login; acceso a ruta protegida sin sesión redirige a `/login`.
- CRUD de categoría.
- CRUD de suscripción y cambio de estado; el dashboard refleja los totales esperados.
- Registrar un pago (desde la etapa 6 no se eliminan, D18); aparece en historial de la suscripción y global.
- Búsqueda y filtros (incluido que persisten en la URL).
- Responsive (viewport móvil 375 px) y cambio de tema en las pantallas principales (etapa 8).
- Smoke contra producción (etapa 10): carga `/login`, registro e inicio de sesión de un usuario de prueba.

Cada E2E crea su propio usuario con email único del patrón de la suite (`shub-it-e2e-<etiqueta>+<timestamp>-<aleatorio>@example.test`, `tests/e2e/helpers/auth.ts`) para no depender de estado previo; la limpieza de §1.1 lo borra. Las páginas conservadas por `<Activity>` (Cache Components) siguen en el DOM ocultas: los selectores por etiqueta o texto se filtran con `.filter({ visible: true })` y los mensajes de estado se buscan dentro de `getByRole("main")` (Next añade su propio `role="alert"` para anunciar rutas). El informe HTML de Playwright (artefacto de CI) incluye el texto de `fill`, `keyboard.type` y `page.goto`: las contraseñas se escriben con `fillSecret` y los enlaces de correo con `token_hash` se abren con `openEmailLink` (`tests/e2e/helpers/auth.ts`), para que no aparezcan en él.

Contraseñas en los artefactos de Playwright (H2 etapa 4). Cuando un test falla, Playwright escribe `error-context.md` con la instantánea ARIA de la página, que incluye el valor de los campos (también los de contraseña), y lo adjunta al informe HTML que la CI publica (`playwright-report/`, `playwright-report-dev/`). Por eso, en `playwright.config.ts` y `playwright.dev.config.ts`:
- El primer reporter es `tests/e2e/helpers/redact-secrets-reporter.ts`: al terminar cada test (antes de que el informe HTML copie nada) oculta las contraseñas de los adjuntos de texto (`error-context.md`), de los mensajes de error y de la salida del test con `redactTestSecrets` (`tests/e2e/helpers/secret-redaction.ts`): el valor de todo campo cuyo nombre accesible mencione «contraseña»/«password» y cualquier contraseña generada por `e2ePassword()` (`pw-<uuid>`, con sufijos). Toda contraseña de un E2E se genera con `e2ePassword()` (o deriva de ella) y se escribe con `fillSecret`. Tests: `tests/unit/secret-redaction.test.ts`.
- Sin trazas (`trace: "off"`): guardan el DOM con el valor de los campos, los argumentos de `evaluate` y los cuerpos de las peticiones (la contraseña va en el de la Server Action de login) y no se pueden limpiar. Para depurar en local: `npx playwright test --trace on` (el informe local no se publica); nunca en la CI. Sin vídeo ni capturas (valores por defecto).

Ejecución (H1 etapa 4): en local, 2 workers por defecto (`E2E_WORKERS` para cambiarlo, `tests/e2e/helpers/workers.ts`) y sin reintentos; en la CI, 1 worker, 2 reintentos y `failOnFlakyTests`: un test que solo pasa al reintentar hace fallar el job (se ve como «flaky» en el informe). Medido en una máquina de 8 CPU con 4 workers, el login tardaba hasta 6–7 s por saturación (Supabase Auth ~0,2 s), y con 2 menos de 1 s, y la suite era más rápida (~1,2 min frente a ~2 min). La navegación tras iniciar sesión espera hasta `AUTH_NAVIGATION_TIMEOUT` (20 s, `tests/e2e/helpers/auth.ts`); el resto, el `expect.timeout` de 10 s. Nunca `waitForTimeout`: solo esperas a condiciones explícitas.

### Autenticación (etapa 3)

Unitarias (`tests/unit/auth-schemas.test.ts`, `auth-routes.test.ts`, `auth-errors.test.ts`, `site-url.test.ts`, `mailpit-helper.test.ts`; cobertura ≥ 90 % de los módulos puros de autenticación):
- Esquemas Zod de login, registro, solicitud de recuperación y cambio de contraseña: email obligatorio, válido, ≤ 254 y normalizado (recortado y en minúsculas); contraseña obligatoria, 8–72 (el login solo exige que no esté vacía); confirmación obligatoria y coincidente; campos ajenos ignorados; mensajes en español.
- Destinos de redirección (`parseSafeRedirectPath`): solo rutas privadas de la lista blanca; rechazo de URLs absolutas, `//`, `/\`, esquemas, codificaciones, `..`, query, fragmento, espacios y control. Comprobación de origen del cierre de sesión (`isSameOriginRequest`).
- Traducción segura de errores (`getAuthErrorMessage`): mensaje genérico sin enumeración de cuentas, límites de envío, enlaces caducados; nunca el texto interno del error. Un 429 neutralizado en el registro deja un aviso en el log del servidor solo con el `code` de Supabase, sin datos personales y sin texto que la revisión del log de E2E/dev tome por error (H9, issue #7). Avisos de la URL solo con códigos conocidos.

Integración (`tests/integration/auth.test.ts`, Supabase local con Mailpit, sin mocks de Supabase Auth): registro real sin sesión y correo de confirmación con enlace `token_hash`; usuario no confirmado no puede iniciar sesión; confirmación con el enlace real (y no reutilizable); login válido; credenciales incorrectas y email inexistente con el mismo código; identidad con `getUser()` y `getClaims()`; token manipulado rechazado; renovación con `refreshSession` y con `@supabase/ssr` sobre cookies con el access token caducado; sesión no renovable que no autentica y borra las cookies; logout que revoca access y refresh token; recuperación y cambio de contraseña con el correo de Mailpit (enlace de un solo uso); acceso a datos propios, imposibilidad de acceder a datos ajenos y rechazo sin autenticación. Además, todas las suites de la etapa 2 confirman sus cuentas con el flujo real (`createTestUser`).

E2E (`tests/e2e/auth-*.spec.ts`): login (pantalla, obligatorios, credenciales incorrectas, válidas → dashboard, mostrar/ocultar contraseña, teclado, sin envíos duplicados); registro (formulario, contraseñas distintas, registro válido, login rechazado antes de confirmar, confirmación con el enlace de Mailpit, enlace reutilizado); protección (anónimo → `/login`, `/` según sesión, `next` interno conservado, páginas privadas con sesión, `/login` y `/register` con sesión → `/dashboard`, `next` maliciosos rechazados, `Cache-Control` privado); sesión (persistencia al recargar, nada en `localStorage`, logout → `/login` sin cookie y sin contenido privado con "atrás", menú de usuario, cookies borradas o manipuladas → `/login`); recuperación (solicitud neutra, enlace inválido, cambio real con el enlace de Mailpit y de un solo uso); responsive a 375 px (login, registro y menú móvil accesible del dashboard).

### Categorías (etapa 4)

Unitarias (`tests/unit/category-schemas.test.ts`, `category-colors.test.ts`, `category-errors.test.ts`, `category-filters.test.ts`, `category-defaults.test.ts`, `validation.test.ts`; cobertura ≥ 90 % de `src/features/categories/{schemas,errors,filters,colors,defaults}.ts` y `src/lib/validation.ts`):
- Nombre: válido, vacío, solo espacios (incluidos tabuladores y saltos de línea), recorte y normalización NFC, límites 50/51 contados en caracteres (como `char_length`), valores no textuales.
- Color: paleta, hex personalizado (con o sin `#`, mayúsculas → minúsculas), inválidos (`#abc`, 5/7 dígitos, no hex, nombres), obligatorio y gris reservado rechazado.
- Esquemas de creación, edición (id UUID obligatorio) y eliminación; ids inválidos; campos ajenos (`user_id`, `id`, `created_at`, `updated_at`) ignorados; mensajes en español.
- Traducción segura de errores (`23505`, `23503`, `23514`, `23502`, `22001`, `22P02`, `42501`, JWT, desconocidos) sin texto interno.
- Búsqueda sin mayúsculas ni acentos, orden alfabético en español, `?q=` en la URL, nombre repetido (excluyendo la categoría editada), contadores.
- Paleta (9 colores con nombre) y predeterminadas (10, colores de la paleta, válidas para el esquema e iguales a las de la migración).

Integración (`tests/integration/categories-management.test.ts`, además de `categories.test.ts`; cada usuario de prueba recibe las 10 predeterminadas, así que los recuentos son relativos): predeterminadas creadas para una cuenta nueva (propias, con su color), registros simultáneos sin duplicados, editables y eliminables, no recreadas al volver a iniciar sesión; listado con `subscriptions(count)` en una sola consulta (conteo correcto, solo datos propios); creación real (incluido color personalizado), duplicado de una predeterminada con otras mayúsculas, inserciones simultáneas del mismo nombre (solo una se guarda, el resto `23505`), mismo nombre entre usuarios; edición de nombre y de color con `id`/`user_id`/`created_at` intactos y `updated_at` nuevo, columnas protegidas en la BD (H3: el propio usuario no puede cambiar `id`, `user_id` —ni con su propio valor—, `created_at` ni `updated_at` por la API, `42501` y la fila sin cambios, también si se mezclan con `name`; H4: crear una categoría indicando `id`, `created_at` o `updated_at` se rechaza con `42501` sin crear filas, y con `name`/`color` usa los valores por defecto), cambio solo de mayúsculas del propio nombre, nombre de otra categoría rechazado, color inválido rechazado, relaciones conservadas; eliminación sin asociaciones, con asociaciones rechazada (`23503`) también si la asociación aparece tras la comprobación, id inexistente sin efectos; seguridad con dos usuarios y anónimo (consultar, conteo embebido, modificar, eliminar, crear con `user_id` ajeno, transferir propiedad, sin sesión `42501`), releyendo el estado real tras cada operación. Lo que requiere privilegios (reejecutar la función del trigger, actualizar `auth.users`) se verifica en pgTAP; la concurrencia la garantiza el índice único `(user_id, lower(name))`, verificado con inserciones simultáneas reales del mismo usuario.

E2E (`tests/e2e/categories.spec.ts`, datos auxiliares con el cliente del propio usuario de prueba): listado (predeterminadas ordenadas, contador, número de suscripciones, estado vacío), buscador (filtra, `?q=` en la URL, se conserva al recargar, sin resultados y limpiar); creación (obligatorios, paleta, vista previa, aparece, mensaje, persiste tras recargar, color personalizado válido e inválido, duplicado rechazado en el cliente y en el servidor conservando lo escrito); edición (valores actuales, nombre y color, persistencia, nombre de otra categoría rechazado, solo mayúsculas permitido, suscripciones conservadas); eliminación (cancelar conserva, confirmar elimina y devuelve el foco, en uso no se ofrece eliminar, asociación aparecida tras abrir la confirmación rechazada por la BD); seguridad (anónimo → `/login`, id de otra cuenta inyectado en la petición de la Server Action sin efectos, listado sin categorías ajenas); foco y teclado en los diálogos (Tab y Mayús+Tab ciclan sin que el foco salga del diálogo ni un instante); 375 px sin desbordamiento.

Modo dev: `tests/dev/dev-validation.spec.ts` recorre también `/categories?q=…`, la búsqueda y los diálogos de crear, editar y eliminar con sus Server Actions.

### Suscripciones (etapa 5)

Unitarias (`tests/unit/domain-dates.test.ts`, `domain-money.test.ts`, `domain-billing.test.ts`, `subscription-schemas.test.ts`, `subscription-errors.test.ts`, `subscription-filters.test.ts`, `subscription-status.test.ts`; cobertura ≥ 90 % de `src/lib/domain/` y de `src/features/subscriptions/{schemas,errors,filters,status,labels}.ts`):
- Fechas: meses de 28/29/30/31 días, bisiestos (incluidos 2000 y 2100), fechas no válidas, `addMonthsClamped` desde el ancla (31 → 28/29/30 → 31), `todayInMadrid` cerca de medianoche UTC en invierno y verano, y resultados idénticos con distintas `TZ` del proceso.
- Dinero: `parseEuroAmount` (coma o punto, 1–2 decimales, cero, negativos, separadores de miles, notación científica, > 99.999,99), ida y vuelta céntimos ↔ euros sin pérdidas, formato `es-ES` (incluido `1234,56 €` sin agrupar).
- Facturación: valores obligatorios de RN-04, calendario de renovaciones (fin de mes, bisiesto, 4 periodicidades), propuesta ≥ hoy y > inicio, fecha válida más cercana, indicadores con sus límites (ayer, hoy, mañana, +7, +8) y sin indicador en pausadas/canceladas, totales solo de activas.
- Esquemas: todos los campos y límites (nombre 100/101, descripción 500/501, URL `http`/`https` ≤ 2048, importe, categoría obligatoria o `none`, fecha posterior al inicio y en el calendario con sugerencia), campos ajenos ignorados, mensajes en español.
- Errores (`23503` por operación, `42501`, datos no válidos, JWT, desconocidos), filtros de la URL (valores no válidos ignorados, ida y vuelta), los 8 órdenes con pausadas/canceladas al final y desempate, transiciones y `cancelled_at` (RN-09).

Integración (`tests/integration/subscriptions-management.test.ts`, además de `subscriptions.test.ts`): listado con categoría embebida y `payments(count)`; creación con las columnas de la Server Action; fechas del calendario (incluida una vencida) aceptadas y fuera de él rechazadas; RN-09; categoría ajena o inexistente → `42501`; **columnas protegidas** (migración `20261204120000`: `id`, `currency`, `created_at`, `updated_at` al crear y además `user_id` al editar → `42501` sin cambios); edición con comprobación del ancla (D5); cambios de estado; eliminación sin pagos y con pagos rechazada (`23503`) conservando los pagos; seguridad con dos usuarios y anónimo. En `subscriptions.test.ts` (etapa 2), insertar `currency = 'USD'` y enviar `updated_at` pasan a esperar `42501`.

pgTAP (`supabase/tests/database/subscriptions_privileges.test.sql`): privilegios de tabla (`SELECT`, `DELETE`) y de columna (`INSERT`/`UPDATE`) de `authenticated` en `subscriptions`, ninguno para `anon` ni `service_role`, RLS + FORCE y las cuatro políticas.

E2E (`tests/e2e/subscriptions.spec.ts`, helpers en `tests/e2e/helpers/subscriptions.ts`; datos auxiliares con el cliente del propio usuario de prueba): listado, totales e indicadores; creación (obligatorios, importe, categoría, recálculo de la renovación, fecha fuera del calendario con sugerencia); categoría ajena rechazada en el servidor; edición; pausar, cancelar y reactivar (también con renovación vencida); eliminación (cancelar conserva, con pagos bloqueada y oferta de cancelar, pago aparecido tras abrir la confirmación rechazado por la BD); búsqueda, filtros y orden en la URL (se conservan al recargar; valores no válidos ignorados); detalle (enlace, recarga, eliminar desde el detalle vuelve al listado); anónimo → `/login` con `next` (listado y detalle); id ajeno → "Suscripción no encontrada" con `noindex` (con streaming la respuesta es HTTP 200, ARCHITECTURE §11.8); foco en los diálogos; 375 px sin desbordamiento.

Modo dev: `tests/dev/dev-validation.spec.ts` recorre `/subscriptions` con parámetros en la URL, los diálogos de crear, editar, pausar, reactivar y eliminar con sus Server Actions y el detalle (navegación cliente y carga directa).

### Pagos (etapa 6)

Unitarias (cobertura ≥ 90 % de `src/lib/domain/` —incluido `payments.ts`— y de `src/features/payments/{schemas,errors,filters}.ts`):
- `tests/unit/domain-renewal-after-payment.test.ts`: `nextBillingDateAfter` con los casos y cadenas del fixture compartido `tests/fixtures/renewal-parity.ts` (fines de mes, bisiestos 2000/2024/2028 y no bisiesto 2100, cambios de año, 4 periodicidades) y contra el calendario `getRenewalDate`.
- `domain-payments.test.ts` (sumas en céntimos, rangos de fechas incluidos, resumen de mes/año/total), `payment-schemas.test.ts` (importe, fechas no futuras ni anteriores al inicio, periodo, notas 500/501 contadas como `char_length`, campos ajenos ignorados), `payment-errors.test.ts` (cada código de la función, `23505`, `42501`, datos no válidos, JWT, desconocidos; nunca el texto interno) y `payment-filters.test.ts` (URL de ida y vuelta, valores no válidos o ajenos ignorados, los 6 órdenes con desempate estable).

Integración:
- `payments-management.test.ts`: persistencia de todos los campos; avance de la renovación con el ancla (31 → 28/02 → 31/03 → 30/04) y las 4 periodicidades sin tocar el resto de la suscripción; pago con descuento, anticipado y atrasado (avanza un solo periodo); rechazos sin cambios (duplicado, periodo incorrecto, importe, fecha futura o anterior al inicio, notas, pausada, cancelada); historial conservado tras cambiar el precio y tras cancelar; suscripción con pagos no eliminable; insert/update/delete directos → `42501`; otro usuario (`subscription_not_found`, sin lectura) y anónimo (`42501`).
- Regresiones de la iteración 1: H1 (`testing-payments-history-limit.test.ts` de Testing: más de 1000 pagos; `tests/unit/supabase-fetch-all.test.ts`: paginación con cualquier `max_rows`; desde la issue #24, por clave: escritura y borrado entre páginas, empates de fecha y `created_at`, ids repetidos y el filtro `keysetFilter`; `tests/integration/fetch-all-pagination.test.ts`: con las consultas reales y páginas pequeñas, un pago registrado entre páginas no duplica filas ni cuenta dos veces en el resumen —con su precondición: con `.range()` sí se duplicaba—, empates de fecha, historial de una suscripción, borrado de la fila de continuación y nombres de categoría con caracteres reservados, y una sola petición con ≤ 1000 filas), H5 (`payments-management.test.ts`: observaciones con los blancos que recorta `trim()` de JS) y H6 (E2E «con el reloj del navegador adelantado…»: el «hoy» del diálogo es el del servidor).
- `payments-concurrency.test.ts`: varios clientes **independientes** del mismo usuario (sesiones propias) llaman a la vez a la función para el mismo periodo, en varias rondas: exactamente un éxito, el resto `period_not_pending`/`period_already_paid`, un solo pago y un solo avance; una petición obsoleta no abona la renovación siguiente.
- `payments-renewal-parity.test.ts`: evalúa `private.add_billing_period` en el Postgres local (`supabase db query`, con la misma comprobación de stack local que la limpieza de §1.1; falla si el destino no es local) con el fixture compartido y exige el mismo resultado que TypeScript.

pgTAP (`supabase/tests/database/payments_register.test.sql`): propiedades de la función (SECURITY DEFINER, `search_path` vacío, propietario, `EXECUTE` solo para `authenticated`), `add_billing_period` (casos límite y sin `EXECUTE` para la API), privilegios y políticas de `payments`, insert directo → `42501`, **atomicidad** (un trigger temporal hace fallar la actualización de la suscripción: no queda el pago), éxito, periodo obsoleto, fecha futura, importe, suscripción ajena y anónimo.

E2E (`tests/e2e/payments.spec.ts`; `addPayment` de `tests/e2e/helpers/subscriptions.ts` registra con la función): valores por defecto, cancelar y «Volver» no registran, importe distinto con aviso, confirmación con mensaje y renovación actualizada que persiste al recargar; validación en el cliente; doble clic → un solo pago; conflicto (pago registrado en otra pestaña) sin duplicar; pausadas/canceladas sin la acción; registro desde `/payments` con selector (solo activas) e indicadores; sin activas, mensaje claro; indicadores de mes/año/total; búsqueda, filtros y orden en la URL con subtotal y «Limpiar filtros»; detalle del pago; historial por suscripción tras cambiar el precio y cancelar («Ver historial»); anónimo → `/login`; pago ajeno → «Pago no encontrado» con `noindex`; 375 px sin desbordamiento.

Modo dev: `tests/dev/dev-validation.spec.ts` recorre `/payments` con parámetros en la URL, el diálogo de registro con su Server Action, el detalle del pago (navegación cliente y carga directa), «Ver historial» y el registro desde el detalle de la suscripción. Desde la issue #23 recorre también las páginas «no encontrado» de suscripciones y pagos (id inexistente, ajena —de otra cuenta— y mal formada; carga directa con `noindex` y sin datos ajenos, y navegación cliente con `window.next.router.push`) y el 404 global de una ruta inexistente (con y sin sesión, también bajo un segmento privado; carga directa con HTTP 404 y `noindex`). En `next dev` esas páginas responden HTTP 404 (ARCHITECTURE §11.8): el «Failed to load resource … 404 (Not Found)» del propio documento solo se admite en esos tests y para la URL exacta visitada (`consoleWatch.expectNotFoundDocument(path)`); otro test comprueba que, sin esa excepción, el mismo mensaje cuenta como fallo. El aviso de React «Encountered a script tag…» se corrigió en `ThemeProvider` (ARCHITECTURE §6) y vuelve a contar como fallo.

### Dashboard (etapa 7)

Unitarias (cobertura ≥ 90 % de `src/lib/domain/` —incluido `dashboard.ts`— y de `src/features/dashboard/{labels,model}.ts`; todas las funciones reciben `today`, nunca el reloj):
- `tests/unit/domain-dashboard.test.ts`: meses naturales (cambio de año, rango de 12 meses desde el día 1 del mes de hace 11); estimados solo de activas sumando costes anuales en céntimos y dividiendo una vez (RN-01 a RN-04, las 4 periodicidades, redondeo half-up); pagado este mes y este año por fecha de pago, también de canceladas, sin pagos futuros; categorías (agrupación, «Sin categoría», orden estable, exclusión de las de coste 0, porcentajes que no suman exactamente 100 %); evolución (12 y 6 meses, meses vacíos a 0, mes en curso, fuera de rango ignorado); próximas renovaciones con los límites 0, 30 y 31 días, sin pausadas, canceladas ni vencidas; vencidas; distribución por estado (y sin suscripciones); últimos pagos con desempate por `created_at` e `id`; `formatPercent`. `domain-dates.test.ts` añade `formatLongDate` (independiente de la zona del proceso).
- `tests/unit/dashboard-model.test.ts`: textos (`formatMonthLong`/`Short`, «Hoy»/«Mañana»/«En N días», «hace N días», plurales, `greetingName`) y `buildDashboardModel` vacío y con datos (importes formateados, límites de 5, enlaces, activas para el diálogo).

Integración (`tests/integration/dashboard.test.ts`, `loadDashboardData` con el cliente de cada usuario y `buildDashboardModel`): dos usuarios con datos conocidos; solo pagos de los últimos 12 meses y últimos pagos de todo el historial (también anteriores al rango); indicadores, categorías con sus colores, evolución, próximas y vencidas; paginación por clave con páginas de 2 filas con el mismo resultado; seguridad (nada de la otra cuenta, el id ajeno con RLS devuelve vacío, anónimo → error y no ceros); actualización tras registrar el pago de una vencida, editar el importe, cancelar y editar una categoría.

E2E (`tests/e2e/dashboard.spec.ts`, con `tests/e2e/helpers/dashboard.ts`: cuentas propias por test y fechas relativas al hoy de Madrid): sin sesión → `/login`; cuenta vacía (bienvenida, fecha, indicadores a 0 y estados vacíos); indicadores con valores conocidos y distribución por estado; tabla de categorías con «Sin categoría» y total; evolución 6/12 meses con el mes en curso y pagos de canceladas; próximas (0–30 días) y vencidas con «Registrar pago»; últimos pagos y enlaces; crear desde el encabezado, editar, pausar y cancelar actualizan el dashboard; acciones rápidas; sin datos de otra cuenta; 375 px y 768 px sin desplazamiento horizontal.

Notas para los selectores: los gráficos de Recharts son `aria-hidden`; los datos se comprueban en sus tablas (la de evolución es `sr-only`, dentro de un `div.sr-only`). Con `<Activity>` de Next 16 el dashboard sigue montado y oculto tras una navegación cliente: en otras páginas, `getByLabel` no exacto («Estado», «Categoría») puede coincidir con sus `aria-label`; usar `exact: true` o `.filter({ visible: true })`.

Modo dev: `tests/dev/dev-validation.spec.ts` carga el dashboard con datos (próxima, vencida y pagos), cambia la evolución a 12 meses, crea una suscripción con el diálogo «Nueva suscripción» (Server Action y revalidación de `/dashboard`) y navega en el cliente fuera y de vuelta, sin errores de hidratación, avisos de Recharts (p. ej. ancho 0) ni errores de consola o del log de `next dev`.

### Modo dev (`npm run test:dev`, issue #9)

Los insights de Next.js en desarrollo (overlay «Error Type: Instant», `blocking-prerender-dynamic` y otros enlazados a `nextjs.org/docs/messages/`) no aparecen en el build de producción de los E2E. `tests/dev/dev-validation.spec.ts` arranca `next dev` (`playwright.dev.config.ts`: puerto 3100 o `DEV_CHECK_PORT` (`resolveDevCheckPort`), `NODE_ENV=test` sin `.env.local`, directorio de compilación propio `.next/dev-check` para poder convivir con un `npm run dev` en marcha) y recorre:
- Sin sesión: `/login`, `/register`, `/forgot-password`, `/reset-password`, `/` y las rutas privadas (redirección a `/login`), más una navegación cliente entre pantallas públicas.
- Con sesión (cuenta de la suite confirmada con Mailpit): login, navegación cliente por la barra lateral entre todas las rutas privadas en ambos sentidos, carga directa de cada una, `/`, `/login` y `/register` (→ `/dashboard`), `/reset-password` y cierre de sesión.

Falla si la consola del navegador recibe un `console.error` (salvo los de la lista cerrada `EXPECTED_BROWSER_CONSOLE_ERRORS`, hoy vacía, que exige por entrada una expresión anclada al texto, otra a la URL de origen del mensaje y su justificación, y nunca excusa un insight; H12, issue #7. El documento 404 de una página «no encontrado» solo se excusa en el test que la visita a propósito y para esa URL exacta, con `consoleWatch.expectNotFoundDocument`, issue #23), un error no capturado o un insight de Next.js, o si el log de `next dev` (`test-logs/dev-server.log`, revisado en el `globalTeardown` cuando deja de crecer) contiene errores o insights (`findDevServerErrors`, `tests/dev/helpers/dev-log.ts`; tests en `tests/unit/dev-check.test.ts`). Un worker y sin reintentos. Toda ruta nueva (pública o privada) se añade a esta spec. Red rápida sin servidor: `tests/unit/testing-instant-private-pages.test.ts` exige `export const instant = false` en toda página o layout de `(app)` que haga `await requireUser(...)` (regla 14 de §4).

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
