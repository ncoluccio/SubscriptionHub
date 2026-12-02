# Arquitectura — SubscriptionHub

## 1. Visión general

```
Navegador ──► Vercel (Next.js App Router)
               ├─ Server Components  → lecturas (supabase-js con cookies de sesión)
               ├─ Server Actions     → mutaciones validadas con Zod
               ├─ proxy/middleware   → refresco de sesión y protección de rutas
               └─ Route Handler      → /auth/confirm (confirmación de email)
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
| Próxima renovación almacenada con día ancla (D5, §9.6) | Permite ordenar y filtrar en SQL; el ancla evita el desfase de fin de mes. Sin jobs programados: la app la mantiene al crear/editar/renovar y, al mostrar, avanza una fecha ya pasada (RN-05). |
| Lógica de negocio pura en `src/lib/domain` | Testeable con Vitest sin red ni base de datos. |
| Importes como `numeric(10,2)` en BD y céntimos en el dominio | Sin errores de coma flotante. |
| Sin `service_role` | La app, los tests, el seed y la CI operan siempre como el usuario autenticado (o como `postgres` en local para migraciones, seed y pgTAP). |
| Supabase local (CLI + Docker) para desarrollo y pruebas | Entorno aislado, reproducible y gratuito; también en CI (§8, §9). |

## 2. Estructura de carpetas

```
src/
  app/
    (auth)/login/page.tsx
    (auth)/register/page.tsx
    (app)/layout.tsx                 # shell autenticado: navegación, tema, logout
    (app)/dashboard/page.tsx
    (app)/subscriptions/page.tsx     # listado + búsqueda/filtros
    (app)/subscriptions/new/page.tsx
    (app)/subscriptions/[id]/page.tsx       # detalle + pagos
    (app)/subscriptions/[id]/edit/page.tsx
    (app)/categories/page.tsx
    (app)/payments/page.tsx          # historial global
    auth/confirm/route.ts
    layout.tsx  page.tsx (redirige a /dashboard)  not-found.tsx  error.tsx
  components/
    ui/                              # shadcn/ui (generado)
    layout/                          # header, nav, theme-toggle
    shared/                          # money, empty-state, confirm-dialog
  features/
    auth/        actions.ts schemas.ts components/
    categories/  actions.ts queries.ts schemas.ts components/
    subscriptions/ actions.ts queries.ts schemas.ts components/
    payments/    actions.ts queries.ts schemas.ts components/
    dashboard/   queries.ts components/ (charts, stats, upcoming)
  lib/
    supabase/    env.ts server.ts client.ts (proxy.ts en la etapa 3)
    domain/      billing.ts money.ts dates.ts   # puro, sin I/O
    utils.ts
  types/database.ts                  # tipos generados desde el esquema (npm run db:types; no editar a mano)
  proxy.ts                           # o middleware.ts según la versión de Next.js instalada
supabase/
  config.jsonc                       # configuración del Supabase local (CLI)
  migrations/                        # SQL versionado (<timestamp>_<nombre>.sql)
  seed.sql                           # datos ficticios SOLO para local (db reset)
  tests/database/                    # tests pgTAP (npm run test:db)
tests/
  unit/            # Vitest: dominio, esquemas
  integration/     # Vitest: integridad y RLS contra el Supabase local de pruebas (helpers/ incluido)
  e2e/             # Playwright
  helpers/         # infraestructura de pruebas (p. ej. test-env.ts: guardia del entorno de pruebas)
docs/
  test-reports/    # informes del agente Testing
