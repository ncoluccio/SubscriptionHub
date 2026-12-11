# Despliegue en producción — SubscriptionHub

Guía de la etapa 10 para publicar SubscriptionHub con **GitHub Free** (repositorio público), **Supabase Free** y **Vercel Hobby**. La preparación local (este documento, `vercel.json`, la comprobación de variables del build, el script de datos de demostración y la smoke de producción) está en el repositorio. Las operaciones remotas (crear proyectos, aplicar migraciones, configurar Auth y Vercel, publicar) las hace una persona con la autorización del usuario, siguiendo estos pasos.

La lista de comprobación que se rellena tras publicar está en [PRODUCTION_CHECKLIST.md](PRODUCTION_CHECKLIST.md).

**Estado (07/12/2026)**: publicado en **https://subscriptionhub-app.vercel.app** (proyecto de Vercel `subscriptionhub-app`) con el proyecto de Supabase `subscriptionhub-production`. Lo realmente hecho, las incidencias encontradas y la limitación conocida del correo (§5.3) se indican en cada apartado; los resultados verificados están en [PRODUCTION_CHECKLIST.md](PRODUCTION_CHECKLIST.md). En esta guía, `<ref>` es la ref del proyecto de Supabase de producción (no es secreta: forma parte de `NEXT_PUBLIC_SUPABASE_URL` y de la CSP) y `<app>` es `subscriptionhub-app.vercel.app`.

Comandos verificados con la CLI instalada (`supabase` 3.5.0, `npx supabase <comando> --help`) y con la documentación oficial enlazada en cada apartado (consultada el 05/12/2026).

## 1. Visión general

| Pieza | Servicio | Detalle |
|---|---|---|
| Código y CI | GitHub (`main`, `develop`), GitHub Actions | La CI no usa secretos ni toca producción (ARCHITECTURE §8) |
| Base de datos y Auth | Supabase Free, proyecto `subscriptionhub-production`, región `eu-central-1` (Frankfurt) | Solo migraciones de `supabase/migrations/`; nunca el seed |
| Aplicación | Vercel Hobby, proyecto `subscriptionhub-app`, rama de producción `main`, funciones en `fra1` (Frankfurt), Node.js 24.x | Despliegue automático solo de `main` (`vercel.json`); URL pública https://subscriptionhub-app.vercel.app |

