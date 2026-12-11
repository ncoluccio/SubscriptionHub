# Arquitectura — SubscriptionHub

## 1. Visión general

```
Navegador ──► Vercel (Next.js App Router)
               ├─ Server Components  → lecturas (supabase-js con cookies de sesión)
               ├─ Server Actions     → mutaciones validadas con Zod
               ├─ proxy (src/proxy.ts) → refresco de sesión y redirecciones (Next 16)
               └─ Route Handlers     → /auth/confirm (enlaces de correo) y /auth/signout
                         │
                         ▼
               Supabase (Auth + PostgreSQL con RLS)
```

Decisiones clave:

| Decisión | Motivo |
|---|---|
| Monolito Next.js sin API REST propia | Server Components y Server Actions cubren lecturas y escrituras; menos código y superficie de ataque. |
| `supabase-js` + `@supabase/ssr`, sin ORM | Suficiente para 3 tablas; RLS hace cumplir el aislamiento en la base de datos. |
| Seguridad en la base de datos (RLS) | Aunque falle una comprobación en la app, un usuario no puede leer ni escribir datos ajenos. |
| Próxima renovación almacenada con día ancla (D5, §9.6) | Permite ordenar y filtrar en SQL; el ancla evita el desfase de fin de mes. Sin jobs programados: la app la fija al crear o editar y la BD la avanza solo al registrar un pago (§12.3). Desde la etapa 5 nunca se avanza sola: una fecha ya pasada se muestra «Vencida» (RN-05, §11.4). |
| Lógica de negocio pura en `src/lib/domain` | Testeable con Vitest sin red ni base de datos. |
| Importes como `numeric(10,2)` en BD y céntimos en el dominio | Sin errores de coma flotante. |
| Sin `service_role` | La app, los tests, el seed y la CI operan siempre como el usuario autenticado (o como `postgres` en local para migraciones, seed y pgTAP). |
| Supabase local (CLI + Docker) para desarrollo y pruebas | Entorno aislado, reproducible y gratuito; también en CI (§8, §9). |
| Reglas de integridad entre tablas también en la BD | Lo que un usuario podría saltarse con la API REST directa (registro de pagos, renovación ya abonada, inicio posterior a los pagos) lo garantiza una función o un trigger, no solo la Server Action (§12.3, §12.12). |

## 2. Estructura de carpetas

```
src/
  app/
    (auth)/layout.tsx                # pantallas públicas de acceso
    (auth)/login/page.tsx
    (auth)/register/page.tsx
    (auth)/forgot-password/page.tsx
    (auth)/reset-password/page.tsx
    (app)/layout.tsx                 # shell autenticado (verifica la sesión): navegación, cabecera, logout
    (app)/dashboard/page.tsx         # dashboard: indicadores, gráficos, renovaciones, últimos pagos (§13)
    (app)/subscriptions/page.tsx     # listado + totales + búsqueda/filtros; crear/editar en diálogos (§11)
    (app)/subscriptions/[id]/page.tsx       # detalle + historial de pagos de la suscripción (§12)
    (app)/subscriptions/[id]/not-found.tsx  # "Suscripción no encontrada"
    (app)/categories/page.tsx
    (app)/payments/page.tsx          # historial global: «Gasto real registrado», filtros en la URL, registrar pago (§12)
    (app)/payments/[id]/page.tsx     # detalle de un pago
    (app)/payments/[id]/not-found.tsx       # "Pago no encontrado"
    auth/confirm/route.ts            # callback de los enlaces de correo (verifyOtp)
    auth/signout/route.ts            # cierre de sesión (POST); con next=register lleva al registro (modo demo, §15)
    (app)/error.tsx                  # error inesperado de una página privada: «Reintentar» (etapa 8)
    layout.tsx  page.tsx (redirige a /dashboard o /login)  not-found.tsx (404 global)  global-error.tsx  icon.svg (favicon)
  components/
    ui/                              # shadcn/ui (generado)
    layout/                          # app-shell, main-nav (+ CurrentSection), mobile-nav, theme-provider, theme-toggle, brand
    shared/                          # empty-state, placeholder-page, form-alert, confirm-dialog, action-feedback (toasts)
  features/
    auth/        actions.ts schemas.ts routes.ts errors.ts session.ts components/
    categories/  actions.ts queries.ts schemas.ts errors.ts filters.ts colors.ts defaults.ts types.ts components/  (§10)
    subscriptions/ actions.ts queries.ts schemas.ts errors.ts filters.ts status.ts labels.ts types.ts components/  (§11)
    payments/    actions.ts queries.ts schemas.ts errors.ts filters.ts types.ts components/  (§12)
    dashboard/   queries.ts model.ts labels.ts types.ts components/  (§13)
    demo/        actions.ts (startDemo) messages.ts components/ (demo-button, demo-notice)  (§15, etapa 12)
  lib/
    supabase/    env.ts server.ts client.ts proxy.ts (updateSession) cookie-options.ts (atributos de la cookie de sesión) fetch-all.ts (listados completos por clave, §12.5)
    domain/      billing.ts money.ts dates.ts payments.ts dashboard.ts   # puro, sin I/O
    validation.ts                    # validateInput + FieldErrors: validación Zod común de formularios (etapa 4)
    zod.ts                           # único import de Zod en tiempo de ejecución, con jitless (etapa 9, QA-014, §14.1)
    feedback.ts                      # notificaciones: normalización, mensaje genérico e ids sin duplicados (etapa 8)
    call-action.ts                   # llamada a una Server Action sin romper el diálogo si no responde (etapa 8)
    focus-wrap.ts                    # ciclo de foco con Tab en diálogos y menús (etapa 8)
    security-headers.ts              # cabeceras de seguridad HTTP que aplica next.config.ts (etapa 9, §14.1)
    production-env.ts                # variables del build de producción de Vercel que comprueba next.config.ts (etapa 10, §7.1)
    site-url.ts  utils.ts
  types/database.ts                  # tipos generados desde el esquema (npm run db:types; no editar a mano)
  proxy.ts                           # proxy de Next.js 16 (antes middleware.ts)
next.config.ts                       # cacheComponents, cabeceras de seguridad, sin X-Powered-By (§14.1) y variables de producción (§7.1)
vercel.json                          # solo git.deploymentEnabled: despliegue automático únicamente de main (etapa 10, §8)
supabase/
  config.jsonc                       # configuración del Supabase local (CLI)
  templates/                         # plantillas de correo de Auth (confirmación y recuperación)
  migrations/                        # SQL versionado (<timestamp>_<nombre>.sql)
  seed.sql                           # datos ficticios SOLO para local (db reset)
  demo/seed-demo.sql                 # datos de demostración para UNA cuenta de producción, a mano y como postgres (etapa 10, §9.4)
  tests/database/                    # tests pgTAP (npm run test:db)
tests/
  unit/            # Vitest: dominio, esquemas
  fixtures/        # datos compartidos entre suites (renewal-parity.ts: paridad TS/SQL, §12.10)
  integration/     # Vitest: integridad y RLS contra el Supabase local de pruebas (helpers/ incluido)
  e2e/             # Playwright (helpers/, globalSetup/globalTeardown de limpieza y revisión del log del servidor, web-server.mts)
  smoke/           # smoke NO destructiva contra la URL pública (npm run test:smoke, playwright.smoke.config.ts; fuera de test:e2e y de la CI, etapa 10)
  visual/          # capture.mts: capturas antes/después (no es una suite; npm run screenshots, etapa 8)
  screenshots/     # capturas de producción de solo lectura con la cuenta demo (no es una suite; npm run screenshots:production, playwright.screenshots.config.ts; fuera de test:e2e, test:smoke y la CI, etapa 11)
  helpers/         # infraestructura de pruebas (test-env.ts: guardia del entorno; mailpit.ts: correos del Supabase local)
docs/
  test-reports/    # informes del agente Testing
  screenshots/     # capturas before/ y after/ de la etapa 8 (DESIGN_SYSTEM.md §11) y production/ (etapa 11, README)
.github/workflows/ci.yml
```

Reglas de dependencia: `app → features → lib`. `lib/domain` no importa nada de React, Next ni Supabase. Un feature no importa de otro feature salvo sus `queries`/`schemas` públicos. Excepciones documentadas: `ColorSwatch`/`UNCATEGORIZED_COLOR` de categorías (§11.1) y, en la etapa 6, el diálogo `RegisterPaymentDialog` de pagos, que usan las acciones de suscripciones (§12.1); en la etapa 7, el dashboard reutiliza diálogos, componentes y etiquetas de suscripciones, pagos y categorías (§13.12).

## 3. Modelo de datos

Esquema definitivo de la etapa 2, implantado en `supabase/migrations/20261201120000_initial_schema.sql`. Las decisiones D1–D15 y su justificación están en §9. Convenciones: `snake_case`; `date` para fechas de facturación (sin zona horaria) y `timestamptz` para auditoría (`created_at`, `updated_at`, `cancelled_at`).

```mermaid
erDiagram
    AUTH_USERS ||--o{ CATEGORIES : "user_id (ON DELETE CASCADE)"
    AUTH_USERS ||--o{ SUBSCRIPTIONS : "user_id (ON DELETE CASCADE)"
    AUTH_USERS ||--o{ PAYMENTS : "user_id (ON DELETE CASCADE)"
    CATEGORIES |o--o{ SUBSCRIPTIONS : "(category_id, user_id) NO ACTION"
    SUBSCRIPTIONS ||--o{ PAYMENTS : "(subscription_id, user_id) NO ACTION"

    CATEGORIES {
        uuid id PK
        uuid user_id FK
        text name
        text color
        timestamptz created_at
        timestamptz updated_at
    }
    SUBSCRIPTIONS {
        uuid id PK
        uuid user_id FK
        uuid category_id FK "NULL = Sin categoría"
        text name
        text description
        text website_url
        numeric amount "numeric(10,2)"
        char currency "EUR"
        billing_cycle billing_cycle
        subscription_status status
        date start_date
        smallint billing_anchor_day
        date next_billing_date
        timestamptz cancelled_at
        timestamptz created_at
        timestamptz updated_at
    }
    PAYMENTS {
        uuid id PK
        uuid user_id FK
        uuid subscription_id FK
        numeric amount "numeric(10,2), histórico"
        date payment_date
        date billing_period
        text notes
        timestamptz created_at
    }
```

En texto:

```
auth.users 1───* categories
auth.users 1───* subscriptions *───0..1 categories      (FK compuesta: misma propiedad)
auth.users 1───* payments      *───1    subscriptions   (FK compuesta: misma propiedad)
```

### Tipos enumerados

```sql
create type public.billing_cycle as enum ('monthly', 'quarterly', 'semiannual', 'yearly');
create type public.subscription_status as enum ('active', 'paused', 'cancelled');
```

En la interfaz: mensual, trimestral, semestral y anual (`yearly`).

### `categories`

| Columna | Tipo | Restricciones |
|---|---|---|
| id | uuid | PK, `default gen_random_uuid()` |
| user_id | uuid | NOT NULL, FK `auth.users(id)` ON DELETE CASCADE, `default auth.uid()` |
| name | text | NOT NULL, `check (char_length(trim(name)) between 1 and 50)` |
| color | text | NOT NULL, `check (color ~ '^#[0-9a-f]{6}$')`. Desde la etapa 4 (RF-02.6, §10) la aplicación admite la paleta de `CATEGORY_COLORS` (`src/features/categories/colors.ts`) o un hex personalizado de 6 dígitos, salvo el gris reservado `#94a3b8`; lo valida Zod (`schemas.ts`) |
| created_at / updated_at | timestamptz | NOT NULL, `default now()`; `updated_at` lo fija el trigger `set_updated_at` |

Restricciones e índices: índice único `categories_user_id_lower_name_key (user_id, lower(name))` (RF-02.5; también soporta la FK a `auth.users`); `unique (id, user_id)` (`categories_id_user_id_key`, destino de la FK compuesta de `subscriptions`).

### `subscriptions`

| Columna | Tipo | Restricciones |
|---|---|---|
| id | uuid | PK, `default gen_random_uuid()` |
| user_id | uuid | NOT NULL, FK `auth.users(id)` ON DELETE CASCADE, `default auth.uid()` |
| category_id | uuid | NULL (= "Sin categoría"); FK compuesta `(category_id, user_id) → categories(id, user_id)`, MATCH SIMPLE, ON DELETE NO ACTION |
| name | text | NOT NULL, `char_length(trim(name)) between 1 and 100` |
| description | text | NULL, `char_length(description) <= 500` |
| website_url | text | NULL, `char_length <= 2048` y `~* '^https?://[^[:space:]/?#]+[^[:space:]]*$'` |
| amount | numeric(10,2) | NOT NULL, `> 0 and <= 99999.99` |
| currency | char(3) | NOT NULL, `default 'EUR'`, `check (currency = 'EUR')` |
| billing_cycle | billing_cycle | NOT NULL |
| status | subscription_status | NOT NULL, `default 'active'` |
| start_date | date | NOT NULL |
| billing_anchor_day | smallint | NOT NULL, `between 1 and 31`, `= extract(day from start_date)` |
| next_billing_date | date | NOT NULL, `>= start_date`; su día = `least(billing_anchor_day, último día de su mes)`; cae en un mes del calendario de la periodicidad (n × 1/3/6/12 meses desde `start_date`) |
| cancelled_at | timestamptz | NULL |
| created_at / updated_at | timestamptz | NOT NULL, `default now()`; `updated_at` por trigger |

Check de tabla (RN-09): `check ((status = 'cancelled') = (cancelled_at is not null))`.

Índices: `(user_id, status)`, `(user_id, category_id)` (también soporte de la FK compuesta a `categories`), `(user_id, next_billing_date)` y `unique (id, user_id)` (`subscriptions_id_user_id_key`, destino de la FK compuesta de `payments`).

### `payments`

| Columna | Tipo | Restricciones |
|---|---|---|
| id | uuid | PK, `default gen_random_uuid()` |
| user_id | uuid | NOT NULL, FK `auth.users(id)` ON DELETE CASCADE, `default auth.uid()` |
| subscription_id | uuid | NOT NULL; FK compuesta `(subscription_id, user_id) → subscriptions(id, user_id)`, ON DELETE NO ACTION |
| amount | numeric(10,2) | NOT NULL, `> 0 and <= 99999.99`; importe histórico propio, independiente del precio actual de la suscripción |
| payment_date | date | NOT NULL (fecha en que se pagó) |
| billing_period | date | NOT NULL (fecha de la renovación a la que corresponde) |
| notes | text | NULL, `char_length(notes) <= 500` |
| created_at | timestamptz | NOT NULL, `default now()` |

Restricciones e índices: `unique (subscription_id, billing_period)` (un pago por renovación; también soporte de la FK compuesta) e índice `(user_id, payment_date desc)` (historial global).

La regla "fecha no futura" (RN-10) se valida en Zod con la fecha de `Europe/Madrid`; no se pone `check` en BD para evitar problemas de zona horaria (y porque `current_date` no es inmutable). Sin `updated_at`: los pagos no se editan en la aplicación (desde la etapa 6, D18, tampoco se eliminan: RF-04 solo registra). _(Etapa 6: la función `register_subscription_payment` comprueba además en la BD la fecha no futura con el "hoy" de `Europe/Madrid`, la fecha no anterior al inicio y la renovación pendiente (D17); los pagos ya no se eliminan ni se editan (D18). §12.)_

### Integridad referencial y borrados

| Operación | Resultado | Mecanismo |
|---|---|---|
| Borrar una categoría usada por alguna suscripción | Rechazado (`23503`) | FK compuesta NO ACTION (D2). El usuario debe reasignar antes sus suscripciones (p. ej. a "Sin categoría") |
| Borrar una suscripción con pagos | Rechazado (`23503`) | FK compuesta NO ACTION (D3). El usuario la cancela (desde la etapa 6, D18, los pagos no se pueden eliminar: solo se puede cancelar) |
| Escribir en `payments` directamente (insert, update o delete) | Rechazado (`42501`) | Etapa 6 (D18): `authenticated` solo tiene `select`; los pagos se registran con `register_subscription_payment` (D17) |
| Asociar una categoría o una suscripción de otro usuario | Rechazado | RLS (`42501`) y, además, la FK compuesta exige el mismo `user_id` |
| Borrar la cuenta (`auth.users`) | Borra en cascada categorías, suscripciones y pagos | `ON DELETE CASCADE` en los tres `user_id`; NO ACTION se comprueba al final de la sentencia |
| Mover `next_billing_date` a un periodo abonado (o anterior), o `start_date` después de un pago | Rechazado (`P0001` `next_billing_already_paid` / `start_date_after_payments`) | Etapa 9: trigger `subscriptions_guard_paid_periods` (§12.12) |

### Seguridad (RLS y privilegios)