.github/workflows/ci.yml
```

Reglas de dependencia: `app → features → lib`. `lib/domain` no importa nada de React, Next ni Supabase. Un feature no importa de otro feature salvo sus `queries`/`schemas` públicos.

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
| color | text | NOT NULL, `check (color ~ '^#[0-9a-f]{6}$')` (la pertenencia a la paleta de RF-02.6 se valida con Zod contra la constante `CATEGORY_COLORS` de `src/features/categories/schemas.ts`) |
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

La regla "fecha no futura" (RN-10) se valida en Zod con la fecha de `Europe/Madrid`; no se pone `check` en BD para evitar problemas de zona horaria (y porque `current_date` no es inmutable). Sin `updated_at`: los pagos no se editan en la aplicación (RF-04: se registran y se eliminan).

### Integridad referencial y borrados

| Operación | Resultado | Mecanismo |
|---|---|---|
| Borrar una categoría usada por alguna suscripción | Rechazado (`23503`) | FK compuesta NO ACTION (D2). El usuario debe reasignar antes sus suscripciones (p. ej. a "Sin categoría") |
| Borrar una suscripción con pagos | Rechazado (`23503`) | FK compuesta NO ACTION (D3). El usuario la cancela o elimina antes sus pagos explícitamente |
| Asociar una categoría o una suscripción de otro usuario | Rechazado | RLS (`42501`) y, además, la FK compuesta exige el mismo `user_id` |
| Borrar la cuenta (`auth.users`) | Borra en cascada categorías, suscripciones y pagos | `ON DELETE CASCADE` en los tres `user_id`; NO ACTION se comprueba al final de la sentencia |

### Seguridad (RLS y privilegios)

- `enable row level security` y `force row level security` en las tres tablas.
- Privilegios mínimos: `revoke all` a `public`, `anon`, `authenticated` y `service_role`; `grant select, insert, update, delete` solo a `authenticated`. `anon` no tiene ningún privilegio (sin sesión, cualquier operación falla con `42501`). `config.jsonc` fija `api.auto_expose_new_tables = false` para que en local ninguna tabla se exponga sin GRANT explícito.
- Una política por operación y tabla, `to authenticated`:

| Tabla | select (`using`) | insert (`with check`) | update (`using` / `with check`) | delete (`using`) |
|---|---|---|---|---|
| categories | `user_id = (select auth.uid())` | `user_id = (select auth.uid())` | propio / propio | propio |
| subscriptions | propio | propio **y** (`category_id is null` o la categoría es propia) | propio / propio **y** categoría propia o null | propio |
| payments | propio | propio **y** la suscripción es propia | propio / propio **y** suscripción propia | propio |

"Propio" = `user_id = (select auth.uid())` (el `select` evita reevaluar `auth.uid()` por fila). El `with check` de update impide transferir la propiedad (cambiar `user_id`). Condiciones de propiedad cruzada (RN-12):

- `subscriptions`: `category_id is null or exists (select 1 from public.categories c where c.id = subscriptions.category_id and c.user_id = (select auth.uid()))`.
- `payments`: `exists (select 1 from public.subscriptions s where s.id = payments.subscription_id and s.user_id = (select auth.uid()))`.

Función y triggers: `public.set_updated_at()` (`security invoker`, `set search_path = ''`, sin `EXECUTE` para `public`, `anon` ni `authenticated`) con los triggers `categories_set_updated_at` y `subscriptions_set_updated_at` (`before update`). No hay funciones `SECURITY DEFINER` ni otras funciones o triggers.

## 4. Autenticación

- Supabase Auth con email y contraseña mediante `@supabase/ssr` (cookies).
- `proxy.ts` (o `middleware.ts`) refresca la sesión y redirige según RF-01.4.
- En cada Server Action y query se obtiene el usuario con `supabase.auth.getUser()`; si no existe, error/redirección.
- Confirmación de email: desactivada en el Supabase local de desarrollo y pruebas (`supabase/config.jsonc`, §9.1); en producción puede activarse, y `/auth/confirm` gestiona el enlace.
- Contraseña mínima de 8 caracteres también en Auth (`auth.minimum_password_length = 8`, RF-01.1).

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

- `money.ts`: `toCents`, `fromCents`, `formatEUR`.
- `billing.ts`: `annualCostCents(amountCents, cycle)` (entero, RN-01), `monthlyFromAnnualCents(annualCents)` (divide entre 12 y redondea half-up; solo para mostrar, RN-04), `getNextRenewalDate(startDate, cycle, status, today)` (`null` si `status` no es `active`, RN-07; si no, RN-05/RN-06, calculada desde el ancla = día de `startDate`; se usa para fijar `next_billing_date` al crear/editar y para avanzarla al mostrar si la almacenada es anterior a hoy), `isRenewalWithin(date, today, days)` (límites incluidos), `summarizeSpending(subscriptions)` (suma de costes anuales de las `active`, total y por categoría, RN-02, RN-03).
- Regla de agregación (RN-04): se suman siempre costes anuales en céntimos enteros y se divide entre 12 una sola vez, sobre el total, al mostrar. Nunca se suman equivalentes mensuales ya redondeados. El mensual por categoría se redondea por separado, así que la suma de las barras puede diferir del total mensual en hasta 1 céntimo por categoría; el total es la referencia (RN-03).
- `dates.ts`: `todayInMadrid()`, `addMonthsClamped`, formato en español.

## 6. Tema, idioma y UI

- `next-themes` para claro/oscuro/sistema; variables CSS de shadcn/ui.
- `<html lang="es">`; textos en español directamente en los componentes (sin librería i18n: un solo idioma).
- Recharts para el gráfico de gasto por categoría (barras o donut) con colores de la categoría.

## 7. Entornos y variables

| Variable | Uso | Público | Archivo local |
|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | URL del proyecto Supabase | Sí | `.env.local` (desarrollo) y `.env.test.local` (pruebas) |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Clave publicable/anon (protegida por RLS) | Sí | `.env.local` y `.env.test.local` |
| `NEXT_PUBLIC_SITE_URL` | URL base para redirecciones de auth | Sí | `.env.local` |
| `SUPABASE_ENV` | Marca de entorno; debe valer `test` para ejecutar pruebas con BD | No (solo tests) | `.env.test.local` |
| `SUPABASE_TEST_PROJECT_REF` | Solo si se usa un proyecto **remoto** exclusivo de pruebas: ref (o lista separada por comas) de los proyectos de pruebas permitidos. Sin ella, la guardia rechaza cualquier URL remota. Supabase local no la necesita | No (solo tests) | `.env.test.local` |
| `SUPABASE_PRODUCTION_PROJECT_REF` | Ref del proyecto de producción (o su URL `https://<ref>.supabase.co`, que se normaliza a la ref); si la URL de pruebas coincide, las pruebas abortan. Recomendada | No (solo tests) | `.env.test.local` |
| `E2E_BASE_URL` | URL contra la que corre Playwright (por defecto `http://localhost:3000`) | No (solo tests) | `.env.test.local` |

