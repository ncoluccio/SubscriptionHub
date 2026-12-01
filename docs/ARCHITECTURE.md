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
| Próxima renovación calculada, no almacenada | Evita datos desfasados y jobs programados. |
| Lógica de negocio pura en `src/lib/domain` | Testeable con Vitest sin red ni base de datos. |
| Importes como `numeric(10,2)` en BD y céntimos en el dominio | Sin errores de coma flotante. |
| Sin `service_role` | La app opera siempre como el usuario autenticado. |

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
    supabase/    server.ts client.ts proxy.ts
    domain/      billing.ts money.ts dates.ts   # puro, sin I/O
    utils.ts
  types/database.ts                  # tipos de Supabase (generados o mantenidos a mano)
  proxy.ts                           # o middleware.ts según la versión de Next.js instalada
supabase/
  migrations/                        # SQL versionado
tests/
  unit/            # Vitest: dominio, esquemas
  integration/     # Vitest: RLS contra Supabase de pruebas
  e2e/             # Playwright
  helpers/         # infraestructura de pruebas (p. ej. test-env.ts: guardia del entorno de pruebas)
docs/
  test-reports/    # informes del agente Testing
.github/workflows/ci.yml
```

Reglas de dependencia: `app → features → lib`. `lib/domain` no importa nada de React, Next ni Supabase. Un feature no importa de otro feature salvo sus `queries`/`schemas` públicos.

## 3. Modelo de datos

```
auth.users 1───* categories
auth.users 1───* subscriptions *───0..1 categories
auth.users 1───* payments      *───1    subscriptions
```

### Tipos enumerados

```sql
create type billing_cycle as enum ('monthly', 'quarterly', 'semiannual', 'annual');
create type subscription_status as enum ('active', 'paused', 'cancelled');
```

### `categories`

| Columna | Tipo | Restricciones |
|---|---|---|
| id | uuid | PK, `default gen_random_uuid()` |
| user_id | uuid | NOT NULL, FK `auth.users(id)` ON DELETE CASCADE, `default auth.uid()` |
| name | text | NOT NULL, `char_length(trim(name)) between 1 and 50` |
| color | text | NOT NULL, `~ '^#[0-9a-f]{6}$'` (la pertenencia a la paleta de RF-02.6 se valida con Zod contra la constante `CATEGORY_COLORS` de `src/features/categories/schemas.ts`) |
| created_at / updated_at | timestamptz | NOT NULL, `default now()` |

Índice único `(user_id, lower(name))`.

### `subscriptions`

| Columna | Tipo | Restricciones |
|---|---|---|
| id | uuid | PK, `default gen_random_uuid()` |
| user_id | uuid | NOT NULL, FK `auth.users(id)` ON DELETE CASCADE, `default auth.uid()` |
| category_id | uuid | NULL, FK `categories(id)` ON DELETE SET NULL |
| name | text | NOT NULL, `char_length(trim(name)) between 1 and 100` |
| amount | numeric(10,2) | NOT NULL, `> 0 and <= 99999.99` |
| currency | char(3) | NOT NULL, `default 'EUR'`, `check (currency = 'EUR')` |
| billing_cycle | billing_cycle | NOT NULL |
| status | subscription_status | NOT NULL, `default 'active'` |
| start_date | date | NOT NULL |
| cancelled_at | timestamptz | NULL |
| notes | text | NULL, `char_length(notes) <= 500` |
| created_at / updated_at | timestamptz | NOT NULL, `default now()` |

Check de tabla (RN-09): `check ((status = 'cancelled') = (cancelled_at is not null))`.

Índices: `(user_id, status)`, `(user_id, category_id)`.

### `payments`

| Columna | Tipo | Restricciones |
|---|---|---|
| id | uuid | PK, `default gen_random_uuid()` |
| user_id | uuid | NOT NULL, FK `auth.users(id)` ON DELETE CASCADE, `default auth.uid()` |
| subscription_id | uuid | NOT NULL, FK `subscriptions(id)` ON DELETE CASCADE |
| amount | numeric(10,2) | NOT NULL, `> 0` |
| paid_at | date | NOT NULL |
| notes | text | NULL, `char_length(notes) <= 500` |
| created_at | timestamptz | NOT NULL, `default now()` |

Índice: `(user_id, paid_at desc)`, `(subscription_id)`.

La regla "fecha no futura" (RN-10) se valida en Zod con la fecha de `Europe/Madrid`; no se pone `check` en BD para evitar problemas de zona horaria.

### Seguridad (RLS)

Para las tres tablas: `enable row level security` y políticas para `select`, `insert`, `update` y `delete` con `user_id = (select auth.uid())` en `using` y `with check`.

Propiedad cruzada (RN-12):
- `subscriptions` insert/update (`with check`): `subscriptions.category_id is null or exists (select 1 from categories c where c.id = subscriptions.category_id and c.user_id = (select auth.uid()))`.
- `payments` insert/update (`with check`): `exists (select 1 from subscriptions s where s.id = payments.subscription_id and s.user_id = (select auth.uid()))`.

Estas condiciones se añaden (con `and`) a la de `user_id = (select auth.uid())` en las mismas políticas.

Trigger `set_updated_at` en `categories` y `subscriptions`. Sin otros triggers ni funciones.

## 4. Autenticación

- Supabase Auth con email y contraseña mediante `@supabase/ssr` (cookies).
- `proxy.ts` (o `middleware.ts`) refresca la sesión y redirige según RF-01.4.
- En cada Server Action y query se obtiene el usuario con `supabase.auth.getUser()`; si no existe, error/redirección.
- Confirmación de email: en el proyecto de pruebas se desactiva; en producción puede activarse, y `/auth/confirm` gestiona el enlace.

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
- `billing.ts`: `annualCostCents(amountCents, cycle)` (entero, RN-01), `monthlyFromAnnualCents(annualCents)` (divide entre 12 y redondea half-up; solo para mostrar, RN-04), `getNextRenewalDate(startDate, cycle, status, today)` (`null` si `status` no es `active`, RN-07; si no, RN-05/RN-06), `isRenewalWithin(date, today, days)` (límites incluidos), `summarizeSpending(subscriptions)` (suma de costes anuales de las `active`, total y por categoría, RN-02, RN-03).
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
| `SUPABASE_PRODUCTION_PROJECT_REF` | Ref del proyecto de producción (o su URL `https://<ref>.supabase.co`, que se normaliza a la ref); si la URL de pruebas coincide, las pruebas abortan. Recomendada en local; **obligatoria en CI** si existen los secretos de Supabase | No (solo tests) | `.env.test.local`; en CI, variable de repositorio |
| `E2E_BASE_URL` | URL contra la que corre Playwright (por defecto `http://localhost:3000`) | No (solo tests) | `.env.test.local` |