- `enable row level security` y `force row level security` en las tres tablas.
- Privilegios mínimos: `revoke all` a `public`, `anon`, `authenticated` y `service_role`; `grant select, insert, update, delete` solo a `authenticated`. Desde la etapa 4, en `categories` el `insert` y el `update` son por columnas: `authenticated` solo puede indicar `user_id`, `name` y `color` al crear (migración `20261203120000_categories_insert_columns.sql`, H4 issue #12; `id`, `created_at` y `updated_at` toman siempre su valor por defecto) y solo puede actualizar `name` y `color` (migración `20261202130000_categories_update_columns.sql`, H3); detalle en §10.6. Desde la etapa 5, también `subscriptions` (migración `20261204120000_subscriptions_columns.sql`, §11.7): `insert` de `user_id`, `category_id`, `name`, `description`, `website_url`, `amount`, `billing_cycle`, `status`, `start_date`, `billing_anchor_day`, `next_billing_date` y `cancelled_at`, y `update` de las mismas salvo `user_id` (nunca `id`, `currency`, `created_at` ni `updated_at`). Desde la etapa 6 (D17, D18, migración `20261205120000_register_subscription_payment.sql`), en `payments` `authenticated` **solo tiene `select`**: no puede insertar, actualizar ni borrar directamente (`42501`); los pagos se registran exclusivamente con la función `public.register_subscription_payment` (§12.3). **Directriz para toda tabla nueva o modificada**: sin `insert` ni `update` de tabla para `authenticated`; `grant insert (<columnas que el usuario puede indicar>)` y `grant update (<columnas editables>)`, nunca `id`, `created_at` ni `updated_at` (y `user_id` solo en `insert`, protegido por RLS). `anon` no tiene ningún privilegio (sin sesión, cualquier operación falla con `42501`). `config.jsonc` fija `api.auto_expose_new_tables = false` para que en local ninguna tabla se exponga sin GRANT explícito.
- Una política por operación y tabla, `to authenticated`:

| Tabla | select (`using`) | insert (`with check`) | update (`using` / `with check`) | delete (`using`) |
|---|---|---|---|---|
| categories | `user_id = (select auth.uid())` | `user_id = (select auth.uid())` | propio / propio | propio |
| subscriptions | propio | propio **y** (`category_id is null` o la categoría es propia) | propio / propio **y** categoría propia o null | propio |
| payments | propio | propio **y** la suscripción es propia ¹ | propio / propio **y** suscripción propia ¹ | propio ¹ |

¹ Etapa 6: las políticas de `insert`, `update` y `delete` de `payments` **se conservan** aunque `authenticated` ya no tenga esos privilegios (D18): son defensa en profundidad si alguien volviera a conceder un privilegio por error (seguirían exigiendo la propiedad), y quitarlas no aporta seguridad. pgTAP comprueba los privilegios y las políticas.

"Propio" = `user_id = (select auth.uid())` (el `select` evita reevaluar `auth.uid()` por fila). El `with check` de update impide transferir la propiedad (cambiar `user_id`). Condiciones de propiedad cruzada (RN-12):

- `subscriptions`: `category_id is null or exists (select 1 from public.categories c where c.id = subscriptions.category_id and c.user_id = (select auth.uid()))`.
- `payments`: `exists (select 1 from public.subscriptions s where s.id = payments.subscription_id and s.user_id = (select auth.uid()))`.

Función y triggers: `public.set_updated_at()` (`security invoker`, `set search_path = ''`, sin `EXECUTE` para `public`, `anon` ni `authenticated`) con los triggers `categories_set_updated_at` y `subscriptions_set_updated_at` (`before update`). En `public` no hay funciones `SECURITY DEFINER`. Desde la etapa 4 (D16, §10.5) existe **una única** función `SECURITY DEFINER` en todo el proyecto, `private.handle_new_user_default_categories()`, en el esquema `private` (no expuesto por la API), con `search_path` vacío, propiedad de `postgres` y sin `EXECUTE` para `public`, `anon`, `authenticated` ni `service_role`; la llama el trigger `on_auth_user_created_default_categories` (`after insert on auth.users`) para crear las categorías predeterminadas, junto con `private.create_default_categories(uuid)` (`security invoker`, mismas restricciones). Desde la etapa 6 (D17, §12.3) hay **una segunda**, `public.register_subscription_payment(...)`: `SECURITY DEFINER` con `search_path` vacío, propiedad de `postgres`, `EXECUTE` **solo** para `authenticated` (revocado a `public`, `anon` y `service_role`); toma la identidad de `auth.uid()` y solo opera sobre suscripciones de ese usuario. Usa `private.add_billing_period(date, billing_cycle, smallint)` (`security invoker`, inmutable, sin `EXECUTE` para los roles de la API). Desde la etapa 9 (§12.12), el trigger `subscriptions_guard_paid_periods` (`before update of next_billing_date, start_date`) ejecuta `private.guard_subscription_paid_periods()` (`security invoker`, `search_path` vacío, propiedad de `postgres`, sin `EXECUTE` para los roles de la API).

## 4. Autenticación (etapa 3)

Supabase Auth con email y contraseña, integrado en Next.js 16 (App Router, Cache Components) con `@supabase/ssr`. Las contraseñas solo las guarda Supabase Auth (cifradas con bcrypt); la aplicación no tiene tablas de usuarios ni guarda contraseñas o tokens en `localStorage`.

### 4.1 Piezas

| Pieza | Archivo | Función |
|---|---|---|
| Cliente de servidor | `src/lib/supabase/server.ts` | `createServerClient` con `cookies()` de Next (Server Components, Server Actions, Route Handlers). Un cliente por petición |
| Cliente de navegador | `src/lib/supabase/client.ts` | `createBrowserClient` (cookies); hoy no lo usa ninguna pantalla de autenticación |
| Proxy | `src/proxy.ts` + `src/lib/supabase/proxy.ts` | Next 16 renombra `middleware` a `proxy` (`node_modules/next/dist/docs/01-app/01-getting-started/16-proxy.md`). Renueva la sesión en cada petición y aplica las redirecciones optimistas |
| Capa de acceso | `src/features/auth/session.ts` | `getCurrentUser()` (con `cache` de React, por petición) y `requireUser(next)` |
| Server Actions | `src/features/auth/actions.ts` | `login`, `register`, `requestPasswordReset`, `updatePassword`; validan con Zod y devuelven `{ ok: true, data }` o `{ ok: false, error, fieldErrors? }` |
| Route Handlers | `src/app/auth/confirm/route.ts`, `src/app/auth/signout/route.ts` | Callback de los enlaces de correo (`verifyOtp`) y cierre de sesión (`POST`) |
| Módulos puros | `src/features/auth/schemas.ts`, `routes.ts`, `errors.ts`, `src/lib/site-url.ts`, `src/lib/supabase/cookie-options.ts` | Esquemas Zod, rutas y lista blanca de redirecciones, traducción segura de errores y respuesta neutra del registro, URL del sitio, atributos de la cookie de sesión; cobertura ≥ 90 % |
| UI | `src/features/auth/components/`, `src/app/(auth)/`, `src/app/(app)/`, `src/components/layout/` | Formularios, layout autenticado (barra lateral, cabecera, menú de usuario, menú móvil) y páginas |

### 4.2 Verificación de la identidad

- **En el servidor nunca se confía en `getSession()`** (lee la cookie sin validarla; lo advierten los tipos de `@supabase/auth-js` 2.120.0 y la guía SSR de Supabase).
- El proxy, el layout `(app)`, las páginas privadas, `/reset-password` y `updatePassword` usan **`getUser()`**, que valida el access token contra el servidor de Auth en cada llamada. Se eligió frente a `getClaims()` (que con claves asimétricas verifica la firma localmente) porque `getUser()` detecta también las **sesiones cerradas o revocadas** (tras un logout el JWT sigue siendo criptográficamente válido hasta caducar) y, si la sesión ya no existe, borra las cookies. Usar el mismo método en el proxy y en el servidor evita bucles de redirección por discrepancias. Coste: una petición a Auth por navegación, asumible en esta aplicación.
- Defensa en profundidad: el proxy **no es la única barrera** (la documentación de Next lo indica: un `matcher` o una refactorización pueden dejar rutas o Server Functions sin cubrir). El layout `(app)` llama a `requireUser()` antes de renderizar nada; cada página privada lo vuelve a llamar (deduplicado por `cache` en la misma petición); cada Server Action que necesita sesión la comprueba con `getUser()`. RLS sigue siendo la barrera final de los datos (§3).

### 4.3 Sesión y renovación

- `@supabase/ssr` guarda la sesión en cookies `sb-<ref>-auth-token` (troceadas si son grandes). El proxy crea un cliente con las cookies de la petición y llama a `getUser()` inmediatamente: si el access token ha caducado, la librería lo renueva con el refresh token y `setAll` escribe las cookies nuevas en la petición (para los Server Components de esa misma petición) y en la respuesta (para el navegador), junto con las cabeceras anti-caché que indica la librería. Las redirecciones del proxy copian esas cookies (`redirectWithSession`).
- Los Server Components no pueden escribir cookies (`server.ts` ignora el error): de eso se encarga el proxy, que siempre se ejecuta antes.
- Sesión caducada y no renovable (refresh token inválido, usado o revocado), cookie manipulada o borrada → `getUser()` devuelve `null` → redirección a `/login`. Verificado en integración (cookie con el access token caducado que se renueva; refresh token inválido que no autentica y borra las cookies) y en E2E (cookies borradas o manipuladas).
- `jwt_expiry` local = 3600 s (valor por defecto; no se ha acortado). Rotación de refresh tokens activada (`enable_refresh_token_rotation`, reutilización durante 10 s).
- **Atributos de la cookie** (`src/lib/supabase/cookie-options.ts`, `cookieOptions` común a `server.ts`, `proxy.ts` y `client.ts`): `Path=/`, `SameSite=Lax` (no viaja en `POST` de otros sitios; sí al abrir un enlace, necesario para los correos), `Max-Age` de 400 días (lo fija `@supabase/ssr`; la validez real la marca el refresh token) y **`Secure` cuando `NEXT_PUBLIC_SITE_URL` es `https:`** (producción). En local (`http://localhost`, desarrollo y E2E) no lleva `Secure`. **Sin `HttpOnly`**: decisión explicada en §4.8.
- Con Cache Components, supabase-js lee el reloj de forma síncrona (`Date.now()`) al cargar la sesión, y Next.js lo registra como error si ocurre durante el prerender (también el de cada petición). `createClient()` de `server.ts` espera a `connection()` antes de crear el cliente, la solución documentada para la E/S síncrona (`node_modules/next/dist/docs/01-app/02-guides/migrating-to-cache-components.md`, paso «Fix synchronous IO»; `instant = false` no lo resuelve). Los E2E hacen fallar la suite si el log de `next start` contiene algún error (§7).

### 4.4 Flujos

- **Registro** (`/register`, `register`): email (recortado y en minúsculas), contraseña (8–72 caracteres) y confirmación coincidente, validados en cliente y servidor con el mismo esquema. Con la confirmación de correo activada, `signUp` devuelve el usuario **sin sesión** y la pantalla muestra "Te hemos enviado un correo de confirmación…". **Sin enumeración de cuentas**: Supabase **no** devuelve un usuario ofuscado con esta configuración; comportamiento real observado (Supabase local, CLI 3.5.0, confirmación activada; fijado en `tests/integration/auth.test.ts`): email ya confirmado → error `user_already_exists` (422); email pendiente de confirmar → reenvía el correo sin error o, si se repite dentro de `max_frequency` (1 s en local, 60 s por defecto en producción), `over_email_send_rate_limit` (429). `getRegisterOutcome` (`errors.ts`) convierte `user_already_exists`, `email_exists` y cualquier 429 en **el mismo mensaje neutro de éxito** que un email nuevo (mismo estado de la UI, sin redirección); cada 429 neutralizado deja un aviso en el log del servidor (`console.warn` con texto fijo y solo el `code` de Supabase, p. ej. `[auth] Registro limitado por Supabase Auth (429); se muestra la respuesta neutra. Código: over_email_send_rate_limit`; nunca el email, la contraseña ni el mensaje interno; H9 issue #7) para que un límite global del proyecto (p. ej. el de correos por hora) no pase inadvertido; solo se muestran los errores que no dependen de que la cuenta exista (registro desactivado, contraseña rechazada, datos inválidos —mensaje genérico que no menciona cuentas—, fallo del servicio). Consecuencia aceptada: un usuario nuevo limitado por un 429 también ve el mensaje de éxito y, si no recibe el correo, puede repetir el registro más tarde. Si un entorno tuviera la confirmación desactivada, `signUp` devuelve la sesión y se redirige a `/dashboard`.
- **Confirmación** (`/auth/confirm?token_hash=…&type=email&next=/dashboard`): flujo `token_hash` + `verifyOtp` recomendado para SSR (funciona aunque el correo se abra en otro navegador, a diferencia de PKCE). El Route Handler valida `type` (`email`, `signup`, `recovery`) y el formato del token, llama a `verifyOtp` (que crea la sesión en cookies) y redirige a `next` solo si pasa la lista blanca. Enlace inválido, usado o caducado → `/login?notice=link-invalid` (o `/forgot-password?notice=link-invalid` si era de recuperación).
- **Login** (`/login`, `login`): `signInWithPassword`; error genérico "Email o contraseña incorrectos." tanto para contraseña incorrecta como para email inexistente (Supabase devuelve `invalid_credentials` en ambos casos). Una cuenta sin confirmar recibe "Debes confirmar tu correo electrónico…" (solo se llega a ese error con la contraseña correcta). Éxito → `redirect` al `next` autorizado o a `/dashboard`.
- **Logout** (`POST /auth/signout`): formulario HTML normal (barra lateral, menú móvil y menú de usuario). Comprueba que el `Origin` es el propio sitio (CSRF), llama a `signOut({ scope: "local" })` (revoca la sesión actual en Auth y borra las cookies aunque falle la red) y responde `303` a `/login?notice=signed-out`. Es una **navegación completa** a propósito: con Cache Components, Next conserva hasta 3 rutas visitadas ocultas en el DOM (`<Activity>`, `node_modules/next/dist/docs/01-app/02-guides/preserving-ui-state.md`); una redirección en el cliente las dejaría en memoria tras salir. La recarga completa descarta ese estado y la caché del router.
- **Recuperación**: `/forgot-password` (`requestPasswordReset`) llama a `resetPasswordForEmail` y responde siempre el mismo mensaje neutro (también ante límites de envío), salvo fallo del servicio. El correo nativo de Supabase enlaza a `/auth/confirm?token_hash=…&type=recovery`, que abre una sesión de recuperación y redirige a `/reset-password`. Esa página solo muestra el formulario si `getUser()` confirma la sesión; si no, muestra "El enlace no es válido, ya se ha utilizado o ha caducado" y un enlace para pedir otro. `updatePassword` valida, cambia la contraseña con `updateUser`, cierra la sesión de recuperación y lleva a `/login?notice=password-updated`.
- Los avisos de la URL (`?notice=`) solo aceptan códigos conocidos (`getAuthNotice`): nunca se refleja texto arbitrario. Los errores de Supabase se traducen por su `code` a mensajes fijos en español (`getAuthErrorMessage`); nunca se muestra `error.message`.

### 4.5 Protección de rutas y redirecciones

| Ruta | Sin sesión | Con sesión |
|---|---|---|
| `/` | → `/login` | → `/dashboard` |
| `/login`, `/register` | Formulario | → `next` autorizado o `/dashboard` |
| `/forgot-password` | Formulario | Formulario |
| `/reset-password` | Aviso de enlace inválido | Formulario de nueva contraseña |
| `/auth/confirm`, `/auth/signout` | Callback / cierre de sesión | Ídem |
| `/dashboard`, `/subscriptions`, `/categories`, `/payments` (y subrutas) | → `/login?next=<ruta>` (sin `next` si es `/dashboard`) | Página (`/subscriptions` y `/payments`, provisionales hasta las etapas 5–6; `/categories`, etapa 4) |

- El proxy solo redirige navegaciones (`GET`/`HEAD`); las Server Actions (`POST`) se verifican a sí mismas.
- **Destinos tras el login** (`parseSafeRedirectPath`): solo rutas relativas de la lista blanca de secciones privadas y sus subrutas, con segmentos `[a-z0-9-]` y sin query ni fragmento. Se rechazan sin decodificar: URLs absolutas, `//evil.com`, `/\evil.com`, esquemas (`javascript:`), codificaciones (`%2F`, `%5C`), `..`, espacios, caracteres de control y rutas públicas o desconocidas; el destino por defecto es `/dashboard`. Se valida en el cliente (campo oculto), en la Server Action, en `/auth/confirm` y en el proxy. Sin bucles: `/login` sin sesión nunca redirige.
- **Caché**: las rutas privadas son dinámicas (el layout `(app)` y cada página privada leen la sesión con `instant = false`, así que no se prerenderiza ni se cachea contenido privado; no se usa `use cache` con datos de usuario).
- **Rutas bloqueantes (`instant = false`, issue #9)**: con Cache Components, `next dev` valida que cada navegación sea instantánea y avisa («Error Type: Instant», `blocking-prerender-dynamic`) si una página lee datos de la petición (`connection()`, `cookies()`) fuera de `<Suspense>` sin declararse bloqueante. `instant = false` en el layout `(app)` solo cubre las navegaciones que **entran** en `(app)` desde fuera; las navegaciones entre páginas hermanas (barra lateral) se validan por separado (`node_modules/next/dist/docs/01-app/02-guides/instant-navigation.md`, «Opting out»), así que cada página que llama a `requireUser()` en su nivel superior (`/dashboard`, `/subscriptions`, `/categories`, `/payments`) declara también `export const instant = false`. Toda página privada nueva que verifique la sesión en su nivel superior debe declararlo. Se descarta la alternativa de envolver la lectura de sesión de cada página en `<Suspense>`: la página mostraría primero un *fallback* y después el contenido, una redirección a `/login` dentro del límite llegaría con la respuesta ya empezada (200 + redirección en el cliente en lugar de 307), y no aporta nada mientras el layout ya bloquea en la sesión; `instant = false` mantiene la decisión de la etapa 3 (nada privado se prerenderiza ni se muestra antes de verificar la identidad en el servidor) y es la vía documentada para rutas que deben bloquear (`authentication-with-cache-components.md`, «Migrating an existing app»). Las rutas públicas no lo necesitan: leen la sesión o la URL dentro de `<Suspense>` (`/reset-password`, formularios con `useSearchParams`) o redirigen (`/`, ya bloqueante). `npm run test:dev` (§7) comprueba en `next dev` que ninguna ruta genera estos avisos. El proxy añade `Cache-Control: private, no-cache, no-store, max-age=0, must-revalidate` a las rutas privadas, a cualquier respuesta con sesión y a todas sus redirecciones. Tras el logout, "atrás" no muestra contenido privado (E2E).

### 4.6 Configuración de Supabase Auth

Local (`supabase/config.jsonc`, versionado):

| Ajuste | Valor | Motivo |
|---|---|---|
| `auth.email.enable_confirmations` | `true` | Igual que en producción; los tests confirman con el correo real de Mailpit |
| `auth.minimum_password_length` | `8` | RF-01.1 |
| `auth.site_url` / `additional_redirect_urls` | `http://localhost:3000` / `…/auth/confirm` | Las plantillas usan `{{ .SiteURL }}` |
| `auth.email.template.confirmation` / `.recovery` | `supabase/templates/confirmation.html` / `recovery.html` | Correos en español con enlaces `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=…` |
| `auth.rate_limit.email_sent` | `1000` (solo local) | Cada usuario de prueba recibe un correo |
| `auth.rate_limit.token_verifications` | `1000` (solo local) | Cada usuario de prueba confirma su cuenta con `verifyOtp` |
| `auth.rate_limit.sign_in_sign_ups` | `1000` (solo local) | Muchos registros e inicios de sesión desde la misma IP en las pruebas |

Tras cambiar `config.jsonc` hay que reiniciar el stack (`npx supabase stop && npx supabase start`).

Producción (etapa 10, panel de Supabase → Authentication):

- **URL Configuration**: Site URL = URL pública de Vercel (p. ej. `https://<app>.vercel.app`); Redirect URLs = exactamente `https://<app>.vercel.app/auth/confirm`, sin comodines. No hay vistas previas con Supabase (etapa 10, §8), así que no se añade ninguna URL de vista previa. En Vercel, `NEXT_PUBLIC_SITE_URL` = la misma URL pública. Pasos completos en [DEPLOYMENT.md](DEPLOYMENT.md) §5.
- **Email Templates**: copiar el contenido de `supabase/templates/confirmation.html` ("Confirm signup") y `recovery.html` ("Reset Password") con sus asuntos. Sin ese cambio, las plantillas por defecto usan `{{ .ConfirmationURL }}` y no pasarían por `/auth/confirm`. **Estado en producción (07/12/2026): no aplicadas.** En el plan Free, con el correo por defecto de Supabase, la API rechaza modificarlas (`400 entitlement_required`, `auth.email_templates`); en consecuencia, el registro con confirmación y la recuperación de contraseña por correo no funcionan en producción hasta configurar un SMTP propio y aplicar entonces las plantillas (limitación conocida, [DEPLOYMENT.md](DEPLOYMENT.md) §5.3). Site URL, Redirect URLs, confirmación y longitud mínima sí están aplicadas (con `supabase config push` desde una configuración mínima, DEPLOYMENT §5.2).
- **Providers → Email**: confirmación de correo activada; longitud mínima de contraseña 8.
- **SMTP**: el servicio de correo incluido en Supabase **no es para producción**. Según la documentación oficial (https://supabase.com/docs/guides/auth/auth-smtp, consultada en la etapa 3): solo entrega a direcciones del equipo del proyecto (el resto falla con "Email address not authorized"), su límite actual es de 2 mensajes por hora y puede cambiar sin aviso, y no ofrece garantías de entrega. Para usuarios reales hay que configurar un SMTP propio; tras configurarlo, el límite por defecto pasa a 30 mensajes por hora (ajustable en Rate Limits). Mientras no haya SMTP propio, en producción solo podrán confirmar su cuenta y recuperar la contraseña las direcciones del equipo del proyecto. Etapa 10: **no se configura SMTP propio** (solución futura de la limitación, documentada en [DEPLOYMENT.md](DEPLOYMENT.md) §5.3); la cuenta demo se crea confirmada desde el panel y no depende del correo.
- **CAPTCHA**: no se activa en producción sin adaptar antes el código (Supabase exigiría un `captchaToken` en el registro y el login que la app no envía).

### 4.7 Diferencias entre entornos

| | Desarrollo | Pruebas automatizadas | Producción |
|---|---|---|---|
| Supabase | Local (CLI) | Local (CLI), efímero en CI | Proyecto de producción |
| Correo | Mailpit (http://127.0.0.1:54324) | Mailpit (los tests leen el enlace real) | SMTP por defecto de Supabase, limitado a las direcciones del equipo; SMTP propio opcional (ver 4.6) |
| Confirmación de correo | Activada | Activada | Activada |
| Límites de Auth | Elevados (solo local) | Elevados (solo local) | Los del proyecto |
| Site URL | `http://localhost:3000` | `http://localhost:3000` (`E2E_BASE_URL`) | URL pública |

### 4.8 Decisiones y limitaciones

- `getUser()` en lugar de `getClaims()` en el servidor (ver 4.2).
- Logout por Route Handler + formulario HTML (navegación completa) en lugar de Server Action (ver 4.4).
- Los formularios usan `useActionState` disparado desde `onSubmit` (no la prop `action`) para validar antes en el cliente y conservar lo escrito si hay errores (React restablece los formularios enviados con `action`). El botón de envío está desactivado hasta la hidratación y mientras hay un envío en curso: sin envíos duplicados ni envíos nativos sin validar. Hasta hidratar conserva su aspecto normal (`disabled:opacity-100`; solo un envío en curso lo atenúa), para que no cambie de atenuado a normal durante la hidratación: ese cambio, con la transición de opacidad del botón, hacía fallar de forma intermitente el contraste de axe (etapa 12, CI del PR #46). «Probar demo» (§15.1) no se desactiva antes de hidratar porque es un `type="button"`.
- `/reset-password` muestra el formulario a cualquier sesión válida, no solo a las abiertas con un enlace de recuperación. No es un riesgo nuevo: con `secure_password_change = false`, cualquier sesión ya puede cambiar la contraseña con la API de Auth (`updateUser`). Al cambiarla, Supabase revoca los refresh tokens de las demás sesiones (comprobado por Testing); sus access tokens siguen siendo válidos hasta caducar (≤ 1 h, `jwt_expiry`). **Riesgo residual aceptado**: quien tenga acceso momentáneo a una sesión abierta puede cambiar la contraseña sin conocer la actual. Mitigación opcional en producción: activar `secure_password_change` (reautenticación con código por correo), que exigiría adaptar el formulario.
- Los destinos `next` no admiten query string (p. ej. filtros de `/subscriptions`): se descartan y se usa la ruta sin parámetros.
- El cierre de sesión usa `scope: "local"`: revoca la sesión (y su refresh token) del dispositivo actual y borra sus cookies, pero no cierra las de otros dispositivos. **Riesgo residual aceptado**: el access token de la sesión cerrada es un JWT firmado que PostgREST (que solo verifica la firma y la caducidad) sigue aceptando hasta caducar (≤ 1 h); la aplicación, en cambio, rechaza la cookie antigua porque `getUser()` consulta la sesión en Auth (E2E e integración). Solo lo podría usar quien ya hubiera copiado el token antes del logout.
- **Cookie de sesión sin `HttpOnly`**: `@supabase/ssr` 0.12.7 usa `httpOnly: false` por defecto (`DEFAULT_COOKIE_OPTIONS`) porque su cliente de navegador (`createBrowserClient`) lee y escribe la sesión con `document.cookie`; activarlo dejaría inservible `src/lib/supabase/client.ts` (y cualquier uso futuro de Realtime o consultas desde el cliente). Se mantiene sin `HttpOnly` y se mitiga el riesgo de robo por XSS: ninguna pantalla usa el cliente de navegador (todo pasa por Server Components, Server Actions y Route Handlers), no hay tokens en `localStorage`/`sessionStorage`, React escapa todo el contenido (no se usa `dangerouslySetInnerHTML`), los avisos de la URL solo aceptan códigos conocidos y la cookie es `SameSite=Lax` y `Secure` en producción. Si en el futuro se decide que la app nunca usará el cliente de navegador, bastaría `httpOnly: true` en `getSessionCookieOptions` (ningún otro cambio). Endurecimiento pendiente para la etapa 10: cabecera CSP.
- **`NEXT_PUBLIC_SITE_URL` en producción**: si falta o no es una URL http(s) válida, `getSiteUrl()` usa `http://localhost:3000` y emite **un aviso claro en el log del servidor** (una vez por instancia del módulo: en `next start` el proxy y el servidor de la app cargan cada uno su copia de `site-url.ts`, así que aparece hasta dos veces, una por cada uno; H8 issue #7), en lugar de fallar: el impacto es acotado (las plantillas de correo usan `{{ .SiteURL }}` de Supabase y Auth rechaza `redirectTo` fuera de su lista de URL permitidas), el build de CI no define la variable y romper el registro o el arranque por ella sería peor. Consecuencia del valor por defecto: la cookie no llevaría `Secure`, así que la variable es obligatoria en Vercel (etapa 10). En tests (`NODE_ENV=test`) no avisa. Desde la etapa 10, el build de **producción de Vercel** (`VERCEL_ENV=production`) sí se detiene si falta o no es https (§7.1); el aviso de `getSiteUrl()` queda como red de seguridad en tiempo de ejecución.
- **Canal de tiempo en el registro (riesgo residual aceptado, H7 issue #7)**: la respuesta visible es idéntica para un email nuevo, uno ya confirmado y uno pendiente (§4.4), pero no el tiempo de respuesta: medido por Testing en local, un email nuevo tarda 209–352 ms y uno existente o pendiente 103–146 ms (Supabase Auth hace más trabajo antes de responder cuando crea un usuario nuevo). Con muestras repetidas se podría inferir si una cuenta existe. Es una limitación de Supabase Auth (el trabajo lo hace `signUp` en su servidor); no se igualan los tiempos con retardos artificiales en la Server Action, porque habría que ajustarlos a la latencia real de cada entorno, alargarían todos los registros y seguirían filtrando por las variaciones de carga. Mitigación en producción (etapa 10): límites de tasa de Supabase Auth (`sign_in_sign_ups`, por IP) y CAPTCHA de Supabase Auth (hCaptcha/Turnstile) en el registro, que encarecen el muestreo masivo.
- Los tests de autenticación necesitan el Mailpit del Supabase local; contra un proyecto remoto de pruebas (`SUPABASE_TEST_PROJECT_REF`) no podrían leer los correos.

## 5. Patrones de código

**Server Action**

```ts
'use server'
export async function createSubscription(input: unknown): Promise<ActionResult<Subscription>> {
  const parsed = subscriptionSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: 'Datos no válidos', fieldErrors: parsed.error.flatten().fieldErrors }
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { ok: false, error: 'Sesión no válida' }
  // insert sin user_id del cliente; RLS + default auth.uid()
  revalidatePath('/subscriptions')
  return { ok: true, data }
}
```

**Dominio** (`src/lib/domain`)

- `money.ts`: `parseEuroAmount` (texto del formulario → céntimos, sin coma flotante), `toCents`, `fromCents`, `formatEUR`, `formatAmountInput`.
- `billing.ts`: `annualCostCents(amountCents, cycle)` (entero, RN-01), `monthlyFromAnnualCents(annualCents)` (divide entre 12 y redondea half-up; solo para mostrar, RN-04), `summarizeSpending`/`summarizeSubscriptions` (suma de costes anuales de las `active`, total y por categoría, RN-02, RN-03), `getAnchorDay`, `getRenewalDate(startDate, cycle, n)` (RN-05/RN-06 desde el ancla), `isOnBillingCalendar`, `proposeNextBillingDate(startDate, cycle, today)` (primera fecha del calendario ≥ hoy y > inicio), `nearestBillingDate` (sugerencia del error) y `getRenewalIndicator(status, date, today)` (`null` si no es `active`, RN-07). **La fecha almacenada no se avanza al mostrarla** (etapa 5, §11.4): sustituye al antiguo `getNextRenewalDate(..., today)` previsto para avanzarla.
- Regla de agregación (RN-04): se suman siempre costes anuales en céntimos enteros y se divide entre 12 una sola vez, sobre el total, al mostrar. Nunca se suman equivalentes mensuales ya redondeados. El mensual por categoría se redondea por separado, así que la suma de las barras puede diferir del total mensual en hasta 1 céntimo por categoría; el total es la referencia (RN-03).
- `dates.ts`: fechas como texto `YYYY-MM-DD` con aritmética en UTC (independiente de la zona del proceso): `todayInMadrid(now?)`, `addMonthsClamped`, `addDays`, `daysBetween`, `monthsBetween`, `compareIsoDates`, `formatDate` (`dd/mm/aaaa`) y, desde la etapa 7, `formatLongDate` (fecha larga en español).
- Etapa 6: `billing.ts` añade `nextBillingDateAfter(billingPeriod, cycle, anchorDay)` (renovación siguiente a la abonada; solo para **previsualizar**: la fecha la decide la BD con `private.add_billing_period`, con paridad comprobada, §12.10). `payments.ts`: `sumPaymentsCents`, `isDateInRange`, `paymentsInRange`, `sumPaymentsInRange` y `summarizePayments(payments, today)` (pagado este mes, este año, total y número de pagos; sumas en céntimos enteros).
- Etapa 7: `dashboard.ts` con los cálculos del dashboard (indicadores, gasto por categoría, evolución mensual de pagos, próximas renovaciones y vencidas, distribución por estado, últimos pagos y porcentajes), que reutiliza `billing.ts` y `payments.ts` (§13).

## 6. Tema, idioma y UI

- `next-themes` para claro/oscuro/sistema; variables CSS de shadcn/ui. Su `<script>` en línea (aplica el tema antes del primer pintado) solo es ejecutable en el HTML del servidor; en el cliente `ThemeProvider` (`src/components/layout/theme-provider.tsx`) lo declara como bloque de datos (`scriptProps={{ type: "text/plain" }}`), porque React nunca ejecuta un `<script>` creado en el cliente y lo avisa con «Encountered a script tag while rendering React component» cuando el árbol se pinta sin hidratar (en `next dev`, las páginas `notFound()`, §11.8; issue #23, next-themes #385 y #397).
- `<html lang="es">`; textos en español directamente en los componentes (sin librería i18n: un solo idioma).
- Recharts (etapa 7) para el gráfico de anillo de gasto por categoría, con los colores de la categoría, y el de barras de la evolución de pagos; Client Components que reciben datos ya transformados, con tablas como alternativa accesible (§13.6, §13.7).
- Etapa 8: sistema de diseño completo en [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md) (tokens índigo/slate con contraste AA en `globals.css`, componentes, temas, responsive, notificaciones, estados, accesibilidad y mediciones de rendimiento) y auditoría en [UX_AUDIT.md](UX_AUDIT.md). Piezas:
  - Selector de tema `ThemeToggle` (Claro / Oscuro / Sistema) en la cabecera privada y en las pantallas de acceso; preferencia en `localStorage` (next-themes), nunca en Supabase; el render del botón no depende del tema (sin errores de hidratación).
  - Notificaciones con Sonner: un único `<Toaster>` en `src/app/layout.tsx`. El toast de éxito se muestra en el `onSuccess` de cada diálogo (respuesta real `ok: true` de la Server Action) mediante `notifySuccess` (`src/components/shared/action-feedback.tsx`); es el único canal del éxito. Los errores siguen en línea en su formulario o diálogo. Cada llamada a una Server Action desde un diálogo pasa por `callAction` (`src/lib/call-action.ts`): si no hay respuesta (red caída, acción rechazada) devuelve `{ ok: false, error: GENERIC_ERROR_MESSAGE }` y el diálogo lo muestra en línea, abierto y con lo escrito; `redirect()`/`notFound()` se relanzan (`unstable_rethrow`) y `(app)/error.tsx` queda para errores de renderizado. Los formularios de acceso (login, registro, recuperar y restablecer contraseña) siguen el mismo patrón (issue #47): `useAuthForm` (`src/features/auth/components/use-auth-form.ts`) pasa a `useActionState` la acción envuelta en `callAction`, así que sin respuesta muestran el mensaje genérico en línea (`role="alert"`) con lo escrito y el botón disponible para reintentar, y el `redirect()` del login y del cambio de contraseña correctos se conserva. Lógica pura en `src/lib/feedback.ts`.
  - Páginas de error: `not-found.tsx` global (marca, «Ir al inicio», HTTP 404 y `noindex`), `(app)/error.tsx` («Reintentar», dentro del shell) y `global-error.tsx`. No sustituyen a los estados de error de datos de cada página ni capturan `redirect()`/`notFound()`.
  - Marca propia (`BrandMark`, `src/app/icon.svg`) y metadata genérica de enlaces compartidos (Open Graph/Twitter sin imagen) en el layout raíz; las páginas privadas solo tienen títulos genéricos, sin datos financieros ni personales.
  - Iconos de suscripción por iniciales (`SubscriptionAvatar`, `subscriptionInitials` en `features/subscriptions/labels.ts`), sin servicios externos.
  - Los gráficos son `aria-hidden` y sin foco (`rootTabIndex={-1}` en el anillo, detectado por axe).

## 7. Entornos y variables

| Variable | Uso | Público | Archivo local |
|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | URL del proyecto Supabase | Sí | `.env.local` (desarrollo) y `.env.test.local` (pruebas) |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Clave publicable/anon (protegida por RLS) | Sí | `.env.local` y `.env.test.local` |
| `NEXT_PUBLIC_SITE_URL` | URL base para redirecciones de auth | Sí | `.env.local` |
| `SUPABASE_ENV` | Marca de entorno; debe valer `test` para ejecutar pruebas con BD | No (solo tests) | `.env.test.local` |
| `SUPABASE_TEST_PROJECT_REF` | Solo si se usa un proyecto **remoto** exclusivo de pruebas: ref (o lista separada por comas) de los proyectos de pruebas permitidos. Sin ella, la guardia rechaza cualquier URL remota. Supabase local no la necesita | No (solo tests) | `.env.test.local` |
| `SUPABASE_PRODUCTION_PROJECT_REF` | Ref del proyecto de producción (o su URL `https://<ref>.supabase.co`, que se normaliza a la ref); si la URL de pruebas coincide, las pruebas abortan. Recomendada | No (solo tests) | `.env.test.local` |
| `E2E_BASE_URL` | URL contra la que corre Playwright (por defecto `http://localhost:3000`, `DEFAULT_E2E_BASE_URL` de `tests/helpers/test-env.ts`). Si es local, debe llevar puerto explícito (p. ej. `http://localhost:3201`): sin él, la configuración de Playwright aborta con un mensaje claro (issue #17) | No (solo tests) | `.env.test.local` |
| `MAILPIT_URL` | Mailpit del Supabase local, donde los tests de autenticación leen los correos de confirmación y recuperación (por defecto `http://127.0.0.1:54324`; solo se acepta loopback, `tests/helpers/mailpit.ts`) | No (solo tests) | `.env.test.local` |
| `DEV_CHECK_PORT` | Puerto del `next dev` de `npm run test:dev` (por defecto `3100`, `DEFAULT_DEV_CHECK_PORT` de `tests/helpers/test-env.ts`; entero entre 1 y 65535, si no la configuración aborta; nunca el 3000 de `npm run dev`) | No (solo tests) | `.env.test.local` (opcional) |
| `DEV_CHECK_DIST_DIR` | Interna: la fija `playwright.dev.config.ts` (`.next/dev-check`) para que `next.config.ts` use un directorio de compilación y un tsconfig propios en la comprobación del modo dev. No se define a mano | No (solo tests) | — |
| `VERCEL_ENV` | Variable de sistema de Vercel (no se define a mano): con `production`, `next build` comprueba las tres variables de la app (§7.1) | No | — |
| `SMOKE_BASE_URL` | URL pública que comprueba `npm run test:smoke` (obligatoria; https, o http solo en localhost para probar la suite) | No (solo smoke) | Terminal del usuario |
| `SMOKE_DEMO_EMAIL` / `SMOKE_DEMO_PASSWORD` | Opcionales y juntas: cuenta demo para los recorridos con sesión (solo lectura) de la smoke. **Nunca** en un archivo del repositorio ni en `.env*` versionados | No (solo smoke) | Terminal del usuario |

Entornos, claramente separados:

| Entorno | Configuración | Base de datos |
|---|---|---|
| Desarrollo | `.env.local` (plantilla `.env.example`), leído por `next dev`/`next start` | Supabase local (`npx supabase start`, con el seed de §9) o un proyecto de desarrollo; nunca producción |
| Pruebas automatizadas | `.env.test.local` (plantilla `.env.test.example`), generado a partir de `npx supabase status -o env`; en CI lo genera el workflow | **Supabase local** (CLI + Docker), efímero en CI |
| Producción | Variables de entorno de Vercel, solo en el entorno Production (§7.1) | Proyecto Supabase de producción `subscriptionhub-production` (`eu-central-1`, etapa 10): solo migraciones, nunca el seed; datos demo opcionales con `supabase/demo/seed-demo.sql` (§9.4) |

**Es obligatorio un entorno Supabase independiente y aislado para cualquier prueba que interactúe con la base de datos** (`npm run test:integration`, `npm run test:db` y los E2E que usen BD). Desde la etapa 2, el entorno de pruebas oficial es **Supabase local con la CLI** (`supabase` en `devDependencies`, requiere Docker), tanto en local como en CI: no hay ningún proyecto remoto de pruebas. Un proyecto remoto exclusivo de pruebas sigue siendo posible, pero solo si se identifica explícitamente con `SUPABASE_TEST_PROJECT_REF`. **Está prohibido ejecutar pruebas automatizadas contra la base de datos de producción.**

Carga de variables en las pruebas: `npm run test:integration` (`vitest.integration.config.mts`) y `npm run test:e2e` (`playwright.config.ts`) cargan explícitamente `.env.test.local` mediante `loadTestEnvFile` de `tests/helpers/test-env.ts`; **nunca leen `.env.local`** (Vitest se configura con `envDir: false`). Si `.env.test.local` existe, sus valores prevalecen sobre los del proceso.

Guardia (`tests/helpers/test-env.ts`; tests en `tests/unit/test-env.test.ts`, `tests/unit/test-env-edge-cases.test.ts` y `tests/unit/test-env-allowed-target.test.ts`). Los configs de pruebas usan `resolveSupabaseTestEnv`, que aplica dos barreras:

1. `assertSupabaseTestEnv` aborta con un mensaje claro si (1) faltan `SUPABASE_ENV`, `NEXT_PUBLIC_SUPABASE_URL` o `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`; (2) `SUPABASE_ENV` no es `test`; (3) la URL no es válida o un proyecto remoto no usa https (http solo para Supabase local: `localhost`, `127.0.0.1`, `[::1]`); (4) `SUPABASE_PRODUCTION_PROJECT_REF`, si está declarada, no es interpretable (se acepta la ref, letras y dígitos con las mayúsculas normalizadas a minúsculas, o la URL `https://<ref>.supabase.co`), o (5) la URL coincide con esa ref de producción.
2. `assertAllowedSupabaseTestTarget` (identificación explícita del entorno permitido, etapa 2): Supabase local se acepta siempre (no puede ser producción); una URL remota solo se acepta si su ref figura en `SUPABASE_TEST_PROJECT_REF`. Así, aunque se copie por error la URL y la clave de producción con `SUPABASE_ENV=test` y sin declarar la ref de producción, las pruebas abortan.

`test:integration` aplica la guardia siempre; Playwright la aplica siempre que haya configuración de Supabase. El servidor de E2E (`webServer`: `next build` + `next start`) se arranca con `NODE_ENV=test`, con lo que Next.js no carga `.env.local` (comportamiento documentado de Next: con `NODE_ENV=test` solo lee `.env.test.local`, `.env.test` y `.env`; el bundle sigue siendo de producción); además recibe siempre las variables de Supabase validadas por la guardia, o vacías si no hay entorno de pruebas. El `webServer` ejecuta `tests/e2e/web-server.mts` (Node, sin dependencias), que hace `npm run build` + `npm run start` y copia la salida de `next start` a `test-logs/e2e-server.log` (ignorado por git); el `globalTeardown` revisa ese log y **hace fallar la ejecución si el servidor registró algún error** (`tests/e2e/helpers/server-log.ts`: líneas con `⨯`, `Error:`, `TypeError:`, errores no capturados…), porque Playwright no expone la salida del `webServer` a los tests. Solo se toleran avisos esperados de una lista cerrada (el `console.warn` de `@supabase/ssr` ante las cookies manipuladas que envían los E2E de seguridad y, desde H9, el aviso del registro ante el `over_email_send_rate_limit` que provoca el E2E que repite el registro de una cuenta pendiente, §4.4), que se cuentan aparte. El `globalTeardown` ejecuta siempre la limpieza de cuentas y la revisión del log (`runTeardownSteps`, `tests/helpers/teardown-steps.ts`): si fallan las dos, el error final (`AggregateError`) incluye ambos mensajes en lugar de ocultar el de la limpieza (H10 issue #7; igual en el de `test:dev`, que además restaura `next-env.d.ts`). `tests/unit/playwright-config.test.ts` verifica que el `webServer` usa `NODE_ENV=test` y recibe las variables de Supabase, y `tests/unit/next-env-loading.test.ts` fija ese comportamiento de Next (`@next/env`, declarada en `devDependencies` con la misma versión exacta que `next`).

**Comprobación del modo dev** (`npm run test:dev`, issue #9). La validación de navegación instantánea de Cache Components y otros insights de Next.js («Error Type: Instant», `blocking-prerender-dynamic`) solo existen en `next dev` (overlay, log del servidor y consola del navegador); los E2E corren contra el build de producción y no los ven. `playwright.dev.config.ts` arranca `next dev` (`tests/dev/dev-server.mts`, que recibe el puerto como argumento obligatorio: `DEV_CHECK_PORT` o 3100, resuelto con `resolveDevCheckPort`) con las mismas garantías que el servidor de E2E (`NODE_ENV=test`, así que no carga `.env.local`; variables de Supabase validadas por la guardia; limpieza de cuentas de la suite) y `tests/dev/dev-validation.spec.ts` recorre todas las rutas: sin sesión (públicas, `/` y redirección de las privadas) y con sesión (login, navegación cliente por la barra lateral en ambos sentidos, carga directa de cada ruta privada, `/`, `/login` y `/register` → `/dashboard`, `/reset-password` y cierre de sesión; desde la issue #23, también las páginas «no encontrado»: las de los detalles con una id inexistente, ajena y mal formada, en carga directa y navegación cliente, y el 404 global de una ruta inexistente, con y sin sesión, en carga directa). Falla si la consola del navegador recibe un `console.error` (salvo los de la lista cerrada `EXPECTED_BROWSER_CONSOLE_ERRORS` de `dev-log.ts`, hoy vacía, donde cada entrada exige el texto exacto **y** la URL de origen del mensaje y nunca excusa un insight; H12 issue #7. El «Failed to load resource … 404 (Not Found)» del propio documento de una página «no encontrado» —en `next dev` el `notFound()` responde HTTP 404, §11.8— solo se admite en los tests que la visitan a propósito y para la URL exacta visitada: `consoleWatch.expectNotFoundDocument(path)` añade `notFoundDocumentError(url)` a la lista de ese test; en el resto del recorrido ningún 404 se excusa), un error no capturado o un insight de Next.js (cada test espera a que la página quede en silencio, con plazo máximo) y, en el `globalTeardown` (`tests/dev/global-teardown.ts`), si el log de `next dev` (`test-logs/dev-server.log`) contiene errores o insights (`findDevServerErrors` de `tests/dev/helpers/dev-log.ts`: lo mismo que `findServerErrors` más las líneas con `Instant`, `blocking-prerender-dynamic` o `nextjs.org/docs/messages/`). No duplica los E2E funcionales: solo recorre rutas, con un worker y sin reintentos (un aviso no debe quedar oculto por un reintento). Para poder ejecutarse con un `npm run dev` en marcha (que bloquea `.next/dev`), `next.config.ts` usa, **solo si existe `DEV_CHECK_DIST_DIR`**, ese directorio de compilación (`.next/dev-check`) y el tsconfig `tsconfig.dev-check.json` (extiende `tsconfig.json` e incluye los tipos de ese directorio; así `next dev` no reescribe el `tsconfig.json` versionado); sin la variable la configuración es la de siempre. `next dev` también reescribe `next-env.d.ts` (ignorado por git): el servidor de la comprobación guarda el original y el teardown lo restaura. Regresión unitaria: `tests/unit/dev-check.test.ts`.

Las pruebas solo usan la clave publicable, nunca `service_role` ni la `SECRET_KEY` local: cada test crea sus propios usuarios con email único (`shub-it-<etiqueta>+<timestamp>-<aleatorio>@example.test`) mediante `signUp`, confirma la cuenta con el enlace real que Supabase Auth entrega en el Mailpit local (`token_hash` + `verifyOtp`, igual que `/auth/confirm`; etapa 3, confirmación de correo activada, §4.6) e inicia sesión con `signInWithPassword`, y opera con la sesión de cada usuario.

### 7.1 Variables de producción (etapa 10)

Producción usa solo `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` y `NEXT_PUBLIC_SITE_URL`, definidas en Vercel **solo para el entorno Production** ([DEPLOYMENT.md](DEPLOYMENT.md) §6.3). Ninguna es secreta (la clave publicable está protegida por RLS) y nunca se añade `service_role` ni la clave secreta.

- **Comprobación en el build** (`src/lib/production-env.ts`, tests en `tests/unit/production-env.test.ts`): `next.config.ts`, en la fase `PHASE_PRODUCTION_BUILD` y solo si `VERCEL_ENV=production`, detiene el build con `ProductionEnvError` y un mensaje que enumera cada problema: variable ausente o vacía, URL de Supabase o del sitio que no es https válida, o clave pública que en realidad es secreta (`sb_secret_…` o un JWT con `role: service_role`). Si todo es correcto, escribe en el log del build `[configuración] Variables de producción validadas (VERCEL_ENV=production): …` (solo nombres de variables, nunca valores), que permite confirmar en Vercel que la comprobación se ejecutó (depende de que Vercel exponga las variables de sistema; DEPLOYMENT §6.3, PRODUCTION_CHECKLIST §2). En desarrollo, en la CI (cuyo build no define estas variables), en los E2E (`http://localhost`) y en las vistas previas no se comprueba nada ni se escribe esa línea.
- **CSP**: `connect-src` se calcula en el build con el origen de `NEXT_PUBLIC_SUPABASE_URL` (§14.1); con el valor de producción queda `connect-src 'self' https://<ref>.supabase.co`. Lo comprueba la smoke de producción.
- **`NEXT_PUBLIC_SITE_URL`**: con la URL https pública, `getSiteUrl()` construye los `redirectTo` de Auth y la cookie de sesión lleva `Secure` (§4.8).
- Las `NEXT_PUBLIC_*` se incrustan en el build: cambiarlas exige volver a desplegar.

Ya no hay secretos de Supabase en GitHub: CI no depende de ningún proyecto remoto (§8). Las claves del Supabase local (de demostración, iguales en todas las instalaciones de la CLI) tampoco se versionan: cada desarrollador las obtiene con `npx supabase status -o env`.

## 8. CI/CD

- GitHub Actions (`.github/workflows/ci.yml`), disparadores: `push` a `develop` y `main`, y `pull_request` hacia `develop` y `main`. Tres jobs independientes; ninguno se omite.
- Job `quality`: `npm ci` → lint → typecheck → format:check → test (unitarios) → test:coverage → build.
- Job `integration` (**obligatorio**, sin `if`): `npm ci` (instala la CLI `supabase` fijada en `package.json`) → `npx supabase start -x studio,imgproxy,storage-api,realtime,edge-runtime,logflare,vector,supavisor` (Postgres, Auth, PostgREST, Kong, pg-meta y Mailpit, necesario desde la etapa 3 porque la confirmación de correo está activada; stdout descartado porque incluye las claves locales) → `npx supabase db reset` (migraciones y seed desde cero) → `npx supabase db lint --schema public --fail-on warning` → `npm run test:db` (pgTAP) → `npm run db:types` + `git diff --exit-code src/types/database.ts` (tipos al día) → genera `.env.test.local` desde `npx supabase status -o env` (URL, clave publicable y `MAILPIT_URL`; enmascara con `::add-mask::` todas las claves y secretos, no imprime nada y borra el archivo temporal) → `npm run test:integration` → `npx supabase stop --no-backup` (siempre). Si cualquier paso falla (Docker, CLI, migración, tests), el job y el workflow fallan.
- Job `e2e` (**obligatorio** desde la etapa 3, sin `if`; Chromium): `npm ci` → Supabase local con Mailpit (mismos servicios que `integration`) → `npx supabase db reset` → genera `.env.test.local` igual que `integration` → `npx playwright install --with-deps chromium` → `npm run test:e2e` (compila y arranca la app con `NODE_ENV=test`; `E2E_BASE_URL` y `NEXT_PUBLIC_SITE_URL` = `http://localhost:3000`) → `npm run test:dev` (comprobación del modo dev, §7: `next dev` en el puerto 3100 contra el mismo Supabase local; con `if: ${{ !cancelled() && steps.playwright-install.outcome == 'success' }}`, así que se ejecuta aunque fallen los E2E —el job falla igualmente— siempre que el entorno se haya preparado; H11 issue #7) → publica `playwright-report/` y `playwright-report-dev/` como artefactos → `npx supabase stop --no-backup` (siempre). Producción nunca se toca.
- El job `check-secrets` de la etapa 1 se ha **eliminado**: existía para decidir si había secretos de un proyecto remoto de pruebas y exigir `SUPABASE_PRODUCTION_PROJECT_REF`; con Supabase local en el runner no hay secretos que comprobar y la integración ya no puede omitirse.
- Scripts (`package.json`): `dev`, `build`, `start`, `lint`, `typecheck` (`next typegen && tsc --noEmit`), `format` / `format:check` (Prettier), `test` = Vitest solo sobre `tests/unit/` (no necesita red ni credenciales); `test:coverage` = lo mismo con `@vitest/coverage-v8` y dos umbrales del 90 % de líneas: uno global sobre todos los módulos medidos y otro **solo sobre `src/lib/domain/`** (etapa 9, QA-010: el dominio no puede quedar por debajo aunque el resto lo compense). Se miden `src/lib/domain/`, los módulos puros de autenticación (`src/features/auth/schemas.ts`, `routes.ts`, `errors.ts`, `src/lib/site-url.ts` y `src/lib/supabase/cookie-options.ts`, etapa 3), `src/lib/validation.ts`, los de categorías (`src/features/categories/schemas.ts`, `errors.ts`, `filters.ts`, `colors.ts` y `defaults.ts`, etapa 4), los de suscripciones (`src/features/subscriptions/schemas.ts`, `errors.ts`, `filters.ts`, `status.ts` y `labels.ts`, etapa 5; `latest.ts`, etapa 10), los de pagos (`src/features/payments/schemas.ts`, `errors.ts` y `filters.ts`) y `src/lib/supabase/fetch-all.ts` (etapa 6), los del dashboard (`src/features/dashboard/labels.ts` y `model.ts`, etapa 7), `src/lib/feedback.ts` y `src/lib/call-action.ts` (etapa 8), `src/lib/security-headers.ts` (etapa 9) y `src/lib/production-env.ts` (etapa 10); la lista está en `vitest.config.mts`; `test:integration` = Vitest sobre `tests/integration/` (carga `.env.test.local`, aplica la guardia; falla con un mensaje claro si falta la configuración); `test:db` = `supabase test db` (pgTAP, `supabase/tests/database/`); `db:types` = `supabase gen types typescript --local --schema public > src/types/database.ts && prettier --write src/types/database.ts`; `test:e2e` = Playwright (compila y arranca la app si `E2E_BASE_URL` es local). `test:dev` = Playwright con `playwright.dev.config.ts` contra `next dev` (§7, issue #9). `test:smoke` = Playwright con `playwright.smoke.config.ts` contra la URL pública (etapa 10; no se ejecuta en la CI).
- Vercel conectado al repositorio: despliegue de producción desde la rama `main` (etapa 10, [DEPLOYMENT.md](DEPLOYMENT.md) §6). GitHub Actions no despliega ni recibe secretos de producción.
  - `vercel.json` contiene solo `git.deploymentEnabled` con `"**": false` y `"main": true` (minimatch; si una rama cumple varias reglas y una es `true`, se despliega): solo `main` genera despliegues automáticos. Como no hay un Supabase remoto aislado para vistas previas, las variables de producción se definen solo para el entorno Production y las vistas previas quedan protegidas por Vercel Authentication (Standard Protection). Alternativa en el panel: Ignored Build Step «Only build production».
  - Región de las funciones: `fra1` (Frankfurt), junto a Supabase `eu-central-1`; el plan Hobby admite una región elegible en Settings → Functions (por defecto `iad1`). Se fija en el panel, no en `vercel.json`.
  - Node.js 24 (`"engines": { "node": "24.x" }` en `package.json`, que Vercel aplica por encima del ajuste del panel), la misma versión que la CI.
- Smoke de producción (`npm run test:smoke`, `tests/smoke/`, `playwright.smoke.config.ts`): no destructiva, contra `SMOKE_BASE_URL`, fuera de `test:e2e` y de la CI; sin servidor propio, sin `globalSetup` ni archivos `.env`, sin trazas ni informe HTML ([DEPLOYMENT.md](DEPLOYMENT.md) §10).

## 9. Supabase local, migraciones, tipos, seed y decisiones de modelo de datos (etapa 2)

### 9.1 Supabase local

- CLI `supabase` como `devDependency` con versión exacta (3.5.0): `npx supabase …` usa siempre la misma versión en local y en CI.
- `supabase/config.jsonc` (formato de la CLI 3.x, equivalente al antiguo `config.toml`), versionado y sin secretos (los valores sensibles de proveedores externos usan `env(...)` y están desactivados). Ajustes del proyecto: `project_id = subscriptionhub`; `auth.email.enable_confirmations = true` (etapa 3; en la etapa 2 estaba desactivada: los tests confirman ahora cada cuenta con el correo real de Mailpit, sin `service_role`); plantillas de correo en `supabase/templates/`; `auth.minimum_password_length = 8` (RF-01.1); `auth.site_url = http://localhost:3000` y redirecciones a `/auth/confirm`; `auth.rate_limit.sign_in_sign_ups`, `email_sent` y `token_verifications = 1000` (solo local: cada ejecución de los tests registra, confirma e inicia sesión con muchos usuarios desde la misma IP; detalle en §4.6); `api.auto_expose_new_tables = false` (los privilegios se conceden solo en las migraciones); Realtime, Storage, Edge Functions y Analytics desactivados (no se usan). Studio (`http://127.0.0.1:54323`) y Mailpit siguen disponibles en local.
- `supabase/.gitignore` (generado) excluye `.branches`, `.temp` y archivos `.env` de la carpeta.
- Comandos: `npx supabase start` (arranca y aplica migraciones + seed la primera vez), `npx supabase db reset` (recrea la BD desde cero: migraciones + seed), `npx supabase status -o env` (URL y clave publicable para `.env.test.local`/`.env.local`), `npx supabase stop`.

### 9.2 Migraciones

- SQL versionado en `supabase/migrations/<timestamp>_<nombre>.sql`; nunca cambios manuales sin migración. Etapa 2: `20261201120000_initial_schema.sql` (enums, función `set_updated_at`, tablas, checks, índices, triggers, privilegios y políticas RLS). Etapa 4: `20261202120000_default_categories.sql` (esquema `private`, funciones y trigger de las categorías predeterminadas, D16, §10.5); no modifica la migración inicial ni el esquema `public`, así que los tipos generados no cambian.
- Crear una nueva: `npx supabase migration new <nombre>`, escribir el SQL, `npx supabase db reset` para aplicarla desde cero, `npm run db:types` para regenerar los tipos y versionar ambos.
- Producción (etapa 10): `npx supabase db push --remote=<ref>` aplica solo las migraciones (en la CLI 3.x `db push` actúa sobre el Supabase local salvo con `--remote`; siempre con `--dry-run` antes). **Nunca** se usa `--include-seed` ni `db reset` contra producción. Un error se corrige con una migración nueva: revertir Vercel no revierte migraciones ([DEPLOYMENT.md](DEPLOYMENT.md) §4 y §11).

### 9.3 Tipos TypeScript

- `src/types/database.ts` se **genera** desde el esquema real del Supabase local (`npm run db:types`) y se versiona formateado con Prettier. No se editan ni duplican tipos a mano: el resto del código usa `Database`, `Tables<"…">`, `TablesInsert<"…">`, `Enums<"…">` y `Constants`.
- Tras cada migración: `npx supabase db reset && npm run db:types`. CI regenera los tipos y falla si difieren de los versionados.
- `numeric(10,2)` se expone como `number` en JSON. El dominio convierte a céntimos enteros (`Math.round(amount * 100)`, RN-04) en cuanto lee un importe y vuelve a euros con dos decimales solo al escribir.
- Clientes tipados con `Database`: `src/lib/supabase/server.ts` (`createServerClient` de `@supabase/ssr` con `cookies()` asíncrono de Next 16; para Server Components, Server Actions y Route Handlers) y `src/lib/supabase/client.ts` (`createBrowserClient`, Client Components). Ambos leen la configuración pública con `getSupabasePublicEnv` (`src/lib/supabase/env.ts`), que falla con un mensaje en español si falta. El proxy de refresco de sesión (`src/lib/supabase/proxy.ts` + `src/proxy.ts`) se añadió en la etapa 3 (§4).

### 9.4 Seed (solo desarrollo y pruebas)

`supabase/seed.sql`, aplicado por `npx supabase db reset` en el Supabase local. Fechas fijas, reproducible.

- Dos usuarios ficticios independientes: `ana@example.test` y `bruno@example.test`, contraseña común `subscriptionhub-demo` (ficticia, solo local). Se insertan directamente en `auth.users` + `auth.identities` con la contraseña cifrada con bcrypt (`extensions.crypt(..., gen_salt('bf'))`), con el mismo formato que crea Supabase Auth (tokens vacíos en lugar de NULL, identidad `email`). Se eligió SQL frente a un script con `auth.signUp` porque se aplica solo con `db reset`, no necesita la API en marcha, permite UUID fijos y no requiere `service_role`. Verificado: ambos inician sesión con `signInWithPassword` y cada uno ve solo sus datos.
- Por usuario: las 10 categorías predeterminadas, que desde la etapa 4 no inserta el seed sino el trigger `on_auth_user_created_default_categories` al insertar cada cuenta en `auth.users` (D16; mismos nombres en ambos usuarios; insertarlas también en el seed violaría el índice único). Las suscripciones usan 4 de ellas (Entretenimiento, Música, Productividad e Inteligencia artificial). Resultado de `db reset`: 2 cuentas, 20 categorías, 13 suscripciones y 13 pagos (antes de la etapa 4: 8/13/13). Suscripciones de las 4 periodicidades y los 3 estados, una sin categoría y otra con inicio futuro; casos de fin de mes (ancla 31 → 31/12, ancla 30/31 trimestral → 28/02, ancla 31 semestral → 30/04, ancla 29 anual desde un 29/02 → 28/02); historial de pagos, incluidos importes que difieren del precio actual (subidas de precio) y un pago de una suscripción ya cancelada.
- El seed nunca se aplica en producción (§9.2). Los tests de integración no dependen de él: crean sus propios usuarios y datos.
- **Datos de demostración de producción (etapa 10)**: `supabase/demo/seed-demo.sql`, distinto del seed y fuera de las migraciones. Lo ejecuta una persona como `postgres` (SQL Editor o psql) con `set local subscriptionhub.demo_email = '<email>'` delante, en una sola transacción (psql con `--single-transaction`), para que el email no quede fijado en la sesión si el script falla (H3 etapa 10); recibe el email de una cuenta existente y confirmada (falla si falta, no existe, hay varias o no está confirmada) y no toca ninguna otra. Es idempotente (si la cuenta ya tiene suscripciones no hace nada y lo indica; nunca borra), reutiliza las categorías predeterminadas añadiendo solo las que falten y crea 9 suscripciones con fechas relativas a hoy (Europe/Madrid): 4 periodicidades, 3 estados, renovaciones a ≤ 7 días, a ≤ 30 días y una vencida, y pagos en los últimos 6 meses (también de la pausada y la cancelada, algunos con el precio anterior). La primera renovación sale de `private.add_billing_period` y cada pago se registra con `register_subscription_payment` (con `request.jwt.claims` de la cuenta, local a la transacción), así que respeta las mismas reglas que la app. Todo ocurre en una sentencia (una función `pg_temp`, sin objetos permanentes), sin desactivar RLS (`postgres` tiene BYPASSRLS en Supabase), triggers ni restricciones, y termina con una autocomprobación. Pruebas: `tests/integration/demo-seed.test.ts` (lo ejecuta dos veces con el `psql` del contenedor local: idempotencia, invariantes del calendario, dashboard con datos y otras cuentas intactas) y `tests/unit/demo-seed.test.ts`. Uso en [DEPLOYMENT.md](DEPLOYMENT.md) §9.

### 9.5 Tests de base de datos

- `npm run test:integration` (`tests/integration/`): integridad y seguridad con clientes reales (dos usuarios autenticados y un cliente anónimo, clave publicable). Ver `TESTING_GUIDELINES.md` §3.
- `npm run test:db` (`supabase/tests/database/*.test.sql`, pgTAP): se ejecuta como `postgres` dentro de una transacción que se deshace; verifica catálogo (RLS y FORCE RLS, políticas por operación solo para `authenticated`, privilegios de `anon`/`service_role`, ninguna función `SECURITY DEFINER` en `public` y, desde la etapa 4, que la única de `public`/`private` es la del trigger de categorías predeterminadas, con `search_path` vacío, propiedad de `postgres` y sin `EXECUTE` ni `USAGE` del esquema para los roles de la API —desde la etapa 6, más `public.register_subscription_payment` (D17), con `EXECUTE` solo para `authenticated`; `payments_register.test.sql` prueba además su atomicidad con un trigger temporal que fuerza el fallo de la actualización—; índices, enums) y lo que requiere privilegios: que borrar una cuenta de `auth.users` con categorías, suscripciones y pagos funciona en cascada, que borrar una categoría usada o una suscripción con pagos falla y que crear una cuenta crea sus 10 categorías predeterminadas, que reejecutar la inicialización no duplica nada y que una predeterminada eliminada no se recrea al actualizar la cuenta (D16). Sin `service_role`.

### 9.6 Decisiones de modelo de datos (etapa 2)

Requisitos fijados por el usuario en la etapa 2; prevalecen sobre el modelo aprobado en la etapa 0.

| ID | Decisión | Justificación |
|---|---|---|
| D1 | `billing_cycle` = `monthly`, `quarterly`, `semiannual`, `yearly` (sustituye `annual`); estados `active`, `paused`, `cancelled` | Nomenclatura pedida por el usuario; coherente con `monthly`. En la interfaz se sigue mostrando "anual" |
| D2 | Una categoría en uso no se puede eliminar (sustituye a "sus suscripciones quedan Sin categoría"). `category_id` sigue siendo NULL para "Sin categoría". `unique (id, user_id)` en `categories` + FK compuesta `subscriptions(category_id, user_id) → categories(id, user_id)` MATCH SIMPLE | Evita cambios silenciosos en las suscripciones. La FK compuesta impide **a nivel relacional** asociar una categoría de otro usuario (además de RLS); con MATCH SIMPLE, `category_id` NULL no se comprueba |
| D3 | Una suscripción con pagos no se puede eliminar (sustituye a "eliminar una suscripción elimina sus pagos"); el usuario la cancela o elimina antes los pagos explícitamente. `unique (id, user_id)` en `subscriptions` + FK compuesta `payments(subscription_id, user_id) → subscriptions(id, user_id)` | El historial de pagos no se pierde por accidente. El pago siempre pertenece al mismo usuario que su suscripción |
| D2/D3 | `ON DELETE NO ACTION` (no `RESTRICT`) en ambas FK compuestas; `user_id` de las tres tablas con `ON DELETE CASCADE` hacia `auth.users` | Borrar la cuenta debe borrar todos sus datos. `RESTRICT` se comprueba en el momento, de modo que el borrado en cascada de un usuario podría fallar según el orden en que PostgreSQL dispare las cascadas de cada tabla (en la prueba local de esta etapa funcionó, pero depende de ese orden interno); `NO ACTION` se comprueba al final de la sentencia, cuando la cascada ya ha borrado también los pagos y las suscripciones, así que funciona siempre. Para el usuario, borrar una categoría usada o una suscripción con pagos sigue fallando con `23503`. Verificado en local (`npm run test:db` y `psql`) |
| D4 | `amount numeric(10,2)`, `> 0` y `<= 99999.99`; `currency char(3) not null default 'EUR' check (currency = 'EUR')` | Precisión exacta en BD. El dominio trabaja en céntimos enteros (RN-04): `amount` 13.99 ≡ 1399 céntimos. Nota: `numeric(10,2)` redondea un tercer decimal en lugar de rechazarlo; la validación de "máx. 2 decimales" es responsabilidad de Zod |
| D5 | `next_billing_date date not null` y `billing_anchor_day smallint not null` (1–31). Checks: ancla = día de `start_date`; `next_billing_date >= start_date`; día de `next_billing_date` = `least(ancla, último día de su mes)`; además, `next_billing_date` cae en un mes del calendario de la periodicidad | Permite ordenar/filtrar por próxima renovación en SQL (índice `(user_id, next_billing_date)`). El ancla permite recuperar el día original tras un mes corto (31/01 → 29/02 → 31/03), algo imposible si solo se guardara la fecha. Las checks son inmutables (`date_trunc` sobre `timestamp`, sin zona horaria) y no dependen de "hoy". Evaluación: (a) cambiar `start_date` o `billing_cycle` obliga a recalcular `billing_anchor_day` y `next_billing_date` en la misma actualización (la app lo hará siempre desde el dominio, etapa 5); (b) la BD no puede garantizar que la fecha almacenada sea la **primera** ≥ hoy (dependería de la fecha actual), por eso al mostrar se avanza con RN-06 si es anterior a hoy; (c) para `paused`/`cancelled` la columna conserva su último valor pero no se muestra (RN-07). La check de calendario es un añadido sobre lo pedido: impide fechas fuera de ciclo (p. ej. trimestral a +1 mes) sin coste para la app, que siempre calcula desde el ancla |
| D6 | `description text null` (≤ 500, sustituye a `notes`) y `website_url text null` (≤ 2048, `http`/`https`) en `subscriptions`. Se mantienen `cancelled_at`, la check RN-09 y el nombre `char_length(trim(name)) between 1 and 100` | Datos pedidos por el usuario. Solo se aceptan esquemas http/https para que un enlace no pueda ser `javascript:` |
| D7 | `payments`: `id`, `user_id`, `subscription_id`, `amount numeric(10,2)` (> 0, ≤ 99.999,99), `payment_date date` (sustituye `paid_at`), `billing_period date`, `notes` (≤ 500), `created_at`. `unique (subscription_id, billing_period)`. Sin `updated_at` | Se mantiene `user_id`: simplifica las políticas RLS (sin subconsulta para leer) y es parte de la FK compuesta que garantiza la misma propiedad que la suscripción. El importe es histórico (no cambia si cambia el precio). La unicidad impide registrar dos pagos para la misma renovación. Los pagos no se editan (RF-04), así que `updated_at` no aporta. El límite superior (≤ 99.999,99) es un añadido por coherencia con las suscripciones. RN-10 sigue en Zod |
| D8 | `categories`: nombre `char_length(trim(name)) between 1 and 50`, color `^#[0-9a-f]{6}$`, único `(user_id, lower(name))`, `updated_at` con trigger | Ya aprobado; la paleta concreta (RF-02.6) se valida en Zod para poder cambiarla sin migración. Etapa 4: Zod admite además colores personalizados (§10.3), sin cambiar la BD |
| D9 | RLS + FORCE RLS en las 3 tablas; políticas separadas por operación para `authenticated` con `user_id = (select auth.uid())` en `using` y `with check`; propiedad cruzada (RN-12); sin privilegios para `anon` (ni `service_role`); sin `SECURITY DEFINER`; `user_id default auth.uid()`; trigger `set_updated_at` con `search_path` vacío | Mínimo privilegio. `FORCE` no rompe nada: las migraciones y el seed se ejecutan con roles con `BYPASSRLS` (`postgres`, `supabase_admin`) y las comprobaciones de FK no pasan por RLS; aporta defensa en profundidad si en el futuro el propietario fuera un rol sin `BYPASSRLS`. Retirar los privilegios a `service_role` hace que, aunque se filtrara su clave, no pueda leer estas tablas por la API (el proyecto no la usa). Etapa 4: "sin `SECURITY DEFINER`" tiene una única excepción acotada, D16; etapa 6: una segunda, D17; etapa 12: las dos funciones del modo demo, D19 |
| D10 | Índices: `categories (user_id, lower(name))` único y `(id, user_id)` único; `subscriptions (user_id, status)`, `(user_id, category_id)`, `(user_id, next_billing_date)`, `(id, user_id)` único; `payments (user_id, payment_date desc)`, `(subscription_id, billing_period)` único | Cubren los filtros previstos. Todas las FK tienen índice de soporte: `user_id` (prefijo de un índice en cada tabla), `subscriptions(category_id, user_id)` por `(user_id, category_id)` y `payments(subscription_id, user_id)` por el prefijo `subscription_id` del único |
| D11 | Supabase local con la CLI como entorno de desarrollo y de pruebas (§9.1); `.env.test.local` apunta a `http://127.0.0.1:54321` con la clave publicable local; guardia ampliada con identificación explícita del destino (§7) | Aislado, gratuito y reproducible; sin servicios externos. Nunca `service_role` |
| D12 | Tipos generados (`npm run db:types`), versionados y comprobados en CI; clientes tipados (§9.3) | Una sola fuente de verdad: el esquema real |
| D13 | Seed SQL reproducible solo para local (§9.4) | Ver §9.4 |
| D14 | Tests de integración reales con dos usuarios y un cliente anónimo + pgTAP para lo que requiere privilegios (§9.5) | Verificación con los permisos reales, sin mocks ni clientes administrativos |
| D15 | CI con `integration` obligatorio sobre Supabase local en el runner; `check-secrets` eliminado (§8) | La integración no puede omitirse y no depende de secretos |
| D16 | (Etapa 4) Categorías predeterminadas por cuenta: trigger `after insert on auth.users` → `private.handle_new_user_default_categories()` (`SECURITY DEFINER`, única excepción a D9) → `private.create_default_categories(uuid)` (`on conflict do nothing` sobre `(user_id, lower(name))`) | Ver §10.5: es el único momento seguro y atómico (misma transacción que el registro), no recrea categorías eliminadas, no duplica ante reejecuciones o concurrencia y no expone nada a la API ni necesita claves administrativas |
| D17 | (Etapa 6) Registro de pagos con una función `SECURITY DEFINER` `public.register_subscription_payment` (segunda y última excepción a D9 junto con D16): bloquea la suscripción (`for update`), comprueba sesión, propiedad, estado activo, renovación pendiente, duplicado, importe, fechas y notas, inserta el pago y avanza `next_billing_date` un periodo, todo en una transacción. Errores `P0001` con códigos estables en inglés | Registrar un pago y avanzar la renovación debe ser atómico y no manipulable: con `SECURITY INVOKER` el usuario necesitaría `insert` en `payments` y `update` de `next_billing_date`, y por la API podría registrar pagos sin avanzar la renovación (o avanzarla sin pago). El bloqueo serializa las peticiones concurrentes (una sola registra; el resto ve que el periodo ya no está pendiente). Ver §12.3 |
| D19 | (Etapa 12, ADR-15) Modo demo con usuarios anónimos de Supabase Auth: `public.create_demo_data()` (`SECURITY DEFINER`, sin argumentos, solo `auth.uid()` y solo cuentas anónimas, idempotente, `EXECUTE` solo para `authenticated`) y `private.purge_expired_demo_users()` (`SECURITY DEFINER`, sin `EXECUTE` para los roles de la API, programada con `pg_cron`) | La RLS permitiría al propio usuario crear sus suscripciones y registrar sus pagos (con la función de D17), pero la RPC necesita además dos cosas que `authenticated` no tiene, a propósito: leer `auth.users.is_anonymous` (fuente autoritativa de que la cuenta es anónima, además del claim del JWT) y reponer las categorías con `private.create_default_categories` (esquema no expuesto). Está acotada como D17: sin argumentos, solo `auth.uid()`, `search_path` vacío. La limpieza borra de `auth.users`, que ningún rol de la API puede tocar. Ver §15 |
| D18 | (Etapa 6) Los pagos no se editan ni se eliminan (sustituye a RF-04.4): `revoke insert, update, delete on payments from authenticated`; se conservan las políticas como defensa en profundidad. Consecuencia: una suscripción con pagos solo se puede cancelar | Los pagos son un historial contable: borrarlos o editarlos rompería la coherencia con `next_billing_date` (que avanzó al registrarlos) y el gasto real registrado. Las anulaciones o devoluciones quedan fuera de alcance |

## 10. Categorías (etapa 4)

Gestión de categorías en `/categories` (RF-02, RN-11, RN-12). Es el primer módulo de negocio y fija el **patrón reutilizable** para suscripciones y pagos (etapas 5–6): misma separación de archivos, mismo flujo de Server Action, misma traducción de errores y mismos componentes compartidos, sin repositorios genéricos ni capas extra.

### 10.1 Módulo `src/features/categories/`

| Archivo | Tipo | Contenido |
|---|---|---|
| `colors.ts` | Puro | Paleta de 9 colores con nombre en español (`CATEGORY_COLORS`), gris reservado de "Sin categoría" (`UNCATEGORIZED_COLOR = #94a3b8`), color por defecto, `normalizeHexColor`, `isPaletteColor`, `getColorLabel` |
| `defaults.ts` | Puro | `DEFAULT_CATEGORIES`: referencia tipada de las 10 predeterminadas (las inserta la BD, §10.5); un test unitario comprueba que coincide con la migración |
| `schemas.ts` | Puro | Esquemas Zod de nombre, color, id, creación, edición y eliminación, campos permitidos por operación y mensajes en español |
| `errors.ts` | Puro | `getCategoryErrorMessage(error, operation)`: traducción segura de códigos de PostgreSQL/PostgREST a mensajes fijos |
| `filters.ts` | Puro | Búsqueda sin mayúsculas ni acentos, orden alfabético en español (`Intl.Collator('es')`), URL con `?q=`, comprobación de nombre repetido para la interfaz, textos de contadores |
| `types.ts` | Tipos | `CategoryListItem` (con `subscriptionCount`) y `CategorySummary` |
| `queries.ts` | Servidor | `listCategories(userId)`: lectura para Server Components |
| `actions.ts` | Server Actions | `createCategory`, `updateCategory`, `deleteCategory` |
| `components/` | UI | `categories-view` (buscador, contador, tarjetas, menú de acciones, estados vacío y sin resultados), `category-form-dialog` (formulario reutilizado para crear y editar), `color-picker`, `color-swatch`, `delete-category-dialog`, `categories-skeleton` (carga) y `categories-error` (error con reintento) |

Compartidos (reutilizables por las etapas siguientes): `src/lib/validation.ts` (`validateInput`, `FieldErrors`; antes en `features/auth/schemas.ts`, que lo reexporta), `src/components/shared/form-alert.tsx` (antes en `features/auth/components/`), `src/components/shared/confirm-dialog.tsx` (confirmación de acciones destructivas) y los primitivos `src/components/ui/dialog.tsx` y `alert-dialog.tsx` (shadcn/ui sobre Base UI, ya instalado; sin dependencias nuevas). Los módulos puros tienen cobertura ≥ 90 % (`test:coverage`).

### 10.2 Lectura y listado

- `/categories` (Server Component) declara `instant = false`, llama a `requireUser("/categories")` antes de renderizar nada, lee `?q=` de `searchParams` y muestra los datos dentro de `<Suspense>` con un esqueleto de carga (`categories-skeleton`). Si la consulta falla, muestra un mensaje fijo con "Reintentar" (`router.refresh()`).
- **Sin N+1**: `listCategories` hace **una sola petición** a PostgREST, `select("id, name, color, subscriptions(count)")` filtrada por el `user_id` de la sesión: la relación embebida `subscriptions(count)` usa la FK compuesta `subscriptions_category_fk` y devuelve el agregado por categoría en la misma consulta, también sujeta a RLS. Se descartó una vista con `security_invoker` porque la relación embebida basta y no añade objetos a la BD. Verificado en el log de acceso de Kong del Supabase local: una sola `GET /rest/v1/categories?select=…subscriptions(count)…` por carga y ninguna petición a `subscriptions` por categoría.
- Orden alfabético en español sin distinguir mayúsculas ni acentos (`sortCategoriesByName`, igual en servidor y cliente; el `order` de SQL depende de la collation de la BD).
- **Búsqueda** (C4): el filtrado se hace en el cliente sobre las categorías ya cargadas (pocas por usuario; respuesta inmediata) con `filterCategoriesByName` (contiene, sin mayúsculas ni acentos, como RF-06.1), y el texto se refleja en la URL (`?q=`) con `window.history.replaceState`, que Next sincroniza con su router sin volver a pedir la página. La URL es compartible y al recargarla el servidor pasa `q` como valor inicial (coherente con RF-06.4, etapa 5). Contador "N categorías" / "N de M categorías" con `aria-live`, estado vacío ("Todavía no tienes categorías") y estado sin resultados con "Limpiar búsqueda".

### 10.3 Validaciones

| Campo | Regla (Zod, cliente y servidor) | Barrera en la BD |
|---|---|---|
| Nombre | Obligatorio; se normaliza a Unicode NFC y se recortan los espacios de los extremos (un nombre solo de espacios queda vacío y se rechaza); 1–50 caracteres contados como `char_length` (puntos de código) | `check (char_length(trim(name)) between 1 and 50)` |
| Nombre único | La interfaz avisa si coincide (sin mayúsculas) con otra categoría propia cargada, excluyendo la que se edita (se puede conservar el nombre o cambiar solo sus mayúsculas) | Índice único `(user_id, lower(name))`: última barrera, también ante peticiones simultáneas (`23505` → "Ya tienes una categoría con ese nombre.") |
| Color | Obligatorio; paleta o hex personalizado de 6 dígitos, con o sin `#` y en cualquier caja, normalizado a `#rrggbb` en minúsculas; se rechazan hex inválidos y el gris reservado `#94a3b8` (para no confundir una categoría con "Sin categoría") | `check (color ~ '^#[0-9a-f]{6}$')` |
| Id (editar, eliminar) | UUID | RLS + filtro por `user_id` |

Paleta (C1, RF-02.6): Rojo `#ef4444`, Naranja `#f97316`, Amarillo `#eab308`, Verde `#22c55e`, Turquesa `#14b8a6`, Azul `#3b82f6`, Violeta `#8b5cf6`, Rosa `#ec4899` y Gris `#64748b` (más oscuro que el gris reservado). El color personalizado se admite porque la BD ya lo permite y el usuario lo pidió; el selector es un grupo de botones de opción nativos (flechas y Espacio), con nombre accesible por color, opción "Personalizado" con campo hexadecimal y selector nativo (`<input type="color">`), y vista previa con el nombre del color. El color nunca es el único identificador: el nombre de la categoría está siempre visible.

`validateInput` solo lee los campos declarados de cada operación (`name`, `color` y, al editar o eliminar, `id`): un `user_id`, `created_at` o `updated_at` enviado por el cliente se descarta antes de llegar a la BD.

### 10.4 Operaciones (Server Actions) y errores

Patrón común (`actions.ts`), reutilizable para suscripciones y pagos:

1. Validar con Zod (`validateInput`) → `{ ok: false, error: "Revisa los campos marcados.", fieldErrors }`.
2. Verificar la identidad con `getUser()` (nunca `getSession()`) → sin sesión válida, "Tu sesión ha caducado…" sin tocar la BD.
3. Operar con el cliente de la sesión: `insert({ name, color })` sin `user_id` (lo pone `default auth.uid()`); `update({ name, color })` y `delete()` filtrados por `id` **y** `user_id` de la sesión, con `.select().maybeSingle()`: si no hay fila (no existe o es de otro usuario, oculta por RLS) → "La categoría no existe o no tienes acceso a ella." (misma respuesta en ambos casos). `id`, `user_id` y `created_at` nunca se envían en un `update`; `updated_at` lo fija el trigger.
4. Traducir errores (`getCategoryErrorMessage`): `23505` al crear/editar → nombre duplicado (asociado al campo); `23503` al eliminar → "No se puede eliminar esta categoría porque tiene suscripciones vinculadas. Reasígnalas antes a otra categoría o a «Sin categoría»."; `23514`/`23502`/`22001`/`22P02` → datos no válidos; `42501` → sin permiso; errores de JWT de PostgREST → sesión caducada; cualquier otro → mensaje genérico de la operación. Nunca se muestra `message` ni `details`.
5. `revalidatePath("/categories")`: según la documentación de Next 16 (`02-guides/server-actions.md`, `revalidatePath.md`), en una Server Action vuelve a renderizar la ruta actual en la misma respuesta, así que el listado se actualiza sin recargar (desde la etapa 7 también se revalida `/dashboard`, que muestra el nombre y el color de la categoría). No se usa `updateTag`: no hay datos en caché etiquetados (`use cache`) y las rutas privadas son dinámicas.
6. Devolver `{ ok: true, data: { category, message } }` (mensaje de éxito en español).

Interfaz de las mutaciones: diálogos accesibles (foco inicial en el primer campo o en "Cancelar" en las confirmaciones, Escape, foco devuelto al disparador o, tras eliminar, a "Nueva categoría"; Tab y Mayús+Tab ciclan dentro del diálogo de forma síncrona con `keepTabFocusInside` de `src/lib/focus-wrap.ts`, usado por `DialogContent` y `AlertDialogContent`: Base UI devuelve el foco desde sus guardas en el siguiente fotograma y, mientras tanto, el foco quedaba fuera del diálogo); validación en línea tras el primer intento; envío en una transición con bloqueo de envíos duplicados (botón desactivado con "Guardando…"/"Eliminando…" y sin cerrar el diálogo a mitad); los datos escritos se conservan ante un error del servidor; el diálogo se cierra tras el éxito y el mensaje se anuncia en una región `aria-live`.

**Eliminar** (RN-11, D2): la confirmación muestra el nombre. Si la categoría tiene suscripciones vinculadas (según el listado), el diálogo explica que no se puede eliminar y solo ofrece "Cerrar" (protección en la interfaz). Si se vincula una suscripción entre la carga y la confirmación, la FK NO ACTION rechaza el borrado (`23503`) y se muestra el mismo mensaje (protección en la BD, sin cascada).

### 10.5 Categorías predeterminadas (D16)

Cada cuenta nueva recibe 10 categorías **propias** (filas con su `user_id`, editables y eliminables con las políticas de siempre; nada compartido): Entretenimiento (rojo), Música (rosa), Inteligencia artificial (violeta), Productividad (azul), Software (turquesa), Educación (amarillo), Almacenamiento (gris), Gaming (naranja), Salud y bienestar (verde) y Otros (gris).

Mecanismo (migración `20261202120000_default_categories.sql`): trigger `on_auth_user_created_default_categories` `after insert on auth.users for each row` → `private.handle_new_user_default_categories()` → `private.create_default_categories(new.id)`, que inserta las 10 con `on conflict (user_id, lower(name)) do nothing`.

Alternativas evaluadas (flujo de registro de la etapa 3: `signUp` sin sesión hasta confirmar el correo; la cuenta se crea en `auth.users` en el `signUp`):

| Alternativa | Por qué se descarta |
|---|---|
| Insertarlas desde la Server Action `register` | No hay sesión hasta confirmar el correo, así que RLS lo impediría sin `service_role` (prohibido); además no cubriría cuentas creadas por otras vías |
| Insertarlas al primer acceso (p. ej. si el usuario no tiene categorías) | Recrearía las predeterminadas a quien las eliminó todas, necesita marcar "ya inicializado" (otra tabla o columna) y añade una escritura en una lectura |
| Función RPC expuesta que el usuario invoca | Superficie de API nueva; el usuario podría reejecutarla y recuperar categorías eliminadas |
| Categorías globales compartidas | Contradice el requisito: deben ser propias, editables y eliminables por cada usuario |

Por qué el trigger es la opción más sencilla y segura:

- **Atómico**: se ejecuta en la misma transacción que el `INSERT` de Supabase Auth; si fallara, el registro falla entero (no hay cuentas a medias).
- **Nunca recrea categorías eliminadas**: solo se dispara al crear la cuenta (no en `UPDATE`, p. ej. el `last_sign_in_at` de cada login).
- **Sin duplicados**: el índice único `(user_id, lower(name))` y `on conflict do nothing` hacen la inserción idempotente, también si se reejecuta o en paralelo (el índice lo resuelve PostgreSQL de forma atómica).
- **Sin claves administrativas ni API nueva**: nada en el frontend; el esquema `private` no está en `api.schemas`, `anon`/`authenticated`/`service_role` no tienen `USAGE` sobre él ni `EXECUTE` sobre sus funciones (un trigger no necesita `EXECUTE` para dispararse).
- **`SECURITY DEFINER` acotado** (excepción a D9): el `INSERT` en `auth.users` lo hace el rol de Supabase Auth (`supabase_auth_admin`), sin privilegios sobre `public.categories`; la función del trigger se ejecuta como su propietario (`postgres`, con `BYPASSRLS`). Endurecida con `set search_path = ''` y referencias calificadas, sin parámetros controlables por el cliente (solo usa `new.id`) y sin `EXECUTE` para nadie. La inserción en sí está en una función `SECURITY INVOKER` aparte, que pgTAP puede reejecutar para comprobar la idempotencia.

Consecuencias documentadas:

- Las cuentas que ya existían antes de esta migración **no** reciben las predeterminadas automáticamente (no hay datos de producción todavía). El seed sí, porque inserta sus cuentas en `auth.users` después de aplicar las migraciones (§9.4).
- `tests/unit/category-defaults.test.ts` comprueba que `DEFAULT_CATEGORIES` coincide con el `VALUES` de la migración; si se cambia la lista, hay que hacerlo en una migración nueva (la función se redefine) y en `defaults.ts`.
- Los usuarios de prueba creados con `createTestUser`/`createConfirmedAccount` reciben también las 10: los tests cuentan filas de forma relativa o sobre categorías creadas por ellos.

### 10.6 Seguridad

- Identidad verificada en el servidor en la página (`requireUser`) y en cada Server Action (`getUser()`); RLS (políticas de §3) como barrera final: solo se consultan, crean, modifican y eliminan categorías propias; el `with check` de `update` impide transferir la propiedad.
- Las Server Actions no confían en la interfaz: validan cada campo, ignoran los no declarados y filtran por el `user_id` de la sesión. Un id ajeno (p. ej. manipulando la petición de la Server Action) no modifica ni borra nada y devuelve el mismo mensaje que un id inexistente (E2E de seguridad).
- Columnas protegidas también en la BD al crear (H4 issue #12, migración `20261203120000_categories_insert_columns.sql`): `revoke insert` de tabla y `grant insert (user_id, name, color)` a `authenticated`. Un `INSERT`/`POST` (o `upsert`) que incluya `id`, `created_at` o `updated_at` se rechaza entero con `42501` y no crea ninguna fila, también con la API REST directa; esas columnas toman siempre su valor por defecto. `user_id` sigue siendo insertable (su valor por defecto es `auth.uid()` y RLS rechaza cualquier otro). El trigger de predeterminadas (D16) y el seed insertan como `postgres` y no les afecta. Verificado con pgTAP (`column_privs_are`) e integración (`categories-management.test.ts`, «columnas protegidas al crear (H4)»).
- Columnas protegidas también en la BD al modificar (H3, migración `20261202130000_categories_update_columns.sql`): `revoke update` de tabla y `grant update (name, color)` a `authenticated`. Un `UPDATE`/`PATCH` que incluya `id`, `user_id`, `created_at` o `updated_at` (aunque sea con su propio valor o junto a `name`) se rechaza entero con `42501`, también con la API REST directa; `updated_at` lo sigue fijando el trigger (`before update`: los privilegios de columna se comprueban sobre las columnas de la sentencia, no sobre lo que cambia un trigger). Verificado con pgTAP (`column_privs_are`) e integración (`categories-management.test.ts`, «columnas protegidas»).
- **Patrón obligatorio para las etapas 5–6** (INSERT y UPDATE por columnas, §3; aplicado a `subscriptions` en la etapa 5, §11.7): en `subscriptions` y `payments`, `revoke insert, update` de tabla a `authenticated`; `grant insert` solo de `user_id` y las columnas que el formulario envía al crear (nunca `id`, `created_at`, `updated_at` ni columnas que calcule la BD o un trigger) y `grant update` solo de las columnas editables (nunca `id`, `user_id`, `created_at`, `updated_at`); en `payments`, sin `update` si los pagos no se editan (RF-04). Con una migración nueva, sus tests pgTAP (`table_privs_are`/`column_privs_are`) e integración (insertar y actualizar con columnas protegidas → `42501` sin cambios), y revisando los tests que hoy esperan que un `created_at`/`updated_at` enviado se ignore (pasarán a `42501`).
- Sin `service_role` ni claves administrativas en el frontend; RLS sin cambios.

Pruebas: `tests/unit/category-*.test.ts` y `validation.test.ts`; `tests/integration/categories-management.test.ts` (además de `categories.test.ts` de la etapa 2); `supabase/tests/database/schema.test.sql` (D16); `tests/e2e/categories.spec.ts`; y el recorrido de categorías en `tests/dev/dev-validation.spec.ts`. Detalle en `TESTING_GUIDELINES.md` §3 «Categorías (etapa 4)».

## 11. Suscripciones (etapa 5)

Gestión de suscripciones en `/subscriptions` y `/subscriptions/[id]` (RF-03, RF-06, RN-01 a RN-09, RN-11 a RN-13). Sigue el patrón de categorías (§10): mismos pasos de Server Action, traducción de errores, diálogos y componentes compartidos. Crear y editar se hacen en un diálogo (no hay rutas `new` ni `edit`).

### 11.1 Módulo `src/features/subscriptions/`

| Archivo | Tipo | Contenido |
|---|---|---|
| `labels.ts` | Puro | Textos en español de periodicidades (y su unidad: "mes", "trimestre"…), estados, indicadores de renovación, "Sin categoría" y "—" |
| `schemas.ts` | Puro | Esquemas Zod de crear, editar, cambiar de estado y eliminar; campos permitidos por operación; mensajes en español; `NO_CATEGORY_VALUE = "none"` |
| `errors.ts` | Puro | `getSubscriptionErrorMessage(error, operation)`: códigos de PostgreSQL/PostgREST → mensajes fijos (con campo o motivo asociado) |
| `filters.ts` | Puro | Lectura y construcción de los parámetros de la URL, búsqueda sin mayúsculas ni acentos, filtros, 8 órdenes, contador "N de M suscripciones" |
| `status.ts` | Puro | Transiciones de estado, `resolveCancelledAt` (RN-09), `needsRenewalReview` (reactivación con renovación vencida), mensajes de éxito |
| `types.ts` | Tipos | `SubscriptionItem` (importe en céntimos, categoría embebida, número de pagos) y `CategoryOption` |
| `queries.ts` | Servidor | `listSubscriptionsPageData(userId)` y `getSubscriptionDetail(userId, id)` |
| `actions.ts` | Server Actions | `createSubscription`, `updateSubscription`, `changeSubscriptionStatus`, `deleteSubscription` |
| `components/` | UI | `subscriptions-view` (listado cliente: filtros, contador, tarjetas, estados vacío y sin resultados), `subscriptions-summary` ("Totales generales"), `subscriptions-filters`, `subscription-card`, `subscription-badges` (estado e indicador), `subscription-actions-menu`, `subscription-form-dialog`, `status-change-dialog`, `delete-subscription-dialog`, `use-subscription-dialogs` (hook común del listado y del detalle), `subscription-detail-actions`, `subscriptions-skeleton` y `subscriptions-error` |

La lógica de importes, fechas y renovaciones está en `src/lib/domain/` (`money.ts`, `dates.ts`, `billing.ts`; §5), sin React ni Supabase. Componentes reutilizados: `ConfirmDialog` (nuevas props opcionales `cancelLabel` y `confirmVariant`, compatibles con categorías), `FormAlert`, `validateInput`, y de categorías `ColorSwatch` y `UNCATEGORIZED_COLOR` (importación entre features limitada a esos dos elementos de presentación). Añadidos con la CLI de shadcn (sin dependencias nuevas): `ui/native-select.tsx`, `ui/textarea.tsx` y `ui/badge.tsx`.

### 11.2 Lectura, listado y filtros

- `/subscriptions` (Server Component, `instant = false`, `requireUser`, `<Suspense>` con esqueleto) hace **dos consultas en paralelo**, sin N+1: `subscriptions` con la categoría embebida y `payments(count)` (FK compuestas, sujetas a RLS) y las categorías del usuario (para el formulario y el filtro). Calcula `today = todayInMadrid()` en el servidor y lo pasa a la vista.
- Los totales ("Totales generales": total, activas, gasto mensual y anual equivalente de las activas) se calculan sobre **todas** las suscripciones con `summarizeSubscriptions` (RN-02 a RN-04), no sobre el resultado filtrado. No hay gráficos (etapa 7).
- Búsqueda, filtros y orden se aplican en el cliente sobre los datos cargados y se reflejan en la URL con `history.replaceState` (como en §10.2): `q`, `category` (uuid propio o `none`), `status`, `cycle`, `sort` (`renewal-asc` por defecto, `renewal-desc`, `name-asc/desc`, `amount-asc/desc`, `monthly-asc/desc`). Los valores no válidos se ignoran (también una categoría ajena). Al ordenar por renovación, las `paused`/`cancelled` van siempre al final; los empates se resuelven por nombre y después por id.
- Detalle `/subscriptions/[id]` (`instant = false`, `requireUser` con `next` a la propia ruta): una consulta filtrada por `id` y `user_id`; un id no UUID, inexistente o ajeno llama a `notFound()` ("Suscripción no encontrada"). Desde la etapa 6 incluye el historial de pagos de la suscripción (§12.5).

### 11.3 Validaciones

| Campo | Regla (Zod, cliente y servidor) | Barrera en la BD |
|---|---|---|
| Nombre | Obligatorio, NFC y recortado, 1–100 | `check (char_length(trim(name)) between 1 and 100)` |
| Descripción | Opcional, ≤ 500; vacía → `null` | `check (char_length(description) <= 500)` |
| Sitio web | Opcional, solo `http`/`https` con host, ≤ 2048; vacío → `null`. Se muestra con `target="_blank"` y `rel="noopener noreferrer"` | `check` de longitud y regex |
| Importe | `^\d{1,5}([.,]\d{1,2})?$`, > 0; se convierte a céntimos sin coma flotante (`parseEuroAmount`) y se guarda con `fromCents` | `check (amount > 0 and amount <= 99999.99)`; `currency` no es escribible (siempre `EUR`) |
| Periodicidad / estado | Enumerados | Tipos `enum` |
| Categoría | **Obligatorio elegir**: uuid o `none` (→ `null`); la Server Action comprueba que es propia antes de escribir | RLS `with check` + FK compuesta |
| Fecha de inicio | `YYYY-MM-DD` válida | `date` |
| Próxima renovación | Posterior a la fecha de inicio y en el calendario de la periodicidad (n ≥ 1, RN-06); si no, el error sugiere la fecha válida más cercana. Se admite una fecha vencida del calendario | `check` D5 (ancla, día y mes del calendario, `>= start_date`) |

El día ancla (`billing_anchor_day`) lo calcula el servidor (`getAnchorDay(startDate)`); el cliente nunca lo envía. `validateInput` solo lee los campos declarados: `user_id`, `currency`, `cancelled_at`, `billing_anchor_day` o fechas de auditoría enviados por el cliente se descartan.

### 11.4 Renovaciones, hora y dinero

- **Hoy** = `todayInMadrid()` (RN-08); fechas como texto `YYYY-MM-DD` con aritmética en UTC, sin depender de la zona del proceso.
- **La fecha almacenada nunca se avanza automáticamente** (ni al leer ni al mostrar): una renovación pasada se muestra como "Vencida" hasta que el usuario la cambie (y, desde la etapa 6, al registrar el pago). Avanzarla en silencio ocultaría renovaciones pendientes de pago.
- Propuesta del formulario: `proposeNextBillingDate(start, cycle, today)` = primera fecha del calendario ≥ hoy y > inicio. Al cambiar inicio o periodicidad se recalcula y se anuncia con un aviso (`role="status"`).
- Indicador (`getRenewalIndicator`, solo `active`): Vencida (< hoy), Hoy, Próxima (mañana a hoy + 7), Futura (> hoy + 7). `paused`/`cancelled`: "—" sin indicador (RN-07).
- Dinero en céntimos enteros; mensual equivalente = anual / 12 con redondeo half-up solo al mostrar; formato `Intl.NumberFormat('es-ES', EUR)` (que, por la regla de CLDR, no agrupa los importes de 4 cifras: `1234,56 €`).

### 11.5 Estados (RF-03.4, RN-07, RN-09)

- Cualquier estado puede pasar a cualquier otro distinto, siempre con confirmación: desde las acciones rápidas (menú y detalle) o desde el campo «Estado» del formulario de edición. Al guardar la edición con un estado distinto del actual se abre el mismo `StatusChangeDialog` (modo solo confirmación, `onConfirmChoice`) con los datos del formulario; «Volver» no guarda nada y conserva lo escrito; al confirmar se guarda con `updateSubscription` y la fecha elegida. Si el estado no cambia, se guarda sin diálogo. El servidor valida el estado con Zod y aplica `resolveCancelledAt` en ambas acciones. `cancelled_at` se fija al cancelar (se conserva si ya estaba cancelada) y se limpia al pasar a activa o pausada (`resolveCancelledAt`).
- Reactivar con la renovación vencida (la almacenada o, al editar, la del formulario) abre una elección: conservar la fecha o actualizarla a la propuesta. El servidor valida la nueva fecha con el calendario de la suscripción almacenada. No se generan pagos.

### 11.6 Operaciones (Server Actions) y errores

Mismos pasos que §10.4: `validateInput` → `getUser()` → operación con el cliente de la sesión filtrada por `id` **y** `user_id` con `.select().maybeSingle()` (sin fila → "No se encontró la suscripción…", igual para un id ajeno o inexistente) → `revalidatePath` de `/subscriptions`, del detalle, de `/categories` (cambia su contador) y, desde la etapa 7, de `/dashboard` → `{ ok: true, data: { subscription, message } }` o `{ ok: false, error, fieldErrors?, reason? }`. `insert` sin `user_id` (`default auth.uid()`).

Traducción (`errors.ts`): `23503`/`42501` al crear o editar → categoría no disponible (asociado al campo); `23503` al eliminar → "tiene pagos registrados" con `reason: "has-payments"`; `23514`/`23502`/`22001`/`22P02`/`22007`/`22008` → datos no válidos; `42501` → sin permiso; JWT de PostgREST → sesión caducada; otro → mensaje genérico de la operación. Nunca se muestra `message` ni `details`.

**Eliminar** (RN-11, D3): comprobación previa del número de pagos y, ante concurrencia, el `23503` de la FK NO ACTION. Con pagos, el diálogo explica que no se puede eliminar y ofrece "Cancelar la suscripción". Desde el detalle, la acción elimina y redirige al listado en el servidor (`redirect`), para evitar que la revalidación vuelva a renderizar el detalle ya inexistente.

### 11.7 Seguridad

- Identidad verificada en las páginas (`requireUser`) y en cada Server Action; RLS como barrera final (§3).
- Migración `20261204120000_subscriptions_columns.sql`: `revoke insert, update` de tabla a `authenticated`; `grant insert (user_id, category_id, name, description, website_url, amount, billing_cycle, status, start_date, billing_anchor_day, next_billing_date, cancelled_at)` y `grant update` de las mismas salvo `user_id`. Un `INSERT`/`UPDATE` con `id`, `currency`, `created_at` o `updated_at` (o `user_id` al actualizar) se rechaza entero con `42501`, también con la API REST directa. Consecuencia: los tests de la etapa 2 que enviaban `currency = 'USD'` o `updated_at` ahora esperan `42501`. Verificado con pgTAP (`subscriptions_privileges.test.sql`) e integración.

### 11.8 Limitaciones y decisiones

- Con Cache Components y streaming, `notFound()` en el detalle responde **HTTP 200** con `<meta name="robots" content="noindex">` y la interfaz de "Suscripción no encontrada" (la respuesta ya ha empezado cuando se resuelve la consulta). No se filtra ningún dato ajeno; los E2E comprueban la interfaz y el `noindex`.
- En `next dev` no hay shell prerenderizado: el `notFound()` llega antes de enviar la respuesta y Next responde con su documento de recuperación (`<html id="__next_error__">`) y **HTTP 404**, y el cliente lo pinta con `createRoot`, sin hidratar (`next/dist/client/app-index.js`). Chrome registra ese 404 del documento en la consola («Failed to load resource»; en `test:dev` solo se admite en los tests que visitan a propósito esa página y para esa URL exacta, §7) y, antes de la issue #23, React avisaba del `<script>` de `next-themes` creado en el cliente (corregido en `ThemeProvider`, §6). Lo mismo ocurre con el 404 global de una ruta inexistente (`not-found` por defecto bajo el layout raíz, también HTTP 404 en producción); su navegación cliente no se recorre porque ningún enlace de la app lleva a una ruta inexistente y su carga RSC (`?_rsc=`) responde 404, otro recurso que no se excusa. Mismo `noindex` y misma interfaz; `test:dev` recorre estas páginas.
- Los gráficos y las próximas renovaciones del dashboard llegaron en la etapa 7 (§13); el historial de pagos, en la etapa 6 (§12).

Pruebas: `tests/unit/domain-{dates,money,billing}.test.ts` y `subscription-*.test.ts`; `tests/integration/subscriptions-management.test.ts` (además de `subscriptions.test.ts` de la etapa 2); `supabase/tests/database/subscriptions_privileges.test.sql`; `tests/e2e/subscriptions.spec.ts`; y el recorrido de suscripciones en `tests/dev/dev-validation.spec.ts`. Detalle en `TESTING_GUIDELINES.md` §3 «Suscripciones (etapa 5)».

## 12. Pagos (etapa 6)

Registro manual de pagos y su historial (RF-04, RN-10 a RN-12, D17, D18): diálogo «Registrar pago» desde el listado y el detalle de suscripciones y desde `/payments`; historial general en `/payments`, detalle de cada pago en `/payments/[id]` e historial por suscripción en `/subscriptions/[id]#historial`. Sigue el patrón de §10 y §11 (Server Actions, traducción de errores, filtros en la URL), con una diferencia: **la escritura la hace una función de la BD** (§12.3), no un `insert` desde la Server Action.

### 12.1 Módulo `src/features/payments/`

| Archivo | Tipo | Contenido |
|---|---|---|
| `schemas.ts` | Puro | `registerPaymentSchema({ today, startDate? })` (mismo esquema en el cliente y en la Server Action), `paymentIdSchema`, mensajes en español, `PAYMENT_NOTES_MAX_LENGTH = 500`. Reutiliza `subscriptionAmountSchema` de suscripciones (mismas reglas de importe) |
| `errors.ts` | Puro | Códigos estables de la función (`PAYMENT_RPC_ERRORS`) y `getPaymentErrorMessage(error, operation)` → mensaje fijo, campo asociado y `reason` (`conflict` / `stale`) |
| `filters.ts` | Puro | Parámetros de la URL, búsqueda sin mayúsculas ni acentos, filtros, 6 órdenes con desempate estable, contador, años con pagos |
| `types.ts` | Tipos | `PaymentItem` (importe en céntimos, suscripción y categoría actual embebidas), `PayableSubscription`, `PaymentFilterOption` |
| `queries.ts` | Servidor | `listPaymentsPageData(userId)`, `listSubscriptionPayments(userId, subscriptionId)`, `getPaymentDetail(userId, id)` |
| `actions.ts` | Server Action | `registerPayment(input)` |
| `components/` | UI | `register-payment-dialog` (dos pasos), `payments-view` (historial cliente), `payments-summary` («Gasto real registrado»), `payments-filters`, `payment-list` (también en el detalle de la suscripción), `payments-skeleton`, `payments-error` |

Dominio: `src/lib/domain/payments.ts` (sumas y resumen) y `nextBillingDateAfter` en `billing.ts` (§5). Importaciones entre features (excepción documentada a §2): suscripciones usa `RegisterPaymentDialog` (en `use-subscription-dialogs`, para el menú y el detalle) y pagos usa `subscriptionAmountSchema` de suscripciones y `ColorSwatch`/`UNCATEGORIZED_COLOR` de categorías. Sin dependencias nuevas.

### 12.2 Reglas del registro

- Solo suscripciones **activas** (paused/cancelled no ofrecen la acción y la BD lo rechaza: `subscription_not_active`).
- Se abona **la renovación pendiente**: `billing_period` = `next_billing_date` almacenada; el formulario la muestra en solo lectura y la Server Action envía la que el usuario confirmó. No se puede pagar una renovación futura distinta ni una anterior.
- Importe: por defecto el precio actual, editable; > 0 y ≤ 99.999,99 con 2 decimales como máximo. Se guarda como importe histórico: **el precio habitual de la suscripción no cambia** (la confirmación lo avisa si el importe difiere).
- Fecha de pago: por defecto hoy (Europe/Madrid); no futura y no anterior al inicio de la suscripción. Puede ser anterior a la renovación (pago anticipado) o posterior (atrasado).
- Observaciones: opcionales, recortadas, ≤ 500 caracteres (vacías → `null`). La función recorta exactamente los mismos blancos que `trim()` de JS (ASCII y espacios Unicode como NBSP o U+3000), así que el resultado es igual por la interfaz y por la API directa (H5).
- Efecto: `next_billing_date` avanza **exactamente un periodo desde la renovación abonada** con el día ancla (31/01 → 28/02 → 31/03), no "hasta hoy": un pago atrasado de hace meses deja la siguiente renovación todavía vencida, para que se registren uno a uno.

### 12.3 Función `register_subscription_payment` (D17)

Migración `20261205120000_register_subscription_payment.sql`. Firma: `public.register_subscription_payment(p_subscription_id uuid, p_billing_period date, p_amount numeric, p_payment_date date, p_notes text default null)`, devuelve una fila (`payment_id`, `subscription_id`, `subscription_name`, `amount`, `payment_date`, `billing_period`, `notes`, `created_at`, `next_billing_date`).

- `SECURITY DEFINER`, `set search_path = ''` (todo calificado con esquema), propiedad de `postgres`, `EXECUTE` solo para `authenticated` (revocado a `public`, `anon` y `service_role`; `anon` recibe `42501`).
- Pasos, en una transacción: `auth.uid()` (sin sesión → `not_authenticated`) → `select … for update` de la suscripción filtrada por `id` **y** `user_id` (inexistente o ajena → `subscription_not_found`, indistinguibles) → activa → `p_billing_period = next_billing_date` (`period_not_pending`) → no existe ya un pago de ese periodo (`period_already_paid`) → importe, fechas (hoy = `timezone('Europe/Madrid', now())::date`) y notas → `insert` con el `user_id` de la suscripción (un `unique_violation` concurrente se traduce a `period_already_paid`) → `next_billing_date = private.add_billing_period(periodo, ciclo, ancla)` (solo esa columna; el trigger actualiza `updated_at`) → devuelve el resultado.
- Errores: `raise exception … using errcode = 'P0001'` con un código estable en inglés como mensaje: `not_authenticated`, `subscription_not_found`, `subscription_not_active`, `period_not_pending`, `period_already_paid`, `invalid_amount`, `invalid_payment_date`, `payment_date_in_future`, `payment_date_before_start`, `notes_too_long`. Cualquier error revierte el pago **y** la renovación.
- Las checks de `payments` y de `subscriptions` (D4, D5, D7) siguen siendo la barrera final.

### 12.4 Concurrencia y peticiones obsoletas

- El `for update` serializa los registros de una misma suscripción. Con READ COMMITTED, la segunda petición espera, relee la fila ya actualizada y falla con `period_not_pending` (o `period_already_paid` si llega a chocar con el índice único). Resultado: un solo pago y un solo avance, nunca dos.
- Petición obsoleta (formulario abierto antes de que otra pestaña registrase el pago): envía el periodo que vio, que ya no es el pendiente → `period_not_pending`; **nunca** se registra en su lugar la renovación siguiente.
- Doble clic: el diálogo ignora un segundo envío mientras hay uno en curso (`useRef` + `useTransition`) y deshabilita los botones; la BD es la garantía final.
- En el cliente, `conflict`/`stale` muestran «Esta renovación ya se registró o cambió; se han actualizado los datos…», dejan solo «Entendido» y la Server Action revalida las rutas para que, al cerrar, se vean los datos nuevos.

### 12.5 Lectura e historial

- **Listados completos (H1)**: PostgREST corta cada respuesta en `max_rows` (1000, también en Supabase alojado). Todo listado que deba cubrir todas las filas del usuario (pagos de `/payments` y del detalle de la suscripción, suscripciones y categorías de §10 y §11) se lee con `fetchAllRows` (`src/lib/supabase/fetch-all.ts`), con un orden total en la BD (pagos: `payment_date desc, created_at desc, id desc`; listado de categorías: `name, id`; suscripciones y opciones de los selectores: `id`). **Paginación por clave (keyset, issue #24)**, no por desplazamiento: cada página es una petición independiente (sin instantánea común), así que con `.range()` un pago registrado entre dos páginas duplicaba una fila (y el resumen la contaba dos veces) y un borrado hacía saltar otra. Cada página continúa desde la última fila leída (`.gt("id", …)` o `.or(keysetFilter(...))`, la comparación de tuplas desarrollada término a término para PostgREST —`c1 < v1 ∨ (c1 = v1 ∧ c2 < v2) ∨ …`, con los valores entre comillas—, que resuelve los empates de fecha y `created_at` con `id`), con `.limit()` y `count: "exact"` de las filas que quedan desde ahí; termina cuando una página las trae todas. Una fila que exista durante toda la lectura nunca se repite ni se salta (una insertada por delante de la última leída no se ve hasta recargar; por detrás, aparece una vez) y, como defensa, se descartan los `id` ya leídos. Con 1000 filas o menos sigue siendo una sola petición por listado. Las páginas las construyen `paymentsPage` y `categoriesPage` (exportadas para los tests de integración) y funciones equivalentes por `id` en las consultas de suscripciones y pagos.
- `/payments` (Server Component, `instant = false`, `requireUser`, `<Suspense>` con esqueleto): **tres consultas en paralelo**, sin N+1: pagos con la suscripción y su categoría actual embebidas (`subscription:subscriptions(id, name, status, category:categories(id, name, color))`, FK compuestas sujetas a RLS), suscripciones del usuario (las activas para el selector del diálogo; todas para el filtro) y categorías (filtro). `today` se calcula en el servidor.
- «Gasto real registrado»: pagado este mes, este año, total histórico y número de pagos, sobre **todos** los pagos (`summarizePayments`, céntimos enteros). Con filtros activos, además, «Subtotal de los resultados filtrados».
- Detalle `/payments/[id]` (`instant = false`): una consulta por `id` y `user_id`; id no UUID, inexistente o ajeno → `notFound()` («Pago no encontrado», mismo comportamiento HTTP 200 + `noindex` que §11.8). Muestra suscripción (enlace), categoría actual, importe, fecha de pago, renovación abonada, fecha de registro y observaciones.
- Historial por suscripción: sección «Historial de pagos» del detalle de la suscripción (cualquier estado), leída en paralelo con el detalle con la misma consulta y el mismo `PaymentList`; resume precio actual, periodicidad, estado, próxima renovación, número de pagos y total abonado. Acción «Ver historial» en el menú de cada suscripción (enlace a `#historial`).

### 12.6 Búsqueda, filtros y orden

Aplicados en el cliente sobre los datos cargados y reflejados en la URL con `history.replaceState` (como §10.2 y §11.2): `q` (suscripción u observaciones, sin mayúsculas ni acentos, ≤ 100), `subscription` (uuid propio), `category` (uuid propio o `none`), `from`/`to` (fecha de pago, incluidas), `month` (1–12), `year`, `sort` (`date-desc` por defecto, `date-asc`, `amount-desc`, `amount-asc`, `name-asc`, `name-desc`). Valores no válidos o ajenos se ignoran. Desempate estable: fecha de pago, `created_at` e `id`; los órdenes por importe y nombre desempatan por fecha descendente. «Limpiar filtros» conserva el orden.

### 12.7 Diálogo «Registrar pago»

1. **Formulario**: suscripción (selector de activas solo desde `/payments`; fija desde una suscripción), «Importe (€)» (precio actual), «Fecha de pago» (hoy en Madrid **calculado en el servidor** y pasado al diálogo desde las tres páginas, no el reloj del navegador, H6; `min` = inicio, `max` = hoy), «Renovación que se abona» (solo lectura), «Observaciones (opcional)» y la previsualización «Tras registrarlo, la próxima renovación pasará al …». Valida con el mismo esquema que el servidor y lleva el foco al primer error.
2. **Confirmación** («Confirmar pago»): resumen (suscripción, importe, renovación abonada, fecha de pago, nueva próxima renovación, observaciones) y, si el importe difiere, una nota (`role="note"`) de que el precio habitual no cambia. «Volver» conserva lo escrito; «Confirmar pago» muestra «Registrando…».
3. **Resultado**: éxito → se cierra y se anuncia «Pago de «X» registrado. Próxima renovación: dd/mm/aaaa.» (`role="status"`); error de campo → vuelve al formulario; conflicto → §12.4.

Sin suscripciones activas, el diálogo lo explica y solo ofrece «Entendido».

### 12.8 Server Action `registerPayment`

`validateInput(registerPaymentSchema({ today: todayInMadrid() }))` → `getUser()` → `rpc("register_subscription_payment", …).single()` con el periodo confirmado → `revalidatePath` de `/payments`, del detalle del pago, de `/subscriptions`, del detalle de la suscripción y de `/dashboard` → `{ ok: true, data: { paymentId, subscriptionId, nextBillingDate, message } }` o `{ ok: false, error, fieldErrors?, reason? }`. Nunca envía `user_id` ni calcula `next_billing_date` (lo hace la BD). En el servidor no se valida la fecha de inicio (no está en el input): lo hace la función.

Traducción (`errors.ts`): cada código `P0001` conocido → mensaje en español (con campo: `invalid_amount` → importe, fechas → fecha de pago, `notes_too_long` → observaciones); `period_not_pending`/`period_already_paid`/`23505` → conflicto; `subscription_not_found`/`subscription_not_active` → `stale`; `23514`/`23502`/`22001`/`22P02`/`22007`/`22008`/`22003` → datos no válidos; `42501` → sin permiso; JWT de PostgREST → sesión caducada; otro → mensaje genérico. Nunca se muestra `message` ni `details` de la BD.

### 12.9 Seguridad

- Identidad verificada en las páginas y en la Server Action; la función toma la identidad de `auth.uid()` y filtra por `user_id`; RLS en las lecturas.
- `payments`: solo `select` para `authenticated` (D18); insert/update/delete directos → `42501` también con la API REST. Políticas conservadas (§3).
- Otro usuario: no ve pagos ajenos (RLS), una suscripción ajena en la función responde `subscription_not_found` sin efectos y `/payments/<id ajeno>` muestra «Pago no encontrado». `anon`: sin `EXECUTE` ni lectura (`42501`).

### 12.10 Paridad TS/SQL de la renovación

La interfaz previsualiza la nueva renovación con `nextBillingDateAfter` y la BD la decide con `private.add_billing_period`. El fixture `tests/fixtures/renewal-parity.ts` es la única fuente de casos (explícitos con fines de mes, bisiestos —2000, 2024, 2028; 2100 no— y cambios de año, y cadenas de 14 renovaciones desde días 28–31 de varios meses y años con las 4 periodicidades): `tests/unit/domain-renewal-after-payment.test.ts` los comprueba en TypeScript y `tests/integration/payments-renewal-parity.test.ts` los evalúa en el Postgres local (`supabase db query`, solo contra el stack local) y exige el mismo resultado.

### 12.11 Limitaciones y decisiones

- No se editan, eliminan ni anulan pagos (D18); devoluciones y cobros reales quedan fuera; el dashboard llegó en la etapa 7 (§13).
- Una suscripción pausada o cancelada no admite pagos nuevos; si se reactiva con la renovación vencida, se elige la fecha al reactivar (§11.5) antes de registrar.
- Pagar varias renovaciones atrasadas exige registrarlas una a una (cada pago avanza un periodo).

Pruebas: `tests/unit/domain-payments.test.ts`, `domain-renewal-after-payment.test.ts`, `payment-{schemas,errors,filters}.test.ts`; `tests/integration/payments-management.test.ts`, `payments-concurrency.test.ts`, `payments-renewal-parity.test.ts` (y `payments.test.ts` de la etapa 2, adaptado); `supabase/tests/database/payments_register.test.sql`; `tests/e2e/payments.spec.ts`; y el recorrido de pagos en `tests/dev/dev-validation.spec.ts`. Detalle en `TESTING_GUIDELINES.md` §3 «Pagos (etapa 6)».

### 12.12 Edición de una suscripción con pagos (etapa 9: QA-001, QA-002, QA-003)

La RPC de pagos es atómica, pero la edición de la suscripción podía contradecir los pagos: un formulario abierto antes de registrar un pago reescribía la renovación ya abonada (QA-001), se podía fijar como próxima renovación un periodo pagado (QA-002) y mover la fecha de inicio después de los pagos (QA-003). Solución en dos capas:

1. **Concurrencia optimista en `updateSubscription`**. El formulario de edición guarda al abrirse el `updated_at` de la suscripción (lo devuelve la consulta del listado y del detalle) y lo envía como `expectedUpdatedAt` (validado aparte, `subscriptionVersionSchema`; obligatorio en el servidor). La acción lee la fila y, si su `updated_at` es otro, responde `{ ok: false, reason: "conflict" }` sin escribir; el `UPDATE` se filtra además por `.eq("updated_at", expectedUpdatedAt)`, así que si un pago llega entre la lectura y la escritura no se actualiza ninguna fila y la respuesta es la misma. Cualquier cambio de la fila cuenta (un pago avanza `next_billing_date` y el trigger `set_updated_at` cambia la versión; también otra edición o un cambio de estado). En el cliente, el conflicto muestra «La suscripción ha cambiado mientras la editabas (por ejemplo, se ha registrado un pago). No se ha guardado nada: cierra el formulario y vuelve a abrirlo…» y llama a `router.refresh()`; la versión del formulario no cambia con el refresco (`useState` inicial), así que un segundo «Guardar» sigue siendo un conflicto hasta reabrirlo con los datos nuevos. Además, `next_billing_date` **solo se escribe si el usuario la cambió** (distinta de la almacenada).
   **Sin falsos conflictos tras una operación propia (H1 etapa 10)**: el diálogo se cierra en cuanto la Server Action responde, pero la página revalidada llega algo después (de milisegundos a segundos con el servidor cargado); si en ese intervalo se pulsaba «Editar», el formulario se abría con la copia anterior y su `updated_at` obsoleto daba un conflicto aunque nadie más hubiera cambiado nada. Por eso `updateSubscription` y `changeSubscriptionStatus` devuelven la fila resultante (`latest`, misma selección y forma que las consultas: `SUBSCRIPTION_SELECT` + `toSubscriptionItem`) y `registerPayment` la vuelve a leer tras el pago (`subscription`). `useSubscriptionDialogs` recuerda por id la versión más reciente devuelta (`src/features/subscriptions/latest.ts`, lógica pura con tests en `tests/unit/subscription-latest.test.ts`) y abre editar, cambiar estado, eliminar y registrar pago con ella **solo mientras sea posterior** (`updated_at`) a la que muestra la página; en cuanto la página trae una versión igual o posterior (incluida la de un cambio hecho en otra pestaña), se usa la de la página. Así el formulario muestra y envía la versión vigente (también la renovación ya avanzada tras un pago) y el conflicto real entre pestañas sigue detectándose igual.
2. **Regla de integridad en la Server Action y en la BD**. Con los pagos de la suscripción (tres lecturas de una fila en paralelo: primera fecha de pago, primer y último periodo abonado) y la lógica pura de `src/lib/domain/payments.ts`:
   - `isNextBillingAlreadyPaid`: una próxima renovación **igual o anterior** al último periodo abonado se rechaza con «Esa renovación ya está pagada…» en el campo; también al reactivar con fecha (`changeSubscriptionStatus`).
   - `isStartAfterPayments`: una fecha de inicio **posterior** a la fecha de un pago o **igual o posterior** a un periodo abonado se rechaza con «La fecha de inicio no puede ser posterior a los pagos ya registrados…» (RN-10, D5).
   - Solo se comprueba el campo que cambia; editar el nombre, el importe o el estado de una suscripción con pagos sigue funcionando.
   - **Trigger `subscriptions_guard_paid_periods`** (migración `20261206120000_subscriptions_paid_periods_guard.sql`): `before update of next_billing_date, start_date on public.subscriptions`, función `private.guard_subscription_paid_periods()` `security invoker` con `search_path` vacío, propiedad de `postgres` y sin `EXECUTE` para los roles de la API. Aplica la misma regla (solo si la columna cambia, `is distinct from`) para cualquier cliente, también la API REST directa: `P0001` con `next_billing_already_paid` o `start_date_after_payments`, que `errors.ts` traduce a los mismos mensajes en su campo. Como `security invoker` lee `payments` con RLS del usuario que actualiza, que solo puede actualizar sus suscripciones y ve todos sus pagos; dentro de `register_subscription_payment` se ejecuta como `postgres`. La RPC sigue funcionando: avanza la renovación al periodo siguiente al abonado, siempre posterior a todos los abonados. En READ COMMITTED cada consulta del trigger usa una instantánea nueva y la RPC bloquea la fila hasta confirmar, así que un `UPDATE` que espera esa fila ve el pago ya confirmado.

Decisión: la periodicidad se puede seguir cambiando aunque los periodos ya abonados no caigan en el nuevo calendario (son históricos, D18); la próxima renovación sí debe estar en el calendario nuevo (D5) y ser posterior a lo abonado.

Pruebas: `tests/unit/subscription-paid-periods.test.ts` (dominio, traducción de errores y versión); `tests/integration/subscriptions-paid-periods.test.ts` (edición obsoleta tras un pago, pago y edición simultáneos y trigger por la API directa con usuarios reales); `supabase/tests/database/subscriptions_paid_periods_guard.test.sql` (propiedades, casos permitidos y rechazados, RPC con el trigger); E2E de Testing `tests/e2e/testing-audit-integrity.spec.ts`.

## 13. Dashboard (etapa 7)

Página `/dashboard` (RF-05): resumen de la cuenta con indicadores estimados y registrados, renovaciones próximas y vencidas, gasto por categoría, evolución de pagos, distribución por estado, últimos pagos y acciones rápidas. Solo lee datos y reutiliza los diálogos y las Server Actions de las etapas 5 y 6; sin migraciones, RPC, vistas ni dependencias nuevas.

### 13.1 Arquitectura

| Archivo | Tipo | Contenido |
|---|---|---|
| `src/lib/domain/dashboard.ts` | Puro (dominio) | `summarizeDashboard`, `categoryBreakdown`, `monthlyPaymentsSeries`, `upcomingRenewals`, `overdueRenewals`, `statusDistribution`, `latestPayments`, `formatPercent`, utilidades de meses (`shiftMonth`, `monthKey`, `firstDayOfMonth`, `paymentsRangeStart`, `monthBounds`) y constantes (`EVOLUTION_MONTHS = 12`, `EVOLUTION_PERIODS = [6, 12]`, `UPCOMING_DAYS = 30`, `DASHBOARD_LIST_LIMIT = 5`) |
| `src/lib/domain/dates.ts` | Puro (dominio) | `formatLongDate` («viernes, 4 de diciembre de 2026», independiente de la zona del proceso) |
| `src/features/dashboard/labels.ts` | Puro | Textos y formatos de la vista: meses largo/corto, «Hoy»/«Mañana»/«En N días», «hace N días», grupos de renovación, plurales de estado, `greetingName(email)` (parte local del email) |
| `src/features/dashboard/model.ts` | Puro | `buildDashboardModel(data, today)`: aplica el dominio y devuelve un modelo serializable con los textos ya formateados (importes, fechas, porcentajes, enlaces) |
| `src/features/dashboard/types.ts` | Tipos | `DashboardSubscriptionItem`, `DashboardData` |
| `src/features/dashboard/queries.ts` | Servidor | `loadDashboardData(client, userId, today)` y `getDashboardData(userId, today)`; páginas por clave exportadas para los tests de integración |
| `src/features/dashboard/components/` | UI | `dashboard-view` (cliente: compone la página y los diálogos), `dashboard-header`, `dashboard-indicators`, `dashboard-section`, `category-chart` y `payments-evolution-chart` (cliente, Recharts), `upcoming-renewals`, `overdue-renewals`, `status-distribution`, `latest-payments`, `quick-actions`, `dashboard-skeleton`, `dashboard-error`, `chart-tooltip` |

Flujo: `page.tsx` (Server Component, `instant = false`) → `requireUser("/dashboard")` → `today = todayInMadrid()` → `<Suspense fallback={<DashboardSkeleton />}>` → `getDashboardData` → `buildDashboardModel` en el servidor → `DashboardView` (cliente) recibe el modelo ya transformado. Los gráficos son Client Components que solo pintan datos preparados; ningún cálculo de negocio se hace en el navegador.

### 13.2 Definición de cada indicador

| Indicador | Tipo | Definición |
|---|---|---|
| Gasto mensual estimado | Estimado | Suma de los costes anuales (RN-01) de las suscripciones `active` con su precio actual, dividida entre 12 una sola vez y redondeada half-up al mostrarla (RF-05.1, RN-04) |
| Gasto anual estimado | Estimado | Suma de los costes anuales de las `active` (RF-05.2) |
| Pagado este mes | Registrado | Suma del importe histórico de los pagos con `payment_date` en el mes natural de hoy (Madrid), de suscripciones en cualquier estado; con el número de pagos (RF-05.6) |
| Suscripciones activas | Recuento | Número de `active` «de N suscripciones» (todas) |
| Pagado este año | Registrado | Igual que el del mes, para el año natural de hoy |
| Próximas renovaciones (30 días) | Estimado | Número de `active` con `next_billing_date` entre hoy y hoy + 30 (incluidos) y la suma de su importe **actual** por periodo (una renovación por suscripción) |
| Renovaciones vencidas | Recuento | `active` con `next_billing_date` anterior a hoy |
| Pausadas / Canceladas | Recuento | Número de suscripciones en cada estado |

### 13.3 Estimado frente a real

- **Estimado** (chip «Estimado»): proyección con los precios actuales de las suscripciones activas; no depende de los pagos (RN-04). Coincide con los totales de `/subscriptions`.
- **Registrado** (chip «Registrado»): pagos reales con su importe histórico (RN-10), incluidos los de suscripciones pausadas o canceladas. Coincide con «Gasto real registrado» de `/payments` para el mes y el año.
- Una leyenda bajo los indicadores explica la diferencia. Ninguno se deriva del otro: un mes sin pagos registrados muestra 0,00 € pagados aunque haya gasto estimado.

### 13.4 Agregación

Se reutilizan `summarizeSubscriptions`/`annualCostCents` (`billing.ts`) y `summarizePayments`/`paymentsInRange` (`payments.ts`), sin duplicar reglas. Estimados: costes anuales en céntimos enteros sumados y divididos entre 12 una sola vez sobre el total (§5). Registrados: suma de céntimos enteros. Recuentos: sobre todas las suscripciones del usuario.

### 13.5 Política monetaria y temporal

- Dinero en céntimos enteros (`toCents` al leer); formato `formatEUR` (`Intl.NumberFormat('es-ES', EUR)`) solo en el modelo.
- `today` = `todayInMadrid()` calculado **en el servidor** después de verificar la sesión y pasado a todas las funciones puras (deterministas) y al diálogo «Registrar pago» (H6 etapa 6). Mes y año naturales de `today`; fechas como texto `YYYY-MM-DD` con aritmética en UTC.
- Fecha del encabezado: `formatLongDate(today)`; fechas de las listas `dd/mm/aaaa`; meses del gráfico «dic 26» (eje) y «diciembre de 2026» (tabla y tooltip).

### 13.6 Categorías y porcentajes

- `categoryBreakdown`: costes anuales de las `active` agrupados por categoría (o «Sin categoría», con su gris reservado `UNCATEGORIZED_COLOR`); mensual = anual / 12 por grupo, redondeado al mostrar (RN-03). Las categorías sin coste activo no aparecen. Orden: coste descendente, nombre (collator es-ES) e id.
- Porcentaje = anual de la categoría / anual total, con un decimal (`formatPercent`, «35,1 %»). Ni los mensuales ni los porcentajes redondeados se ajustan: su suma puede diferir del total (hasta 1 céntimo por categoría, o unas décimas del 100 %), y una nota indica que **el total es la referencia**.
- Gráfico de anillo (`PieChart` de tamaño fijo, color de la categoría en el `fill` de cada dato) y una tabla visible (categoría, mensual, anual, porcentaje y fila «Total») que hace de leyenda y de alternativa accesible. Sin activas: estado vacío en lugar del gráfico.

### 13.7 Evolución de pagos registrados

- `monthlyPaymentsSeries(payments, today, 12)`: 12 meses naturales hasta el actual (incluido), en orden cronológico, con 0 en los meses sin pagos; los pagos fuera del rango se ignoran (no se proyecta nada).
- Selector «6 meses» / «12 meses» (`aria-pressed`, estado local; por defecto 6): el modelo trae las dos series, así que cambiar no hace peticiones. La descripción muestra el total del periodo.
- `BarChart` en un `ResponsiveContainer` de altura fija; el mes en curso, resaltado (`--primary`) y marcado «(en curso)». Tabla `sr-only` con mes, importe y número de pagos, dentro de un `div.sr-only` (sobre una `<table>`, `sr-only` no limita el ancho y desbordaba a 375 px). Los gráficos usan `accessibilityLayer={false}` y un contenedor `aria-hidden`: la alternativa accesible son las tablas.

### 13.8 Renovaciones

- `upcomingRenewals(subs, today, 30)`: `active` con la renovación **almacenada** entre hoy y hoy + 30 (incluidos), por fecha y nombre; nunca se avanza la fecha (§11.4). Se muestran las 5 primeras con nombre (enlace al detalle), categoría, periodicidad, importe, fecha, «Hoy»/«Mañana»/«En N días» y el grupo de `getRenewalIndicator` («Renueva hoy», «Próximos 7 días», «Próximos 30 días»); si hay más, «Se muestran 5 de N renovaciones.». «Ver todas» enlaza a `/subscriptions?status=active&sort=renewal-asc`.
- Sin próximas: «No tienes renovaciones en los próximos 30 días.».

### 13.9 Vencidas

- `overdueRenewals(subs, today)`: `active` con la renovación almacenada anterior a hoy, de la más antigua a la más reciente. Sección «Renovaciones vencidas (N)» sobre los gráficos, con «Vencida el dd/mm/aaaa (hace N días)», el importe del **periodo pendiente** (no una deuda acumulada: cada pago avanza un periodo, §12.2) y «Registrar pago de X», que abre `RegisterPaymentDialog` con esa suscripción fija.
- Sin vencidas, una línea discreta: «Sin renovaciones vencidas: tus suscripciones activas están al día.».

### 13.10 Obtención de datos

`loadDashboardData` lanza **cuatro consultas en paralelo** con el cliente de la sesión, filtradas por `user_id` (además de RLS), solo con las columnas necesarias y sin N+1:

1. Suscripciones (todas) con la categoría embebida: `fetchAllRows`, orden por `id`.
2. Pagos con `payment_date` entre el día 1 del mes de hace 11 meses (`paymentsRangeStart`) y hoy: `fetchAllRows` con paginación por clave (`payment_date desc, created_at desc, id desc`, issue #24). Cubre la evolución de 12 meses y todo el año en curso; **nunca se lee todo el historial**.
3. Últimos 5 pagos de todo el historial (pueden ser anteriores al rango), con la suscripción y su categoría actual embebidas: `limit(5)` con el mismo orden total.
4. Categorías (todas): `fetchAllRows`, para el selector del diálogo «Nueva suscripción» (las embebidas en 1 solo incluyen las que están en uso).

Si cualquier consulta falla, el resultado es `{ ok: false }` y la página muestra el encabezado y un error con «Reintentar» (`router.refresh()`): un error nunca se presenta como ceros. Las sumas se hacen en el dominio, sin RPC, vistas ni tablas (volumen personal).

### 13.11 Revalidación

Las Server Actions que cambian datos del dashboard llaman a `revalidatePath("/dashboard")`: crear, editar, cambiar de estado y eliminar suscripciones (`subscriptions/actions.ts`), crear, editar y eliminar categorías (`categories/actions.ts`: nombre y color embebidos) y `registerPayment` (desde la etapa 6). Las acciones lanzadas desde el propio dashboard devuelven la página actualizada en la misma respuesta.

### 13.12 Componentes reutilizados

`SubscriptionFormDialog` (botón «+ Suscripción», con nombre accesible «Añadir suscripción»; acción rápida «Nueva suscripción»; estado vacío), `RegisterPaymentDialog` (vencidas con la suscripción fija; «Registrar pago» de las acciones rápidas y de «Últimos pagos» con el selector de activas), `PaymentCategoryLabel`, `paymentDetailLabel` y `paymentPath` de pagos (`paymentDetailLabel` se movió a `payments/filters.ts`, puro, para usarlo desde el modelo; `payment-list.tsx` lo reexporta), `ColorSwatch`/`UNCATEGORIZED_COLOR` de categorías, etiquetas de suscripciones (`BILLING_CYCLE_LABELS`, `UNCATEGORIZED_LABEL`), `EmptyState`, `FormAlert` y componentes shadcn/ui. Excepción documentada a §2: el dashboard importa estos elementos de otros features.

### 13.13 Seguridad

- `requireUser` en la página (sin sesión → `/login?next=/dashboard`); cliente con la clave publicable y la sesión; filtro por el `user_id` verificado y RLS como barrera final. Nunca `service_role`.
- Las consultas con el id de otro usuario devuelven listas vacías (RLS) y un cliente anónimo recibe error. Ningún dato ajeno aparece en el dashboard (integración y E2E).
- Solo lectura: las escrituras pasan por las Server Actions existentes, que validan con Zod y toman la identidad de la sesión.

### 13.14 Limitaciones y decisiones

- Los porcentajes y los mensuales por categoría no se ajustan para sumar exactamente el total (§13.6).
- La evolución solo cubre 12 meses naturales; el historial completo está en `/payments`.
- El importe de las próximas renovaciones usa el precio actual (estimado), no el que se acabe pagando.
- El saludo usa la parte local del email: no hay nombre de perfil.
- Gráfico de anillo en lugar de barras para el gasto por categoría (nota «Etapa 7» de RF-05.5), con la tabla como referencia exacta.
- Con `<Activity>` de Next 16, el dashboard queda montado y oculto tras navegar en el cliente: sus `aria-label` (p. ej. «Suscripciones por estado») pueden coincidir con un `getByLabel` no exacto en otra página; los tests usan `exact: true` o filtran por elementos visibles.

Pruebas: `tests/unit/domain-dashboard.test.ts`, `dashboard-model.test.ts` y `domain-dates.test.ts` (`formatLongDate`); `tests/integration/dashboard.test.ts`; `tests/e2e/dashboard.spec.ts` (con `tests/e2e/helpers/dashboard.ts`); y el recorrido del dashboard en `tests/dev/dev-validation.spec.ts`. Detalle en `TESTING_GUIDELINES.md` §3 «Dashboard (etapa 7)».

## 14. Seguridad HTTP y rendimiento (etapa 9)

### 14.1 Cabeceras de seguridad (QA-004, QA-005)

`next.config.ts` exporta una función de la fase (`phase`) que aplica con `headers()`, en `/:path*` (todas las rutas, públicas y privadas, también las del proxy), las cabeceras de `src/lib/security-headers.ts` (módulo puro con tests unitarios), y fija `poweredByHeader: false` (sin `X-Powered-By`):

| Cabecera | Valor |
|---|---|
| `Content-Security-Policy` | `default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self' <origen de NEXT_PUBLIC_SUPABASE_URL>; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'` (en `next dev`, además `'unsafe-eval'` en `script-src`) |
| `X-Frame-Options` | `DENY` (redundante con `frame-ancestors`, para navegadores antiguos) |
| `X-Content-Type-Options` | `nosniff` |
| `Referrer-Policy` | `strict-origin-when-cross-origin` (el enlace «Sitio web» de una suscripción no envía la ruta interna) |
| `Permissions-Policy` | `camera=(), microphone=(), geolocation=(), payment=(), usb=()` (la app no usa ninguna) |

Decisiones:

- **`'unsafe-inline'` en `script-src` y `style-src`, sin nonce**. Next inyecta scripts en línea para la hidratación y la carga del RSC (`self.__next_f.push`), `next-themes` añade un script en línea antes de pintar (evita el parpadeo de tema) y Recharts y Sonner usan estilos en línea. Una CSP con nonce exige generarlo por petición en el proxy, y con `cacheComponents` y el prerenderizado parcial eso obliga a renderizar todas las rutas dinámicamente (`/login`, `/register`… dejarían de ser estáticas); no compensa en una app sin contenido HTML de terceros: React escapa todo el contenido del usuario, no hay `dangerouslySetInnerHTML` y `website_url` solo admite `http(s)` (Zod y check de la BD). El resto de directivas sí limita el impacto de un XSS: ningún script, estilo, imagen, fuente ni conexión de otro origen (salvo la API de Supabase en `connect-src`), sin `<object>`, sin cambiar `<base>` y sin enviar formularios fuera.
- **`connect-src`** incluye el origen de `NEXT_PUBLIC_SUPABASE_URL` (leído al cargar la configuración, en el build o en `next dev`) por si el cliente de navegador de Supabase (`src/lib/supabase/client.ts`) se usa; hoy todas las llamadas a Supabase se hacen en el servidor. El HMR de `next dev` (WebSocket del mismo origen) queda cubierto por `'self'`.
- **`'unsafe-eval'` solo en `next dev`** (fase `PHASE_DEVELOPMENT_SERVER`): React lo usa en desarrollo para reconstruir pilas de llamadas; el build de producción no lo permite.
- **Sin `Strict-Transport-Security`** en la app: en local se sirve por HTTP y Vercel ya envía HSTS en sus dominios `*.vercel.app`.
- Las cabeceras de `headers()` se calculan en el build: si cambia `NEXT_PUBLIC_SUPABASE_URL` hay que volver a compilar (en Vercel, cada despliegue compila).

**Comprobar en producción (etapa 10)**: (1) `curl -sI https://<url>/login` y una ruta privada con sesión muestran las cinco cabeceras, sin `X-Powered-By`, y `connect-src` con la URL **de producción** de Supabase; (2) Vercel envía `Strict-Transport-Security` (si se usa un dominio propio sin ella, añadirla: `max-age=63072000; includeSubDomains; preload`); (3) la consola del navegador no muestra violaciones de CSP en login, registro, dashboard (gráficos), suscripciones, pagos, cambio de tema y notificaciones; (4) si se activa Vercel Analytics, Speed Insights o la barra de comentarios de las *preview*, ampliar `script-src`/`connect-src` con sus orígenes; (5) el enlace de confirmación de correo (`/auth/confirm`) y la recuperación de contraseña siguen funcionando (en producción, pendiente: requiere antes un SMTP propio y las plantillas, [DEPLOYMENT.md](DEPLOYMENT.md) §5.3).

- **Zod sin JIT (QA-014)**. Zod 4 comprueba al construir el primer `z.object` si puede compilar validadores con `new Function("")`. La CSP de producción lo bloquea; Zod captura la excepción y funciona igual, pero el navegador registraba una violación `script-src eval` en **cada carga de página** (Lighthouse: buenas prácticas 96 en vez de 100). No se relaja la CSP: `src/lib/zod.ts` ejecuta `z.config({ jitless: true })` y reexporta `z`, y todos los esquemas importan Zod desde ahí (nunca desde `"zod"`; `tests/unit/zod-entry.test.ts` lo comprueba recorriendo `src/`). Al evaluarse ese módulo antes que quien lo importa, la opción está activa antes de crear cualquier esquema, en el cliente y en el servidor. Con `jitless` Zod no intenta `new Function` y valida igual (mismos resultados, sin la ruta compilada, irrelevante para formularios de este tamaño). Regla para código nuevo: importar `z` de `@/lib/zod`; las `import type` de `"zod"` sí se permiten.

Pruebas: `tests/unit/security-headers.test.ts` (directivas, origen de Supabase, fase de dev y `next.config.ts`); `tests/unit/zod-entry.test.ts` (único punto de entrada de Zod, `jitless` activo y sin llamadas a `Function`); E2E de Testing `tests/e2e/testing-audit-security-headers.spec.ts` (cabeceras en rutas públicas y privadas del build) y `tests/e2e/testing-iter2-edit-and-csp.spec.ts` (ningún evento `securitypolicyviolation` en las pantallas del build de producción). Nota: en la iteración 1 se afirmó aquí que la suite E2E y `test:dev` demostraban la ausencia de errores de CSP; no era cierto. `test:dev` permite `'unsafe-eval'` y Playwright no entrega como mensajes de `console` las violaciones de CSP, así que la violación de Zod pasó inadvertida hasta la prueba de Testing con `securitypolicyviolation` (QA-014).

### 14.2 Rendimiento: medición de Lighthouse (QA-013)

Medición completa en `DESIGN_SYSTEM.md` §10.1 (entorno, configuración, resultados antes/después y el experimento con la carga diferida de los gráficos). Resultado: diferir Recharts no redujo el TBT de `/dashboard` (dominado por la hidratación de React del árbol cliente `DashboardView`) y se revirtió; el LCP es un texto que llega en el HTML transmitido y varía entre 1 y 4,6 s con el mismo build por la simulación de Lighthouse. Sin cambios de código; queda a decisión del Orchestrator (DEFERRED).


## 15. Modo demo (etapa 12, ADR-15, D19)

Cualquier visitante puede probar la aplicación en un clic, sin registrarse. Estado en producción: **pendiente** (los pasos están en [DEPLOYMENT.md](DEPLOYMENT.md) §15 y no se han ejecutado).

### 15.1 Flujo

1. En `/login` (y en `/register`) el botón **«Probar demo»** (`src/features/demo/components/demo-button.tsx`; un botón, no un formulario: el login conserva un único formulario; no se desactiva antes de hidratar, para no cambiar de estado visual durante la hidratación, y sin JavaScript un clic no hace nada) llama dentro de una transición a la Server Action `startDemo` (`src/features/demo/actions.ts`), envuelta en `callAction` para que un fallo de red se muestre en línea (`role="alert"`) sin pasar por el error boundary.
2. `startDemo` comprueba la sesión con `getUser()`: con una cuenta registrada no hace nada y redirige al dashboard; con una sesión demo la reutiliza; sin sesión llama a `supabase.auth.signInAnonymously()` (las cookies de sesión las escribe `@supabase/ssr`, como en el login).
3. Llama a la RPC `create_demo_data()` con esa sesión y redirige a `/dashboard`. Si la RPC falla en una sesión recién abierta, la cierra (`signOut`, `scope: "local"`) para no dejar una demo vacía.
4. Errores de `signInAnonymously` → `getDemoSignInErrorMessage` (`src/features/demo/messages.ts`, puro y con tests): anónimos desactivados, límite de tasa (429), fallo de red o del servicio y genérico; nunca el texto interno.

La acción no recibe datos del cliente (no hay campos), así que no hay esquema Zod: la identidad sale de la sesión y la RPC no tiene argumentos.

### 15.2 Usuarios anónimos

- Un usuario anónimo es una fila de `auth.users` con `is_anonymous = true`, sin email; su JWT tiene `role = authenticated` y el claim `is_anonymous = true`. Para la BD es un `authenticated` más: **la RLS de siempre (D9) lo aísla** de los demás usuarios, demo o registrados, sin políticas nuevas.
- El trigger de alta (D16) también se dispara para él: recibe las 10 categorías predeterminadas.
- `getCurrentUser` (`src/features/auth/session.ts`) expone `isAnonymous` (de `user.is_anonymous`, validado por `getUser()`). El proxy y `requireUser` lo tratan como cualquier sesión: `/login` y `/register` llevan al dashboard.
- Interfaz: `getUserDisplayLabel` muestra **«Usuario demo»** en lugar del email (cabecera y menú de usuario, que indica «Sesión de demostración»); el saludo del dashboard es «Hola.»; `/reset-password` y `updatePassword` tratan una sesión demo como una sesión sin recuperación.
- **Aviso de modo demo** (`demo-notice.tsx`): región «Modo demo» bajo la cabecera de todas las páginas privadas, con el texto «Estás en modo demo: los datos son de ejemplo y se eliminarán en 24 h.» y el botón **«Crear una cuenta»**, un formulario `POST /auth/signout` con `next=register`: cierra la sesión demo (navegación completa, como el logout) y lleva a `/register` (`getSignOutRedirectPath`, lista cerrada: cualquier otro valor lleva al login). Los datos de la demo no se transfieren a la cuenta nueva.

### 15.3 Base de datos (migración `20261210120000_demo_mode.sql`)

- **`public.create_demo_data() returns boolean`**: `SECURITY DEFINER`, `search_path` vacío, propietario `postgres`, `EXECUTE` solo para `authenticated`. Rechaza (`P0001`) sin usuario (`not_authenticated`) y a cualquier cuenta que no sea anónima **según el claim del JWT y según `auth.users.is_anonymous`** (`not_anonymous`): nunca escribe en una cuenta registrada ni en otra cuenta que no sea `auth.uid()`. Serializa las llamadas de la misma cuenta con `pg_advisory_xact_lock` y es idempotente (si la cuenta ya tiene suscripciones devuelve `false` sin tocar nada). Repone las categorías predeterminadas que falten y crea 9 suscripciones (las del script `supabase/demo/seed-demo.sql`: 4 periodicidades, 7 activas, 1 pausada y 1 cancelada) con fechas relativas al «hoy» de Europe/Madrid y sus pagos con `register_subscription_payment` (D17), y devuelve `true`. Resultado: gasto mensual 84,21 € y anual 1010,52 €, renovaciones en los próximos 7 y 30 días, una vencida, gráficos de categorías y evolución con datos y últimos pagos.
- **`private.purge_expired_demo_users() returns integer`**: `SECURITY DEFINER`, `search_path` vacío, propietario `postgres`, sin `EXECUTE` para `PUBLIC`, `anon`, `authenticated` ni `service_role` (y el esquema `private` no está expuesto). Borra de `auth.users` las cuentas con `is_anonymous is true` y `created_at` de hace más de 24 h; sus categorías, suscripciones y pagos caen en cascada (D2/D3). Devuelve cuántas borró.
- **`pg_cron`**: `create extension if not exists pg_cron with schema pg_catalog` y la tarea `purge-expired-demo-users` (`17 * * * *`, cada hora, como `postgres`). Disponible en el Supabase local y en el plan Free.

### 15.4 Configuración y límites

- Local (`supabase/config.jsonc`): `auth.enable_anonymous_sign_ins = true` y `auth.rate_limit.anonymous_users = 300` (por hora y por IP; elevado solo en local porque las suites crean usuarios demo desde la misma IP).
- Producción: `enable_anonymous_sign_ins = true` y `rate_limit.anonymous_users = 30` con la configuración mínima (DEPLOYMENT §15). Como `signInAnonymously` se llama desde el servidor, la IP que limita Supabase es la de Vercel: en la práctica es un tope global de demos nuevas por hora.
- Sin CAPTCHA (mejora opcional documentada en DEPLOYMENT §15), sin dominios nuevos en la CSP (la sesión se abre en el servidor) y sin `service_role`.
- Sin bandera de configuración propia: el modo demo se activa o desactiva con el ajuste de Supabase Auth; si está desactivado, el botón muestra «El modo demo no está disponible en este momento…».

### 15.5 Pruebas

Unitarias (`tests/unit/demo-messages.test.ts`, `sign-out-redirect.test.ts`, `demo-cleanup.test.ts`); integración (`tests/integration/demo-mode.test.ts`: sesión anónima con sus claims y categorías, creación de datos y dashboard, idempotencia también simultánea, rechazo a una cuenta registrada y a `anon`, aislamiento entre dos usuarios demo y frente a una cuenta registrada, limpieza no ejecutable por la API); pgTAP (`supabase/tests/database/demo_mode.test.sql`: propiedades y privilegios de las dos funciones, `pg_cron` y la tarea, rechazos de la RPC, idempotencia y limpieza que solo borra anónimos de más de 24 h, con sus datos en cascada); E2E (`tests/e2e/demo.spec.ts`: login y registro → dashboard con datos y aviso, «Usuario demo», «Crear una cuenta», cierre de sesión, fallo de red, axe en tema claro y oscuro y 375 px). La limpieza de cuentas de las suites (`tests/integration/helpers/test-users-cleanup.ts`) borra además, solo en el Supabase local, los usuarios anónimos sin email (`ANONYMOUS_USERS_CONDITION`).