Entornos, claramente separados:

| Entorno | Configuración | Base de datos |
|---|---|---|
| Desarrollo | `.env.local` (plantilla `.env.example`), leído por `next dev`/`next start` | Supabase local (`npx supabase start`, con el seed de §9) o un proyecto de desarrollo; nunca producción |
| Pruebas automatizadas | `.env.test.local` (plantilla `.env.test.example`), generado a partir de `npx supabase status -o env`; en CI lo genera el workflow | **Supabase local** (CLI + Docker), efímero en CI |
| Producción | Variables de entorno de Vercel | Proyecto Supabase de producción (etapa 10): solo migraciones, nunca el seed |

**Es obligatorio un entorno Supabase independiente y aislado para cualquier prueba que interactúe con la base de datos** (`npm run test:integration`, `npm run test:db` y los E2E que usen BD). Desde la etapa 2, el entorno de pruebas oficial es **Supabase local con la CLI** (`supabase` en `devDependencies`, requiere Docker), tanto en local como en CI: no hay ningún proyecto remoto de pruebas. Un proyecto remoto exclusivo de pruebas sigue siendo posible, pero solo si se identifica explícitamente con `SUPABASE_TEST_PROJECT_REF`. **Está prohibido ejecutar pruebas automatizadas contra la base de datos de producción.**

Carga de variables en las pruebas: `npm run test:integration` (`vitest.integration.config.mts`) y `npm run test:e2e` (`playwright.config.ts`) cargan explícitamente `.env.test.local` mediante `loadTestEnvFile` de `tests/helpers/test-env.ts`; **nunca leen `.env.local`** (Vitest se configura con `envDir: false`). Si `.env.test.local` existe, sus valores prevalecen sobre los del proceso.

Guardia (`tests/helpers/test-env.ts`; tests en `tests/unit/test-env.test.ts`, `tests/unit/test-env-edge-cases.test.ts` y `tests/unit/test-env-allowed-target.test.ts`). Los configs de pruebas usan `resolveSupabaseTestEnv`, que aplica dos barreras:

1. `assertSupabaseTestEnv` aborta con un mensaje claro si (1) faltan `SUPABASE_ENV`, `NEXT_PUBLIC_SUPABASE_URL` o `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`; (2) `SUPABASE_ENV` no es `test`; (3) la URL no es válida o un proyecto remoto no usa https (http solo para Supabase local: `localhost`, `127.0.0.1`, `[::1]`); (4) `SUPABASE_PRODUCTION_PROJECT_REF`, si está declarada, no es interpretable (se acepta la ref, letras y dígitos con las mayúsculas normalizadas a minúsculas, o la URL `https://<ref>.supabase.co`), o (5) la URL coincide con esa ref de producción.
2. `assertAllowedSupabaseTestTarget` (identificación explícita del entorno permitido, etapa 2): Supabase local se acepta siempre (no puede ser producción); una URL remota solo se acepta si su ref figura en `SUPABASE_TEST_PROJECT_REF`. Así, aunque se copie por error la URL y la clave de producción con `SUPABASE_ENV=test` y sin declarar la ref de producción, las pruebas abortan.