La aplicación solo necesita tres variables, todas públicas por diseño (la clave publicable está protegida por RLS): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` y `NEXT_PUBLIC_SITE_URL`. **Nunca** se usa la clave `service_role` ni la secreta (`sb_secret_…`): ni en Vercel, ni en el repositorio, ni en la CI.

## 2. Requisitos previos

- Cuenta de GitHub con acceso al repositorio (público) y permisos para mergear en `main`.
- Cuenta de Supabase (plan Free: máximo dos proyectos gratuitos activos por organización/propietario).
- Cuenta de Vercel (plan Hobby) conectada a GitHub.
- En local: Node.js 24 (`node -v`), npm, Docker (solo para las pruebas locales) y el repositorio con `npm ci`. La CLI de Supabase es una devDependency: se usa siempre con `npx supabase` (misma versión que la CI).
- `develop` con la etapa 10 integrada y la CI en verde.
- Un gestor de contraseñas para la contraseña de la base de datos de Supabase y la de la cuenta demo.

## 3. Separación de entornos

| | Desarrollo | Pruebas automatizadas | Producción |
|---|---|---|---|
| Supabase | Local (CLI + Docker) | Local, efímero en CI | `subscriptionhub-production` |
| Configuración | `.env.local` | `.env.test.local` / generado en CI | Variables de Vercel (solo entorno Production) |
| Datos | `supabase/seed.sql` | Cada test crea los suyos | Solo migraciones; datos demo opcionales con `supabase/demo/seed-demo.sql` (§9) |
| Correo | Mailpit | Mailpit | Servicio de correo por defecto de Supabase, con las plantillas por defecto: registro y recuperación por correo **no operativos** (§5.3) |

Reglas:

- **Prohibido ejecutar pruebas automatizadas contra producción** (`test:integration`, `test:db`, `test:e2e`, `test:dev`). Contra producción solo se ejecuta la smoke no destructiva (§10). La guardia de las pruebas aborta si la URL coincide con `SUPABASE_PRODUCTION_PROJECT_REF` (declárala en tu `.env.test.local` con la ref de producción).
- No hay un Supabase remoto para vistas previas: **las variables de producción solo se definen para el entorno Production de Vercel** y los despliegues automáticos de ramas distintas de `main` están desactivados (§6.6).
- Nunca se copian credenciales de producción a `.env.local` ni a `.env.test.local`.

## 4. Supabase: proyecto y migraciones

Documentación: [Supabase CLI — db push](https://supabase.com/docs/reference/cli/supabase-db-push), [link](https://supabase.com/docs/reference/cli/supabase-link) y [gestión de proyectos](https://supabase.com/dashboard/projects).

### 4.1 Crear el proyecto

1. En https://supabase.com/dashboard/projects → **New project**: nombre `subscriptionhub-production`, plan Free, región **Central EU (Frankfurt) — `eu-central-1`**.
2. Genera una contraseña de base de datos robusta (botón «Generate a password») y guárdala en tu gestor de contraseñas. No la escribas en ningún archivo del repositorio.
3. Anota la **ref** del proyecto (20 letras minúsculas; aparece en la URL del panel `…/project/<ref>` y en Project Settings → General). Escríbela en tu `.env.test.local` como `SUPABASE_PRODUCTION_PROJECT_REF=<ref>` para que la guardia de las pruebas aborte si alguien apunta las pruebas a producción.

### 4.2 Vincular y aplicar las migraciones

En la CLI 3.x, `db push`, `migration list` y `db dump` actúan sobre el **Supabase local por defecto**; para el proyecto remoto hay que pasar `--remote`. En esta guía se pasa siempre la ref explícita (`--remote=<ref>`), de modo que cada comando nombra el proyecto que va a modificar y no puede caer en otro por error.

```bash
npx supabase login                               # abre el navegador; el token queda en tu perfil local, no en el repositorio
npx supabase projects list                       # comprueba que <ref> es subscriptionhub-production y su región
npx supabase link --project-ref <ref>            # vincula la carpeta supabase/ al proyecto (pide la contraseña de la BD)
npx supabase migration list --remote=<ref>       # historial remoto: en un proyecto nuevo, ninguna aplicada
npx supabase db push --remote=<ref> --dry-run    # lista las migraciones que se aplicarían, sin aplicarlas
npx supabase db push --remote=<ref>              # aplica; la CLI muestra el destino y pide confirmación (por defecto «No»)
npx supabase migration list --remote=<ref>       # deben figurar las 7 migraciones como aplicadas en local y en remoto
npx supabase db lint --remote=<ref>              # linter de la BD remota: sin errores
```

Hecho el 07/12/2026: `db push --remote=<ref>` con `--dry-run` previo aplicó las 7 migraciones; `db lint --remote` sin errores; RLS activado en las 3 tablas con 4 políticas cada una, sin `select` para `anon`, y los triggers presentes (§4.3).

Antes de **cada** operación remota:

- Comprueba que `<ref>` es la de `subscriptionhub-production` (`npx supabase projects list`) y lee el destino que muestra la CLI antes de confirmar.
- Revisa la salida de `--dry-run`: deben aparecer solo las migraciones de `supabase/migrations/` (hoy 7, de `20261201120000_initial_schema.sql` a `20261206120000_subscriptions_paid_periods_guard.sql`).

**Nunca en producción**:

- `npx supabase db reset --remote…` (borra la base de datos remota).
- `npx supabase db push --include-seed` o ejecutar `supabase/seed.sql` (usuarios ficticios con contraseña conocida).
- `--include-all` sin revisar por qué hay migraciones fuera del historial.
- Cambios manuales del esquema desde el panel: todo cambio va en una migración nueva (§11).

### 4.3 Comprobaciones en el panel tras `db push`

- **Table Editor / Database → Tables**: `categories`, `subscriptions` y `payments` con RLS activado.
- **Database → Triggers**: `subscriptions_guard_paid_periods`, `categories_set_updated_at`, `subscriptions_set_updated_at` y `on_auth_user_created_default_categories` (en `auth.users`).
- **Database → Functions**: `register_subscription_payment` (`public`) y las del esquema `private`.
- **Advisors → Security Advisor**: sin avisos de RLS desactivado ni de funciones con `search_path` mutable en `public`.
- `graphql_public` no expone datos a `anon` (las tablas no conceden privilegios a `anon`).

## 5. Supabase Auth

Documentación: [Redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls), [SMTP](https://supabase.com/docs/guides/auth/auth-smtp), [plantillas de correo](https://supabase.com/docs/guides/auth/auth-email-templates).

`<app>` es el dominio de producción de Vercel, `subscriptionhub-app.vercel.app` (§6.2).

### 5.1 Ajustes

| Ajuste (panel → Authentication) | Valor | Estado en producción (07/12/2026) |
|---|---|---|
| URL Configuration → **Site URL** | `https://<app>` (sin barra final) | Aplicado: `https://subscriptionhub-app.vercel.app` |
| URL Configuration → **Redirect URLs** | Exactamente `https://<app>/auth/confirm`. Sin comodines (`*`, `**`) y sin URLs de vista previa | Aplicado: solo `https://subscriptionhub-app.vercel.app/auth/confirm` |
| Sign In / Providers → **Email** | Activado; **Confirm email** activado; longitud mínima de contraseña **8** | Aplicado |
| Emails → Templates → **Confirm signup** | Asunto `Confirma tu cuenta de SubscriptionHub`; cuerpo: contenido de `supabase/templates/confirmation.html` | **No aplicado**: requiere SMTP propio (§5.3) |
| Emails → Templates → **Reset password** | Asunto `Restablece tu contraseña de SubscriptionHub`; cuerpo: contenido de `supabase/templates/recovery.html` | **No aplicado**: requiere SMTP propio (§5.3) |
| Rate Limits | Los valores por defecto del proyecto (no los elevados del entorno local) | Por defecto (no se modificaron) |

Por qué: las plantillas propias enlazan a `{{ .SiteURL }}/auth/confirm?token_hash=…`, así que la Site URL debe ser la URL pública; la app pide `redirectTo`/`emailRedirectTo` a `NEXT_PUBLIC_SITE_URL/auth/confirm`, que debe estar en la lista. Sin las plantillas propias, Supabase usa `{{ .ConfirmationURL }}` y el enlace no pasa por `/auth/confirm` con `token_hash` (ARCHITECTURE §4.6).

Opcionales (no aplicados): `secure_password_change` (reautenticación al cambiar la contraseña; exigiría adaptar el formulario, ARCHITECTURE §4.8). **No actives CAPTCHA** sin un cambio de código: Supabase exigiría un `captchaToken` que hoy la app no envía y el registro y el login dejarían de funcionar.

### 5.2 Cómo se aplicó: configuración mínima y `config push`