Entornos, claramente separados:

| Entorno | Configuración | Base de datos |
|---|---|---|
| Desarrollo | `.env.local` (plantilla `.env.example`), leído por `next dev`/`next start` | Proyecto Supabase de desarrollo (nunca producción) |
| Pruebas automatizadas | `.env.test.local` (plantilla `.env.test.example`) en local; GitHub Secrets en CI | Entorno Supabase de pruebas independiente y aislado |
| Producción | Variables de entorno de Vercel | Proyecto Supabase de producción |

**Es obligatorio un entorno Supabase independiente y aislado para cualquier prueba que interactúe con la base de datos** (`npm run test:integration` y los E2E que usen BD). Se admiten dos opciones, ambas compatibles con los planes gratuitos: Supabase local con la CLI (`supabase start`, requiere Docker) o un proyecto remoto **exclusivo para pruebas** (el plan gratuito permite dos proyectos activos). **Está prohibido ejecutar pruebas automatizadas contra la base de datos de producción.**

Carga de variables en las pruebas: `npm run test:integration` (`vitest.integration.config.mts`) y `npm run test:e2e` (`playwright.config.ts`) cargan explícitamente `.env.test.local` mediante `loadTestEnvFile` de `tests/helpers/test-env.ts`; **nunca leen `.env.local`** (Vitest se configura con `envDir: false`). Si `.env.test.local` existe, sus valores prevalecen sobre los del proceso. En CI no hay archivo: las variables llegan de los secretos del workflow.