`test:integration` aplica la guardia siempre; Playwright la aplica siempre que haya configuración de Supabase. El servidor de E2E (`webServer`: `next build` + `next start`) se arranca con `NODE_ENV=test`, con lo que Next.js no carga `.env.local` (comportamiento documentado de Next: con `NODE_ENV=test` solo lee `.env.test.local`, `.env.test` y `.env`; el bundle sigue siendo de producción); además recibe siempre las variables de Supabase validadas por la guardia, o vacías si no hay entorno de pruebas. `tests/unit/playwright-config.test.ts` verifica que el `webServer` usa `NODE_ENV=test` y recibe las variables de Supabase, y `tests/unit/next-env-loading.test.ts` fija ese comportamiento de Next (`@next/env`, declarada en `devDependencies` con la misma versión exacta que `next`).

Las pruebas solo usan la clave publicable, nunca `service_role` ni la `SECRET_KEY` local: cada test crea sus propios usuarios con email único (`<prefijo>+<timestamp>-<aleatorio>@example.test`) mediante `signUp` + `signInWithPassword`, lo que requiere la confirmación de email desactivada en el entorno de pruebas (`supabase/config.jsonc`, §4), y opera con la sesión de cada usuario.

Ya no hay secretos de Supabase en GitHub: CI no depende de ningún proyecto remoto (§8). Las claves del Supabase local (de demostración, iguales en todas las instalaciones de la CLI) tampoco se versionan: cada desarrollador las obtiene con `npx supabase status -o env`.

## 8. CI/CD

- GitHub Actions (`.github/workflows/ci.yml`), disparadores: `push` a `develop` y `main`, y `pull_request` hacia `develop` y `main`. Tres jobs independientes; ninguno se omite.
- Job `quality`: `npm ci` → lint → typecheck → format:check → test (unitarios) → test:coverage → build.
- Job `integration` (**obligatorio**, sin `if`): `npm ci` (instala la CLI `supabase` fijada en `package.json`) → `npx supabase start -x studio,mailpit,imgproxy,storage-api,realtime,edge-runtime,logflare,vector,supavisor` (solo Postgres, Auth, PostgREST, Kong y pg-meta; stdout descartado porque incluye las claves locales) → `npx supabase db reset` (migraciones y seed desde cero) → `npx supabase db lint --schema public --fail-on warning` → `npm run test:db` (pgTAP) → `npm run db:types` + `git diff --exit-code src/types/database.ts` (tipos al día) → genera `.env.test.local` desde `npx supabase status -o env` (enmascara con `::add-mask::` todas las claves y secretos, no imprime nada y borra el archivo temporal) → `npm run test:integration` → `npx supabase stop --no-backup` (siempre). Si cualquier paso falla (Docker, CLI, migración, tests), el job y el workflow fallan.
- Job `e2e` (`npm run test:e2e`, Chromium): en la etapa 2 solo contiene el smoke de la página inicial, que no usa Supabase, y se ejecuta sin configuración de Supabase. Los E2E con BD (etapa 3 en adelante) usarán también un Supabase local en el runner, igual que `integration`. Publica `playwright-report/` como artefacto.
- El job `check-secrets` de la etapa 1 se ha **eliminado**: existía para decidir si había secretos de un proyecto remoto de pruebas y exigir `SUPABASE_PRODUCTION_PROJECT_REF`; con Supabase local en el runner no hay secretos que comprobar y la integración ya no puede omitirse.
- Scripts (`package.json`): `dev`, `build`, `start`, `lint`, `typecheck` (`next typegen && tsc --noEmit`), `format` / `format:check` (Prettier), `test` = Vitest solo sobre `tests/unit/` (no necesita red ni credenciales); `test:coverage` = lo mismo con `@vitest/coverage-v8` y umbral del 90 % de líneas en `src/lib/domain/`; `test:integration` = Vitest sobre `tests/integration/` (carga `.env.test.local`, aplica la guardia; falla con un mensaje claro si falta la configuración); `test:db` = `supabase test db` (pgTAP, `supabase/tests/database/`); `db:types` = `supabase gen types typescript --local --schema public > src/types/database.ts && prettier --write src/types/database.ts`; `test:e2e` = Playwright (compila y arranca la app si `E2E_BASE_URL` es local).
- Vercel conectado al repositorio: despliegue de producción desde la rama `main`.