Los ajustes de §5.1 se pueden poner a mano en el panel. En producción se aplicaron con la CLI (`supabase config push`), que solo envía las propiedades que **declara** el archivo de configuración y deja el resto sin cambios. Por eso **no se usa `supabase/config.jsonc` del repositorio**: contiene los valores del entorno local (Site URL `http://localhost:3000`, redirecciones a localhost, límites de tasa de 1000, `max_frequency` de 1 s) que no deben llegar a producción. Se usa una configuración mínima, temporal y no versionada, en una carpeta fuera del repositorio (`<carpeta temporal>/supabase/config.jsonc`; `--workdir` apunta a la carpeta que contiene `supabase/`), que solo declara:

- `auth.site_url` = `https://<app>`;
- `auth.additional_redirect_urls` = `["https://<app>/auth/confirm"]`;
- `auth.minimum_password_length` = `8`;
- `auth.email.enable_confirmations` = `true`.

```bash
npx supabase config diff --remote=<ref> --workdir <carpeta temporal>   # revisa qué cambiaría
npx supabase config push --remote=<ref> --workdir <carpeta temporal>   # muestra el diff y pide confirmación (por defecto «No»)
```

Después, comprueba en el panel (Authentication → URL Configuration y Sign In / Providers) que los valores son los de §5.1 y borra la carpeta temporal.

### 5.3 Limitación conocida: correo de Auth en producción

Estado a 07/12/2026: **el registro público con confirmación de correo y la recuperación de contraseña por correo no funcionan en producción.** El login, el logout y el resto de la aplicación funcionan con normalidad; la cuenta demo no depende del correo (se creó confirmada desde el panel, §8).

Causas:

1. **Las plantillas propias no se pudieron aplicar.** Al enviarlas con `config push`, la API de Supabase respondió `400 entitlement_required` (`auth.email_templates`): en el plan Free, con el servicio de correo por defecto de Supabase, las plantillas no se pueden modificar. Con las plantillas por defecto, el enlace del correo (`{{ .ConfirmationURL }}`) no lleva `token_hash`, y `/auth/confirm` solo acepta `token_hash` (`verifyOtp`), así que el enlace no completa la confirmación ni la recuperación.
2. **El servicio de correo por defecto solo entrega a los miembros del equipo** de la organización de Supabase (el resto falla con «Email address not authorized») y con un límite muy bajo (hoy 2 mensajes por hora, puede cambiar sin aviso).

Decisión: se documenta la limitación y no se cambia el código ni se configura SMTP en la versión 1.0.0.

**Solución futura** (sin cambios de código):

1. Configurar un SMTP propio con un proveedor con plan gratuito (la documentación de Supabase cita, entre otros, Resend o Brevo) en Authentication → Emails → SMTP Settings, con un remitente verificado. Con SMTP propio el límite por defecto pasa a 30 mensajes por hora (ajustable en Rate Limits) y se puede enviar a cualquier dirección.
2. Aplicar entonces las plantillas de `supabase/templates/` con sus asuntos (§5.1), en el panel o con `config push` desde la configuración mínima añadiendo `auth.email.template.confirmation` y `auth.email.template.recovery` (`subject` y `content_path`).
3. Verificar en producción el registro con confirmación y la recuperación de contraseña con una dirección propia de prueba y actualizar [PRODUCTION_CHECKLIST.md](PRODUCTION_CHECKLIST.md) §6.

Las credenciales del SMTP son secretas: se introducen solo en el panel de Supabase (o en una variable `env(...)` de la configuración temporal), nunca en el repositorio.

## 6. Vercel