Guardia (`assertSupabaseTestEnv`, `tests/helpers/test-env.ts`, con tests en `tests/unit/test-env.test.ts`): antes de ejecutar pruebas con BD aborta con un mensaje claro si (1) faltan `SUPABASE_ENV`, `NEXT_PUBLIC_SUPABASE_URL` o `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`; (2) `SUPABASE_ENV` no es `test`; (3) la URL no es válida o un proyecto remoto no usa https (http solo para Supabase local: `localhost`, `127.0.0.1`); (4) `SUPABASE_PRODUCTION_PROJECT_REF`, si está declarada, no es interpretable (se acepta la ref, letras y dígitos con las mayúsculas normalizadas a minúsculas, o la URL `https://<ref>.supabase.co`; cualquier otro valor aborta en lugar de desactivar la barrera en silencio), o (5) la URL coincide con esa ref de producción. La marca explícita evita usar por descuido una configuración de desarrollo copiada; la comparación con la ref de producción es una segunda barrera. `test:integration` aplica la guardia siempre; Playwright la aplica siempre que haya configuración de Supabase. El servidor de E2E (`webServer`: `next build` + `next start`) se arranca con `NODE_ENV=test`, con lo que Next.js no carga `.env.local` (comportamiento documentado de Next: con `NODE_ENV=test` solo lee `.env.test.local`, `.env.test` y `.env`; el bundle sigue siendo de producción); además recibe siempre las variables de Supabase validadas por la guardia, o vacías si no hay entorno de pruebas (las variables del proceso tienen prioridad sobre cualquier `.env*`). Así los E2E nunca usan la configuración de desarrollo, sea cual sea la variable que se añada a `.env.local`; `tests/unit/playwright-config.test.ts` verifica que el `webServer` usa `NODE_ENV=test` y recibe las variables de Supabase, y `tests/unit/next-env-loading.test.ts` fija ese comportamiento de Next (`@next/env`, declarada en `devDependencies` con la misma versión exacta que `next`) para detectar cambios al actualizarlo.

Las pruebas solo usan la clave publicable/anon, nunca `service_role`: cada test crea sus propios usuarios con email único (`<prefijo>+<timestamp>@example.test`) mediante `signUp`, lo que requiere la confirmación de email desactivada en el entorno de pruebas (§4), y opera con la sesión de cada usuario.

Secretos de GitHub (Settings → Secrets and variables → Actions), con los valores del **entorno de pruebas**: `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. Variable de repositorio (no secreta) `SUPABASE_PRODUCTION_PROJECT_REF`: **obligatoria en cuanto existan esos secretos**, porque en CI la marca `SUPABASE_ENV=test` la fija el propio workflow y no protege; la única barrera automática frente a unos secretos de producción configurados por error es la comparación con esta ref. Si faltan, el job `check-secrets` falla (§8). `SUPABASE_ENV=test`, `NEXT_PUBLIC_SITE_URL` y `E2E_BASE_URL` (`http://localhost:3000`) se fijan en el propio workflow.

## 8. CI/CD

- GitHub Actions (`.github/workflows/ci.yml`), disparadores: `push` a `develop` y `main`, y `pull_request` hacia `develop` y `main`.
- Job `quality`, sin depender de secretos: `npm ci` → lint → typecheck → format:check → test (unitarios) → test:coverage → build.
- Job `check-secrets`: como el contexto `secrets` no está disponible en el `if` de un job, comprueba si existen los secretos `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (§7) y expone el resultado como `output` (`has-supabase`). Sin ningún secreto, `has-supabase=false` y el job termina bien. **Falla** (con `::error::` y, por `needs`, sin ejecutar `integration` ni `e2e`) si solo existe uno de los dos secretos o si existen pero falta la variable `SUPABASE_PRODUCTION_PROJECT_REF`: nunca se continúa sin la barrera contra producción.
- Job `integration` (`npm run test:integration`): solo si `has-supabase == 'true'`; si no hay secretos, el job se omite entero (condición `if` del job), nunca con `.skip` dentro de los tests. Usa `SUPABASE_ENV=test` y pasa por la guardia (§7).
- Job `e2e` (`npm run test:e2e`, Chromium): **se ejecuta siempre**, porque en la etapa 1 solo contiene el smoke de la página inicial, que no usa Supabase. Si existen los secretos, se pasan con `SUPABASE_ENV=test` y la guardia los valida. Cuando existan E2E que requieran BD (etapa 3 en adelante), se revisará esta decisión: esos E2E solo podrán ejecutarse con los secretos del entorno de pruebas (condicionándolos al output de `check-secrets`), nunca contra producción. Publica `playwright-report/` como artefacto.
- Scripts (`package.json`): `dev`, `build`, `start`, `lint`, `typecheck` (`next typegen && tsc --noEmit`), `format` (Prettier, escribe), `format:check` (Prettier, solo comprueba), `test` = Vitest solo sobre `tests/unit/` (no necesita red ni credenciales); `test:coverage` = lo mismo con `@vitest/coverage-v8` y umbral del 90 % de líneas en `src/lib/domain/` (falla si no se alcanza; mientras `src/lib/domain/` no tenga código, el informe es 0/0 y no falla); `test:integration` = Vitest sobre `tests/integration/` (carga `.env.test.local`, aplica la guardia y falla con un mensaje claro si falta la configuración; si no hay tests, Vitest falla con «No test files found»); `test:e2e` = Playwright (compila y arranca la app si `E2E_BASE_URL` es local).
- Vercel conectado al repositorio: despliegue de producción desde la rama `main`.