## 9. Supabase local, migraciones, tipos, seed y decisiones de modelo de datos (etapa 2)

### 9.1 Supabase local

- CLI `supabase` como `devDependency` con versión exacta (3.5.0): `npx supabase …` usa siempre la misma versión en local y en CI.
- `supabase/config.jsonc` (formato de la CLI 3.x, equivalente al antiguo `config.toml`), versionado y sin secretos (los valores sensibles de proveedores externos usan `env(...)` y están desactivados). Ajustes del proyecto: `project_id = subscriptionhub`; `auth.email.enable_confirmations = false` (en local, para que los tests y el desarrollo creen usuarios con `signUp` sin `service_role`); `auth.minimum_password_length = 8` (RF-01.1); `auth.site_url = http://localhost:3000` y redirecciones a `/auth/confirm`; `auth.rate_limit.sign_in_sign_ups = 1000` (solo local: cada ejecución de los tests registra varios usuarios desde la misma IP); `api.auto_expose_new_tables = false` (los privilegios se conceden solo en las migraciones); Realtime, Storage, Edge Functions y Analytics desactivados (no se usan). Studio (`http://127.0.0.1:54323`) y Mailpit siguen disponibles en local.
- `supabase/.gitignore` (generado) excluye `.branches`, `.temp` y archivos `.env` de la carpeta.
- Comandos: `npx supabase start` (arranca y aplica migraciones + seed la primera vez), `npx supabase db reset` (recrea la BD desde cero: migraciones + seed), `npx supabase status -o env` (URL y clave publicable para `.env.test.local`/`.env.local`), `npx supabase stop`.

### 9.2 Migraciones

- SQL versionado en `supabase/migrations/<timestamp>_<nombre>.sql`; nunca cambios manuales sin migración. Etapa 2: `20261201120000_initial_schema.sql` (enums, función `set_updated_at`, tablas, checks, índices, triggers, privilegios y políticas RLS).
- Crear una nueva: `npx supabase migration new <nombre>`, escribir el SQL, `npx supabase db reset` para aplicarla desde cero, `npm run db:types` para regenerar los tipos y versionar ambos.
- Producción (etapa 10): `supabase db push` aplica solo las migraciones. **Nunca** se usa `--include-seed`.

### 9.3 Tipos TypeScript

- `src/types/database.ts` se **genera** desde el esquema real del Supabase local (`npm run db:types`) y se versiona formateado con Prettier. No se editan ni duplican tipos a mano: el resto del código usa `Database`, `Tables<"…">`, `TablesInsert<"…">`, `Enums<"…">` y `Constants`.
- Tras cada migración: `npx supabase db reset && npm run db:types`. CI regenera los tipos y falla si difieren de los versionados.
- `numeric(10,2)` se expone como `number` en JSON. El dominio convierte a céntimos enteros (`Math.round(amount * 100)`, RN-04) en cuanto lee un importe y vuelve a euros con dos decimales solo al escribir.
- Clientes tipados con `Database`: `src/lib/supabase/server.ts` (`createServerClient` de `@supabase/ssr` con `cookies()` asíncrono de Next 16; para Server Components, Server Actions y Route Handlers) y `src/lib/supabase/client.ts` (`createBrowserClient`, Client Components). Ambos leen la configuración pública con `getSupabasePublicEnv` (`src/lib/supabase/env.ts`), que falla con un mensaje en español si falta. El proxy de refresco de sesión llega en la etapa 3.

### 9.4 Seed (solo desarrollo y pruebas)

`supabase/seed.sql`, aplicado por `npx supabase db reset` en el Supabase local. Fechas fijas, reproducible.