Documentación: [configuración de proyecto](https://vercel.com/docs/project-configuration/project-settings), [variables de entorno](https://vercel.com/docs/environment-variables), [regiones](https://vercel.com/docs/functions/configuring-functions/region), [Deployment Protection](https://vercel.com/docs/deployment-protection), [Git en `vercel.json`](https://vercel.com/docs/project-configuration/git-configuration), [versiones de Node.js](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions).

### 6.1 Proyecto

1. https://vercel.com/new → **Import Git Repository** → el repositorio de SubscriptionHub.
2. **Framework Preset**: Next.js (detectado). **Root Directory**: `./`. Build, Install y Output: los valores por defecto (`next build`; la instalación usa `package-lock.json`).
3. Antes de pulsar **Deploy**, añade las variables de §6.3 (o despliega y vuelve a desplegar después de añadirlas: los cambios de variables solo se aplican a despliegues nuevos).
4. **Settings → Git → Production Branch**: `main`.
5. **Settings → Build and Deployment → Node.js Version**: `24.x`. `package.json` fija `"engines": { "node": "24.x" }`, que Vercel usa por encima del ajuste del panel; es la versión de la CI.

Proyecto real: `subscriptionhub-app` (Hobby), Framework Next.js, Node.js 24.x, funciones en `fra1`.

**Incidencias encontradas al crearlo con la CLI** (`npx vercel`), a tener en cuenta si se repite:

- **`vercel link` modifica archivos locales**: añade `.env*` a `.gitignore` (lo que ocultaría la plantilla versionada `.env.example`, que el repositorio exceptúa expresamente) y escribe un `VERCEL_OIDC_TOKEN` en `.env.local`. Tras vincular, revierte el cambio de `.gitignore` (`git diff .gitignore` debe quedar vacío) y borra esa línea de `.env.local`. Nunca se versionan `.vercel/` (ya ignorada) ni `.env.local`.
- **Un proyecto creado con `vercel project add` queda con `framework: null` y la versión de Node por defecto.** Hay que fijar el framework Next.js y Node.js 24.x antes del primer despliegue de producción: en el panel (Settings → Build and Deployment) o con la API de proyectos, como se hizo, con un único PATCH que fija también la región de las funciones (§6.4): `npx vercel api /v9/projects/<proyecto> -X PATCH` con el cuerpo `{"framework":"nextjs","nodeVersion":"24.x","resourceConfig":{"functionDefaultRegions":["fra1"]}}`. No envíes a la vez `serverlessFunctionRegion`: la API rechaza ambos campos juntos con 400. Comprueba después en el log del build que se detecta Next.js y se usa Node 24.

### 6.2 Dominio

El dominio de producción es `<proyecto>.vercel.app` (Settings → Domains): **`subscriptionhub-app.vercel.app`**. `subscriptionhub.vercel.app` ya estaba ocupado por terceros, de ahí el nombre del proyecto. La URL `https://subscriptionhub-app.vercel.app` es la que se usa en `NEXT_PUBLIC_SITE_URL`, en la Site URL de Supabase y en la smoke. Las URL generadas por despliegue (`<proyecto>-<hash>-<cuenta>.vercel.app`) no se usan como URL pública (con Standard Protection redirigen al login de Vercel).

### 6.3 Variables de entorno (Settings → Environment Variables)

Solo estas tres, **solo en el entorno Production** (desmarca Preview y Development):

| Variable | Valor | Dónde obtenerlo |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | `https://<ref>.supabase.co` | Supabase → Project Settings → API (Project URL) o botón «Connect» |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Clave **publicable** (`sb_publishable_…`) | Supabase → Project Settings → API Keys. Nunca la `secret`/`service_role` |
| `NEXT_PUBLIC_SITE_URL` | `https://<app>` | Dominio de §6.2, https y sin barra final |

Comprobaciones automáticas: en el build de producción de Vercel (`VERCEL_ENV=production`), `next.config.ts` detiene el build con un mensaje que nombra la variable si falta alguna, si una URL no es https válida o si la clave pública es secreta (`sb_secret_…` o un JWT `service_role`) (`src/lib/production-env.ts`, ARCHITECTURE §7.1). La comprobación depende de la variable de sistema `VERCEL_ENV`: deja marcada la casilla **«Enable access to System Environment Variables»** de Settings → Environment Variables (en versiones anteriores del panel, «Automatically expose System Environment Variables»). Si pasa, el log del build muestra la línea `[configuración] Variables de producción validadas (VERCEL_ENV=production): NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, NEXT_PUBLIC_SITE_URL.` (solo nombres, nunca valores; puede salir dos veces porque `next build` carga la configuración más de una vez); si esa línea no aparece en el build de producción, la validación no se ejecutó y hay que revisar la casilla antes de dar el despliegue por bueno (PRODUCTION_CHECKLIST §2). Las `NEXT_PUBLIC_*` se incrustan en el build: cualquier cambio exige volver a desplegar (Deployments → ⋮ → Redeploy). La CSP (`connect-src 'self' https://<ref>.supabase.co`) se calcula también en el build a partir de `NEXT_PUBLIC_SUPABASE_URL`.

En producción (07/12/2026): las tres variables, definidas solo en Production; el log del build de producción muestra la línea «[configuración] Variables de producción validadas…».

### 6.4 Región de las funciones

Settings → **Functions → Function Regions** → **Frankfurt, Germany (`fra1`)**, junto a Supabase `eu-central-1`. El plan Hobby admite una sola región, que se puede elegir (la documentación lo indica como «Hobby: Single region»); por defecto los proyectos nuevos usan `iad1` (Washington D. C.), lo que añadiría un viaje transatlántico (del orden de 90–100 ms de ida y vuelta) a cada consulta a Supabase. En producción: `fra1`, fijada con la API en el mismo PATCH que el framework y Node (`resourceConfig.functionDefaultRegions`, §6.1). La región se fija en el panel o con la API, y no en `vercel.json`, que solo contiene la configuración de despliegues (§6.6). El contenido estático lo sirve la CDN desde el punto más cercano al usuario.

### 6.5 Deployment Protection (Settings → Deployment Protection)

- **Vercel Authentication** con **Standard Protection** (el valor por defecto de los proyectos nuevos): protege las vistas previas y las URL generadas por despliegue, y deja **público el dominio de producción**.
- **No** elijas «All Deployments»: protegería también la URL de producción con el login de Vercel y la app no sería pública (la smoke lo detecta).
- Password Protection no está disponible en Hobby y no hace falta.

En producción: Standard Protection; el dominio de producción es público y las URL generadas por despliegue responden 302 al login de Vercel.

### 6.6 Vistas previas

Sin un Supabase aislado para vistas previas, no deben construirse despliegues de otras ramas con credenciales de producción. Se aplican tres capas:

1. **`vercel.json`** (versionado, contiene solo esto): `git.deploymentEnabled` con `"**": false` y `"main": true`. Según la documentación, los patrones usan la sintaxis de minimatch y, si una rama coincide con varias reglas y al menos una es `true`, se despliega: `main` se despliega y cualquier otra rama (`develop`, `feature/…`, `fix/…`, `dependabot/…`) no. `"**"` es necesario porque `"*"` no coincide con nombres que contienen `/`. Solo actúa en las ramas que contienen el archivo (todas las que se creen desde `develop` tras integrar esta etapa); una rama antigua sin `vercel.json` sí generaría una vista previa, que no tendría variables (capa 2).
2. **Variables solo en Production** (§6.3): una vista previa que llegara a construirse no tendría credenciales (la app mostraría el error de configuración, sin datos).
3. **Standard Protection** (§6.5): cualquier vista previa exige el login de Vercel.

Alternativa en el panel (si se prefiere no depender de `vercel.json` o para cubrir ramas antiguas): Settings → **Build and Deployment → Ignored Build Step** → **«Only build production»**. Vercel cancela el build cuando `VERCEL_ENV` no es `production`; los builds cancelados cuentan para la cuota de despliegues de Hobby.

## 7. GitHub Actions y estrategia de publicación

- La CI (`.github/workflows/ci.yml`) se ejecuta en cada PR hacia `develop` o `main` y en cada push a esas ramas: `quality`, `integration` y `e2e`, todos contra un Supabase local efímero. No necesita ni recibe secretos de producción y no hay despliegue desde GitHub Actions: Vercel despliega por su integración con GitHub.
- Orden de publicación (cada paso con la autorización del usuario):
  1. Integrar la etapa 10 en `develop` (PR con CI en verde).
  2. Crear y configurar Supabase (§4, §5) y aplicar las migraciones **antes** de publicar la app.
  3. Crear el proyecto de Vercel (§6) y comprobar que el primer despliegue de `main` funciona (o hacerlo tras el paso 4).
  4. PR de `develop` → `main`, CI en verde, merge con merge commit. Vercel despliega `main` en producción.
  5. Crear la cuenta demo y sus datos (§8, §9).
  6. Ejecutar la smoke (§10) y las comprobaciones manuales, y rellenar [PRODUCTION_CHECKLIST.md](PRODUCTION_CHECKLIST.md).
  7. Con el veredicto favorable: versión `1.0.0` en `package.json`, sección `[1.0.0]` de `CHANGELOG.md` con fecha, tag anotado `v1.0.0` sobre el commit desplegado de `main` y release de GitHub (lo hace el Orchestrator).

Estado (07/12/2026): pasos 1–6 hechos (`main` = `d28a362`, merge del PR #36 `develop` → `main`); la versión `1.0.0` y su sección del CHANGELOG se preparan en la rama `feature/10-production-release`; el tag `v1.0.0` y la release quedan pendientes hasta integrar esa rama.

## 8. Cuenta demo

1. Genera la contraseña **en tu terminal** y guárdala directamente en tu gestor de contraseñas (no la pegues en ningún archivo, issue, PR ni chat):

   ```powershell
   # PowerShell (Windows PowerShell 5.1 o PowerShell 7)
   $bytes = New-Object byte[] 24; [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes); [Convert]::ToBase64String($bytes)
   ```

   ```bash
   # Node.js (cualquier sistema)
   node -e "console.log(require('node:crypto').randomBytes(24).toString('base64url'))"
   ```

2. Supabase → **Authentication → Users → Add user → Create new user**: email de la cuenta demo, la contraseña generada y **Auto Confirm User** marcado. Al crearla, el trigger de alta le crea las 10 categorías predeterminadas.
3. La contraseña nunca se versiona ni se documenta. Si se comparte con quien evalúa la prueba, se hace por un canal privado.

En producción: la cuenta demo existe (creada en Authentication → Users con Auto Confirm User). Su email y su contraseña no figuran en el repositorio y se entregan en privado.

## 9. Datos de demostración

Script: [`supabase/demo/seed-demo.sql`](../supabase/demo/seed-demo.sql). No es el seed de desarrollo ni una migración: no lo aplican `db reset` ni `db push`.

Qué hace (relativo a la fecha de ejecución, zona Europe/Madrid):

- Recibe el **email** de una cuenta que ya existe y está confirmada. Falla de forma explícita si falta el email, si no existe la cuenta, si hay más de una o si no está confirmada. No toca ninguna otra cuenta.
- **Idempotente**: si la cuenta ya tiene alguna suscripción, no crea ni modifica nada y devuelve `omitido`. Nunca borra.
- Reutiliza las categorías predeterminadas (Entretenimiento, Música, Inteligencia artificial, Productividad, Software, Almacenamiento y Gaming) y solo añade las que falten, sin duplicados.
- Crea 9 suscripciones de servicios reconocibles con importes ilustrativos: las 4 periodicidades; 7 activas, 1 pausada y 1 cancelada; una renovación en los próximos 7 días, varias dentro de 30 días y una vencida.
- Registra los pagos con la función de la app `register_subscription_payment` (un pago por periodo, fecha de pago no futura ni anterior al inicio, la renovación avanza tras cada pago) y calcula la primera renovación con `private.add_billing_period`: pagos en cada uno de los últimos 6 meses, también de la pausada y de la cancelada, y algunos con el precio anterior a una subida.
- Todo en una sola sentencia (una transacción); sin desactivar RLS, triggers ni restricciones; la función es temporal (`pg_temp`) y no deja objetos. Al final se autocomprueba (renovaciones, pagos y meses cubiertos) y, si algo no cuadra, falla sin dejar nada.

Ejecución (como `postgres`, una vez creada la cuenta demo, §8):

- **SQL Editor** (Supabase → SQL Editor → New query, rol `postgres`): escribe en la primera línea

  ```sql
  set local subscriptionhub.demo_email = '<email de la cuenta demo>';
  ```

  pega debajo **todo** el contenido de `supabase/demo/seed-demo.sql` y pulsa **Run**. El resultado es una fila: `estado` (`creado` u `omitido`), `detalle`, `categorias_creadas`, `suscripciones` y `pagos`. El editor envía el texto completo de una vez y PostgreSQL lo ejecuta como una sola transacción implícita, así que `set local` vale para todo el script (comprobado con el SQL Editor del Studio local: `set local` seguido de un `select` en la misma ejecución lee el valor). Si, al ejecutarlo, el resultado es «demo: falta el email de la cuenta demo», el editor no lo ha ejecutado en una sola transacción: usa psql.

- **psql** (cadena de conexión del botón «Connect» del panel; nunca la guardes en el repositorio):

  ```bash
  psql "<cadena de conexión>" -v ON_ERROR_STOP=1 --single-transaction \
    -c "set local subscriptionhub.demo_email = '<email de la cuenta demo>'" \
    -f supabase/demo/seed-demo.sql
  ```

  `--single-transaction` envuelve el `-c` y el `-f` en un único `BEGIN`/`COMMIT` (comprobado con psql 17).

**Alcance del email (H3)**: con `set local`, el email solo existe dentro de esa transacción. Si el script falla, la transacción se deshace y el email desaparece con ella; si termina bien, desaparece al confirmarse. No uses `set` sin `local` en una sesión que vaya a seguir abierta (psql interactivo, o una conexión del pooler en modo transacción, que otra petición podría reutilizar): ese valor es de sesión, se confirma por separado y, si el script falla, nada lo borra hasta que la sesión se cierra (en una ejecución correcta el script lo vacía igualmente). Si aun así lo hiciste, ejecuta `reset subscriptionhub.demo_email;` o cierra la sesión.

En producción (07/12/2026) se ejecutó sobre la cuenta demo con resultado `creado`: 9 suscripciones y 33 pagos.

Volver a ejecutarlo no duplica nada. Para regenerar los datos con fechas nuevas hay que borrar antes, a mano y conscientemente, los datos de esa cuenta (el script nunca borra).

Pruebas: `tests/integration/demo-seed.test.ts` lo ejecuta dos veces con psql contra el Supabase local en la forma recomendada (`--single-transaction` + `set local`: idempotencia, invariantes, dashboard con datos y otras cuentas intactas; y que el email no queda fijado en la sesión tras un fallo ni tras terminar) y `tests/unit/demo-seed.test.ts` comprueba que no desactiva RLS, triggers ni restricciones ni borra datos.

## 10. Smoke de producción (`npm run test:smoke`)

Suite separada (`tests/smoke/`, `playwright.smoke.config.ts`), **no destructiva** y fuera de `test:e2e` y de la CI. No registra cuentas ni escribe datos.

```bash
npx playwright install chromium          # la primera vez, con el mismo usuario que ejecuta la smoke
SMOKE_BASE_URL=https://subscriptionhub-app.vercel.app npm run test:smoke
```

En PowerShell: `$env:SMOKE_BASE_URL = "https://subscriptionhub-app.vercel.app"; npm run test:smoke`.

En Windows, Playwright instala los navegadores en el perfil del usuario (`%LOCALAPPDATA%\ms-playwright`): el usuario de Windows que ejecuta la smoke necesita haber ejecutado `npx playwright install chromium`; si no, la suite falla al no encontrar Chromium.

Sin sesión comprueba: acceso público sin Vercel Authentication, HTTPS con HSTS y redirección de HTTP, cabeceras de seguridad (CSP con `connect-src` al Supabase de producción, `X-Frame-Options`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, sin `X-Powered-By`), login visible, consola sin violaciones de CSP ni errores en las pantallas públicas, rutas privadas → `/login`, 404 propio y que ni el HTML ni el JavaScript servido contienen `service_role`, claves secretas ni JWT privilegiados.

Con la cuenta demo (opcional, solo lectura): define en **tu terminal** (nunca en un archivo) `SMOKE_DEMO_EMAIL` y `SMOKE_DEMO_PASSWORD`; la suite inicia sesión, recorre dashboard, suscripciones, pagos y categorías, recarga (persistencia) y cierra sesión. Sin esas variables, esos recorridos se omiten y lo indica. Sin trazas, vídeo, capturas ni informe HTML; la contraseña no aparece en los pasos del informe.

```powershell
$env:SMOKE_DEMO_EMAIL = "<email demo>"; $env:SMOKE_DEMO_PASSWORD = Read-Host "Contraseña demo"
npm run test:smoke
Remove-Item Env:SMOKE_DEMO_EMAIL, Env:SMOKE_DEMO_PASSWORD
```

La suite tiene 17 tests: 7 sin sesión (6 de `tests/smoke/production.spec.ts` y `tests/smoke/testing-console.spec.ts`, que comprueba que `/login`, `/register`, `/forgot-password` y el cambio de tema no registran violaciones de CSP ni errores de consola, sin enviar formularios) y 10 con la cuenta demo (1 de `production.spec.ts` y 9 de `tests/smoke/testing-demo-tour.spec.ts`, etapa 11).

Resultados en producción (07/12/2026): con la suite de 7 tests (antes del test de consola), sin la cuenta demo 6 passed y 1 skipped (el recorrido de la demo) y con la cuenta demo 7 passed; los datos de la cuenta demo no cambiaron (la suite es de solo lectura). Con la suite de 8 tests, sin la cuenta demo: 7 passed y 1 skipped. Etapa 11 (suite de 17 tests, ampliada por Testing con `tests/smoke/testing-demo-tour.spec.ts`): con la cuenta demo, 17 passed; sin ella, 7 passed y 10 skipped ([DEVELOPMENT_LOG.md](DEVELOPMENT_LOG.md)).

Además, a mano: consola del navegador sin violaciones de CSP en login, registro, dashboard (gráficos), suscripciones, pagos, categorías y cambio de tema; y prueba en Firefox y Safari (login, dashboard y cambio de tema; las operaciones de escritura, solo con una cuenta de prueba propia).

## 11. Recuperación

- **La aplicación y la base de datos se recuperan por separado. Revertir Vercel no revierte migraciones.**
- **App (Vercel)**: Instant Rollback desde el panel del proyecto (tarjeta del despliegue de producción → **Instant Rollback**). En Hobby solo se puede volver al despliegue de producción inmediatamente anterior. Tras un rollback, Vercel desactiva la asignación automática del dominio de producción: los push a `main` no se publican hasta deshacerlo con **Manage → promote** (o `vercel promote <despliegue>`). Documentación: https://vercel.com/docs/instant-rollback.
- **Base de datos (Supabase)**: nunca se edita ni se borra una migración ya aplicada, ni se usa `db reset` en producción. Un error de esquema o de datos se corrige **hacia delante** con una migración nueva (`npx supabase migration new <nombre>` → probarla en local con `db reset` y las suites → PR → `db push --remote=<ref>`).
- Compatibilidad: una migración debe ser compatible con la versión de la app anterior (añadir antes de quitar), para que un rollback de Vercel siga funcionando con el esquema nuevo.
- Copias: el plan Free no incluye restauración a un punto en el tiempo (PITR es de pago) y la documentación recomienda exportar los datos con regularidad: `npx supabase db dump --remote=<ref> -f <archivo fuera del repositorio>` (esquema) y `--data-only` (datos). Nunca se versionan los volcados.

## 12. Logs

- **Vercel**: build logs en Deployments → (despliegue) → Building; logs de ejecución en el menú **Logs** del proyecto (filtros por nivel, ruta, estado y entorno). En Hobby se conservan **1 hora**. Aviso esperado si falta `NEXT_PUBLIC_SITE_URL` en runtime: `[configuración] NEXT_PUBLIC_SITE_URL falta…` (con la comprobación del build no debería aparecer).
- **Supabase**: panel → **Logs** (Auth, API/PostgREST, Postgres) y **Reports**. Útiles para errores de confirmación de correo («Email address not authorized», límites de tasa) y errores `P0001` de las funciones.
- Nunca se pegan en issues o PRs logs con tokens, cookies, emails de usuarios reales ni cadenas de conexión.

## 13. Limitaciones de los planes gratuitos

| Servicio | Limitación | Consecuencia |
|---|---|---|
| Supabase Free | **Pausa por inactividad**: el proyecto se pausa tras unos 7 días con poca actividad (aviso por correo una semana antes) | La app deja de funcionar hasta reanudarlo desde el panel (**Resume project**; posible durante 1 año). Visitar el panel o usar la app algunas veces por semana lo evita |
| Supabase Free | 500 MB de base de datos; 2 proyectos gratuitos | Suficiente para la demo |
| Supabase Free | Sin PITR ni copias descargables garantizadas | Exportar con `db dump` (§11) |
| Supabase Auth | Correo por defecto: no permite modificar las plantillas (`entitlement_required`), solo entrega a direcciones del equipo y unos 2 correos/hora | Registro público con confirmación y recuperación de contraseña por correo **no funcionan en producción** hasta configurar un SMTP propio y aplicar las plantillas (§5.3) |
| Vercel Hobby | Una sola región de funciones; uso no comercial | `fra1` (§6.4) |
| Vercel Hobby | Instant Rollback solo al despliegue anterior; logs de ejecución durante 1 hora | §11, §12 |
| Vercel Hobby | Sin Password Protection | Vistas previas protegidas con Vercel Authentication o desactivadas (§6.5, §6.6) |
| GitHub Free | Minutos de Actions gratuitos ilimitados en repositorios públicos | La CI no tiene coste |

## 14. Referencias oficiales

- Supabase: [CLI `db push`](https://supabase.com/docs/reference/cli/supabase-db-push) · [Redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls) · [SMTP](https://supabase.com/docs/guides/auth/auth-smtp) · [Pausa del plan Free](https://supabase.com/docs/guides/platform/free-plan-pausing) · [Backups](https://supabase.com/docs/guides/platform/backups)
- Vercel: [Git en `vercel.json`](https://vercel.com/docs/project-configuration/git-configuration) · [Ajustes del proyecto e Ignored Build Step](https://vercel.com/docs/project-configuration/project-settings) · [Regiones](https://vercel.com/docs/functions/configuring-functions/region) · [Deployment Protection](https://vercel.com/docs/deployment-protection) · [Variables de entorno](https://vercel.com/docs/environment-variables) · [Variables de sistema (`VERCEL_ENV`)](https://vercel.com/docs/environment-variables/system-environment-variables) · [Node.js](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions) · [Instant Rollback](https://vercel.com/docs/instant-rollback) · [Logs](https://vercel.com/docs/logs/runtime)

## 15. Modo demo (etapa 12): configuración en producción

> **Estado (11/12/2026): pasos 1 a 3 aplicados en el Supabase de producción; el código aún no está desplegado.** Los ejecutó el Orchestrator el 11/12/2026 con la autorización explícita del usuario. Evidencia:
>
> - **Paso 1**: `npx supabase db push --remote=<ref> --dry-run` listó solo `20261210120000_demo_mode.sql`; después, `npx supabase db push --remote=<ref> --yes` la aplicó.
> - **Paso 2** (consultas de solo lectura): `cron.job` tiene `purge-expired-demo-users` con `17 * * * *`, `select private.purge_expired_demo_users()`, usuario `postgres` y activa. `public.create_demo_data` es `SECURITY DEFINER`, con `EXECUTE` para `authenticated` y sin él para `anon`; `private.purge_expired_demo_users` es `SECURITY DEFINER`, sin `EXECUTE` para `anon` ni `authenticated`. Datos sin cambios: 1 usuario, 0 anónimos, 9 suscripciones y 33 pagos.
> - **Paso 3**: configuración mínima temporal fuera del repositorio que solo declara `auth.enable_anonymous_sign_ins = true` y `auth.rate_limit.anonymous_users = 30`. `config diff` antes: 1 actualización (`enable_anonymous_sign_ins` false → true; el límite de 30 ya era el valor remoto). `config push --yes`: «1 property pushed». `config diff` después: 0 actualizaciones. La carpeta temporal se borró.
>
> **Pendiente**:
>
> - Desplegar el código del modo demo, que todavía no está en `main`: lo integrará el propietario con el merge manual del PR #49 (`develop` → `main`). Hasta entonces la aplicación de producción no muestra el botón «Probar demo».
> - Después del despliegue, comprobar a mano el flujo «Probar demo» en producción (final del paso 3) y la primera ejecución de la tarea en `cron.job_run_details` (consulta del paso 2).
>
> Ninguna de esas comprobaciones se ha hecho todavía: el modo demo **no está verificado en producción**.

El modo demo (ADR-15, ARCHITECTURE §15) necesita tres cosas en el proyecto de Supabase de producción, en este orden:

**1. Aplicar la migración** `supabase/migrations/20261210120000_demo_mode.sql` con el procedimiento de §4.2 (`npx supabase db push --remote=<ref>`, revisando antes la lista con `--dry-run`). Crea `public.create_demo_data()`, `private.purge_expired_demo_users()`, la extensión `pg_cron` (esquema `pg_catalog`) y la tarea `purge-expired-demo-users`. Se aplica **antes** de activar los usuarios anónimos: así ningún visitante obtiene una sesión demo sin datos ni sin limpieza.

**2. Comprobar `pg_cron`** (panel → Integrations → Cron, o SQL Editor):

```sql
select jobname, schedule, command, username, active from cron.job where jobname = 'purge-expired-demo-users';
-- Esperado: '17 * * * *', 'select private.purge_expired_demo_users()', postgres, true.
select status, start_time, return_message from cron.job_run_details
 where jobid = (select jobid from cron.job where jobname = 'purge-expired-demo-users')
 order by start_time desc limit 5;   -- tras la primera hora: 'succeeded'
```

`pg_cron` está disponible en el plan Free (Supabase Cron). Si `db push` fallara al crear la extensión, actívala en Database → Extensions (`pg_cron`) y repite el `db push`.

**3. Activar los usuarios anónimos y fijar el límite de tasa** con la configuración mínima de §5.2 (carpeta temporal fuera del repositorio, nunca `supabase/config.jsonc`, cuyo límite local de 300 por hora es solo para los tests), añadiendo únicamente:

- `auth.enable_anonymous_sign_ins` = `true`;
- `auth.rate_limit.anonymous_users` = `30` (usuarios anónimos por hora y por IP; es el valor por defecto de Supabase, se declara para dejarlo explícito).

```bash
npx supabase config diff --remote=<ref> --workdir <carpeta temporal>   # solo deben aparecer esos dos cambios
npx supabase config push --remote=<ref> --workdir <carpeta temporal>
```

Equivalente en el panel: Authentication → Sign In / Providers → **Allow anonymous sign-ins** y Authentication → Rate Limits → **anonymous users**. Después, comprobar a mano en `https://<app>/login` que «Probar demo» lleva al dashboard con datos y el aviso de modo demo, y que la consola no muestra violaciones de CSP (no hay dominios nuevos: la sesión anónima la abre el servidor).

Notas:

- **Límite de tasa y Vercel (riesgo conocido, aceptado para el portafolio)**: `signInAnonymously` se llama desde una Server Action, así que la IP que ve Supabase Auth es la de la función de Vercel, no la del visitante. En la práctica el límite de 30 por hora funciona como un **tope global** de demos nuevas por hora (protege el plan Free, pero un abuso puede agotarlo y dejar el modo demo sin servicio durante una hora); si se queda corto, se puede subir en Rate Limits. Al superarlo, el botón muestra «Se han iniciado demasiadas demos en poco tiempo…».
- **Alternativas al diseño actual**: los usuarios anónimos se activaron en producción (11/12/2026) con este diseño, así que el límite cuenta la IP de Vercel. Más adelante se puede adoptar una de las dos alternativas, que exigen cambios de código: (a) llamar a `signInAnonymously` desde el **cliente** (navegador), para que el límite se cuente por la IP del visitante (la CSP ya permite el origen de Supabase en `connect-src`; la carga de datos seguiría siendo la RPC); o (b) activar **CAPTCHA** en Supabase Auth (Turnstile o hCaptcha), que frena abusos por visitante pero exige enviar `captchaToken` desde la app y añadir el dominio del proveedor a la CSP (§5.1: no activar CAPTCHA sin ese cambio de código). Hoy no se usa ninguna de las dos.
- **Limpieza**: los usuarios anónimos de más de 24 h y sus datos se borran cada hora. Las cuentas registradas (incluida la cuenta demo de §8, que no es anónima) nunca se tocan.
- **Vuelta atrás**: desactivar **Allow anonymous sign-ins** basta para cerrar el modo demo sin tocar el esquema; la migración se conserva (§11: las migraciones se corrigen hacia delante).
