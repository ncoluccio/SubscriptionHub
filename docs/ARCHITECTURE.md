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

| Variable | Uso | Público |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | URL del proyecto Supabase | Sí |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Clave publicable/anon (protegida por RLS) | Sí |
| `NEXT_PUBLIC_SITE_URL` | URL base para redirecciones de auth | Sí |
| `E2E_BASE_URL` | URL contra la que corre Playwright | No (solo tests) |

Entornos: local (`.env.local`), CI (GitHub Secrets), producción (variables de Vercel). Se recomienda un proyecto Supabase de pruebas separado del de producción (el plan gratuito permite dos).

Pruebas de integración y E2E: no usan variables propias. `npm run test:integration` y `npm run test:e2e` leen `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` apuntando al **proyecto Supabase de pruebas** (en local, en `.env.local`; nunca al de producción). Solo usan la clave publicable/anon, nunca `service_role`: cada test crea sus propios usuarios con email único (`<prefijo>+<timestamp>@example.test`) mediante `signUp`, lo que requiere la confirmación de email desactivada en ese proyecto (§4), y opera con la sesión de cada usuario.

Secretos de GitHub (Settings → Secrets and variables → Actions), con los valores del proyecto de pruebas: `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. `NEXT_PUBLIC_SITE_URL` y `E2E_BASE_URL` no son secretos: en CI se fijan a `http://localhost:3000` en el propio workflow.

## 8. CI/CD

- GitHub Actions (`ci.yml`): `npm ci` → lint → typecheck → test (unitarios) → build en cada push y PR, sin depender de secretos.
- Jobs `integration` (`npm run test:integration`) y `e2e` (`npm run test:e2e`) que se ejecutan solo si existen los secretos `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (§7); si no existen, el job se omite entero (condición `if` del job), nunca con `.skip` dentro de los tests. Como el contexto `secrets` no está disponible en el `if` de un job, un job previo comprueba si los secretos están definidos y expone el resultado como `output`, que usan los `if` de `integration` y `e2e`.
- Scripts: `test` = Vitest solo sobre `tests/unit/` (no necesita red ni credenciales); `test:coverage` = lo mismo con `@vitest/coverage-v8` y umbral del 90 % de líneas en `src/lib/domain/` (falla si no se alcanza); `test:integration` = Vitest sobre `tests/integration/` (requiere las variables del proyecto de pruebas y falla con un mensaje claro si faltan).
- Vercel conectado al repositorio: despliegue de producción desde la rama principal.