- Dos usuarios ficticios independientes: `ana@example.test` y `bruno@example.test`, contraseña común `subscriptionhub-demo` (ficticia, solo local). Se insertan directamente en `auth.users` + `auth.identities` con la contraseña cifrada con bcrypt (`extensions.crypt(..., gen_salt('bf'))`), con el mismo formato que crea Supabase Auth (tokens vacíos en lugar de NULL, identidad `email`). Se eligió SQL frente a un script con `auth.signUp` porque se aplica solo con `db reset`, no necesita la API en marcha, permite UUID fijos y no requiere `service_role`. Verificado: ambos inician sesión con `signInWithPassword` y cada uno ve solo sus datos.
- Por usuario: categorías Entretenimiento, Música, Productividad e Inteligencia artificial (mismos nombres en ambos usuarios); suscripciones de las 4 periodicidades y los 3 estados, una sin categoría y otra con inicio futuro; casos de fin de mes (ancla 31 → 31/12, ancla 30/31 trimestral → 28/02, ancla 31 semestral → 30/04, ancla 29 anual desde un 29/02 → 28/02); historial de pagos, incluidos importes que difieren del precio actual (subidas de precio) y un pago de una suscripción ya cancelada.
- El seed nunca se aplica en producción (§9.2). Los tests de integración no dependen de él: crean sus propios usuarios y datos.

### 9.5 Tests de base de datos

- `npm run test:integration` (`tests/integration/`): integridad y seguridad con clientes reales (dos usuarios autenticados y un cliente anónimo, clave publicable). Ver `TESTING_GUIDELINES.md` §3.
- `npm run test:db` (`supabase/tests/database/*.test.sql`, pgTAP): se ejecuta como `postgres` dentro de una transacción que se deshace; verifica catálogo (RLS y FORCE RLS, políticas por operación solo para `authenticated`, privilegios de `anon`/`service_role`, ausencia de `SECURITY DEFINER`, índices, enums) y lo que requiere privilegios: que borrar una cuenta de `auth.users` con categorías, suscripciones y pagos funciona en cascada y que borrar una categoría usada o una suscripción con pagos falla. Sin `service_role`.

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
| D8 | `categories`: nombre `char_length(trim(name)) between 1 and 50`, color `^#[0-9a-f]{6}$`, único `(user_id, lower(name))`, `updated_at` con trigger | Ya aprobado; la paleta concreta (RF-02.6) se valida en Zod para poder cambiarla sin migración |
| D9 | RLS + FORCE RLS en las 3 tablas; políticas separadas por operación para `authenticated` con `user_id = (select auth.uid())` en `using` y `with check`; propiedad cruzada (RN-12); sin privilegios para `anon` (ni `service_role`); sin `SECURITY DEFINER`; `user_id default auth.uid()`; trigger `set_updated_at` con `search_path` vacío | Mínimo privilegio. `FORCE` no rompe nada: las migraciones y el seed se ejecutan con roles con `BYPASSRLS` (`postgres`, `supabase_admin`) y las comprobaciones de FK no pasan por RLS; aporta defensa en profundidad si en el futuro el propietario fuera un rol sin `BYPASSRLS`. Retirar los privilegios a `service_role` hace que, aunque se filtrara su clave, no pueda leer estas tablas por la API (el proyecto no la usa) |
| D10 | Índices: `categories (user_id, lower(name))` único y `(id, user_id)` único; `subscriptions (user_id, status)`, `(user_id, category_id)`, `(user_id, next_billing_date)`, `(id, user_id)` único; `payments (user_id, payment_date desc)`, `(subscription_id, billing_period)` único | Cubren los filtros previstos. Todas las FK tienen índice de soporte: `user_id` (prefijo de un índice en cada tabla), `subscriptions(category_id, user_id)` por `(user_id, category_id)` y `payments(subscription_id, user_id)` por el prefijo `subscription_id` del único |
| D11 | Supabase local con la CLI como entorno de desarrollo y de pruebas (§9.1); `.env.test.local` apunta a `http://127.0.0.1:54321` con la clave publicable local; guardia ampliada con identificación explícita del destino (§7) | Aislado, gratuito y reproducible; sin servicios externos. Nunca `service_role` |
| D12 | Tipos generados (`npm run db:types`), versionados y comprobados en CI; clientes tipados (§9.3) | Una sola fuente de verdad: el esquema real |
| D13 | Seed SQL reproducible solo para local (§9.4) | Ver §9.4 |
| D14 | Tests de integración reales con dos usuarios y un cliente anónimo + pgTAP para lo que requiere privilegios (§9.5) | Verificación con los permisos reales, sin mocks ni clientes administrativos |
| D15 | CI con `integration` obligatorio sobre Supabase local en el runner; `check-secrets` eliminado (§8) | La integración no puede omitirse y no depende de secretos |
