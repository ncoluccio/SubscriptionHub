# SubscriptionHub

Aplicación web para gestionar suscripciones personales y gastos recurrentes: gasto mensual y anual, próximas renovaciones, categorías e historial de pagos. En español y en EUR.

> Estado: **versión `1.0.0`, publicada en producción** (etapa 10, 07/12/2026). MVP completo y auditado (etapas 1–9) y desplegado con Supabase y Vercel ([docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)). Ver [docs/ROADMAP.md](docs/ROADMAP.md), el informe de QA [docs/QA_REPORT.md](docs/QA_REPORT.md) y el [CHANGELOG](CHANGELOG.md).

- URL de producción: **https://subscriptionhub-app.vercel.app**
- Cuenta de demostración: existe una cuenta demo con datos de ejemplo; sus credenciales no están en el repositorio y se entregan en privado (ver «Producción y demo»).
- Limitación conocida: en producción **no funcionan el registro con confirmación de correo ni la recuperación de contraseña por correo** (falta un SMTP propio; detalle en [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) §5.3).

## Funcionalidades

- Registro con confirmación de correo, login, logout y recuperación de contraseña (Supabase Auth). En producción, el registro y la recuperación por correo no funcionan todavía (limitación conocida, ver arriba).
- Dashboard con gasto mensual y anual estimado, pagado este mes y este año, renovaciones próximas y vencidas, gasto por categoría, evolución de pagos y suscripciones por estado.
- Gestión de suscripciones (mensual, trimestral, semestral, anual; activa, pausada, cancelada) con búsqueda, filtros y orden.
- Categorías personalizadas con buscador; 10 categorías predeterminadas por cuenta.
- Registro manual de pagos (atómico, un pago por renovación) e historial con filtros y subtotales.
- Diseño responsive, modo claro/oscuro/sistema, notificaciones y accesibilidad (axe sin infracciones en las pantallas principales).

No incluye pagos reales, integraciones bancarias ni notificaciones por correo.

## Stack

Next.js (App Router) · TypeScript estricto · Supabase (PostgreSQL + Auth + RLS) · Tailwind CSS · shadcn/ui · Lucide · Recharts · Zod · Vitest · Playwright · GitHub Actions · Vercel.

## Desarrollo con tres agentes de Claude Code

| Agente | Definición | Rol |
|---|---|---|
| Orchestrator | [CLAUDE.md](CLAUDE.md) | Planifica, define criterios de aceptación, delega y coordina |
| Develop | [.claude/agents/develop.md](.claude/agents/develop.md) | Implementa cumpliendo las directrices de Testing |
| Testing | [.claude/agents/testing.md](.claude/agents/testing.md) | Revisa de forma independiente, ejecuta pruebas y emite PASS/FAIL |

Cada tarea sigue el ciclo Develop → Testing; ante FAIL, el Orchestrator devuelve los hallazgos a Develop y pide una nueva revisión, hasta 5 iteraciones. Detalle en [docs/AGENT_WORKFLOW.md](docs/AGENT_WORKFLOW.md); ejecuciones reales en [docs/DEVELOPMENT_LOG.md](docs/DEVELOPMENT_LOG.md).

## Flujo de trabajo Git

| Rama | Uso |
|---|---|
| `main` | Solo código estable, aprobado y listo para producción |
| `develop` | Integración del desarrollo |
| `feature/<NN>-<slug>` | Una rama por etapa o funcionalidad, creada desde `develop` (p. ej. `feature/01-project-setup`) |
| `fix/<slug>` | Correcciones independientes, creadas desde `develop` |

1. El Orchestrator crea la rama `feature/*` o `fix/*` desde `develop`.
2. Develop implementa en esa rama (nunca sobre `main` ni `develop`); Testing revisa la misma rama. Ante FAIL, la corrección se hace en la misma rama.
3. Tras PASS y superar los Quality Gates (comprobaciones obligatorias de la etapa en verde, diff de Testing limitado a rutas permitidas y sin secretos), el Orchestrator hace commit, sube la rama y la integra en `develop` mediante un PR ligado a la issue de la etapa, con la CI en verde y merge commit; después cierra la issue. Sin líneas de atribución a herramientas de IA en commits, PRs ni issues.
4. `develop` se integra en `main` solo con autorización explícita del usuario.

Los subagentes no crean ramas ni hacen commits ni merges: lo gestiona el Orchestrator. Commits en formato Conventional Commits, sin force push y sin versionar secretos ni `.env.local`. `push` y cambios en servicios externos requieren autorización explícita del usuario. Detalle en [CLAUDE.md](CLAUDE.md) y [docs/AGENT_WORKFLOW.md](docs/AGENT_WORKFLOW.md).

## Documentación

- [Requisitos](docs/REQUIREMENTS.md)
- [Arquitectura y modelo de datos](docs/ARCHITECTURE.md)
- [Sistema de diseño](docs/DESIGN_SYSTEM.md) y [auditoría de UX](docs/UX_AUDIT.md) (etapa 8)
- [Directrices de pruebas](docs/TESTING_GUIDELINES.md)
- [Informe de QA](docs/QA_REPORT.md), [revisión de seguridad](docs/SECURITY_REVIEW.md) y [trazabilidad de requisitos](docs/REQUIREMENTS_TRACEABILITY.md) (etapa 9)
- [Despliegue en producción](docs/DEPLOYMENT.md) y [lista de comprobación de producción](docs/PRODUCTION_CHECKLIST.md) (etapa 10)
- [Changelog](CHANGELOG.md)
- [Roadmap](docs/ROADMAP.md)
- [Flujo de agentes](docs/AGENT_WORKFLOW.md)
- [Registro de desarrollo](docs/DEVELOPMENT_LOG.md)

## Puesta en marcha local

Requisitos: Node.js 24 (`engines`: `24.x`, la misma versión que la CI y Vercel), npm y Docker (Docker Desktop en Windows/macOS) para el Supabase local.

```bash
npm install                      # o npm ci con el lockfile (incluye la CLI de Supabase)
npx supabase start               # Supabase local: Postgres, Auth, API, Studio y Mailpit (aplica migraciones y seed)
npx supabase status -o env       # muestra API_URL y PUBLISHABLE_KEY del Supabase local
cp .env.example .env.local       # DESARROLLO: NEXT_PUBLIC_SUPABASE_URL=API_URL y NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=PUBLISHABLE_KEY
npm run dev                      # http://localhost:3000
```

Studio local: http://127.0.0.1:54323. Mailpit (correos de confirmación y recuperación del Supabase local): http://127.0.0.1:54324. Para parar el entorno: `npx supabase stop`. Si cambia `supabase/config.jsonc` (p. ej. la configuración de Auth o las plantillas de correo), hay que reiniciar: `npx supabase stop && npx supabase start`.

Build y arranque de producción en local:

```bash
npm run build
npm run start                    # http://localhost:3000
```

### Base de datos (Supabase local)

- Esquema en `supabase/migrations/` (SQL versionado). Modelo, restricciones, índices, RLS y decisiones en [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) §3 y §9.
- `npx supabase db reset` recrea la base de datos local desde cero: aplica todas las migraciones y el seed.
- Nueva migración: `npx supabase migration new <nombre>` → escribir el SQL → `npx supabase db reset` → `npm run db:types` (regenera `src/types/database.ts`) → versionar la migración y los tipos. La CI falla si los tipos no están al día.
- Seed (`supabase/seed.sql`, **solo desarrollo y pruebas locales**, nunca en producción): dos usuarios ficticios con suscripciones de todas las periodicidades y estados, casos de fin de mes e historial de pagos. Sus categorías son las 10 predeterminadas que crea el trigger de la etapa 4 al insertar cada cuenta (tras `db reset`: 2 cuentas, 20 categorías, 13 suscripciones y 13 pagos).

| Usuario ficticio | Contraseña |
|---|---|
| `ana@example.test` | `subscriptionhub-demo` |
| `bruno@example.test` | `subscriptionhub-demo` |

Las cuentas del seed ya están confirmadas. Las nuevas necesitan confirmar el correo: en local la confirmación está **activada**, como en producción (`supabase/config.jsonc`), y el correo llega a Mailpit.

### Autenticación

Supabase Auth (email y contraseña) con `@supabase/ssr`: la sesión se guarda en cookies, el proxy de Next.js (`src/proxy.ts`) la renueva en cada petición y las páginas privadas, el layout autenticado y las Server Actions vuelven a verificar la identidad en el servidor con `getUser()`. Detalle (flujos, sesión, protección de rutas, configuración de producción y limitaciones) en [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) §4.

| Ruta | Acceso |
|---|---|
| `/login`, `/register` | Públicas; con sesión redirigen a `/dashboard` |
| `/forgot-password` | Pública (solicitud del correo de recuperación) |
| `/reset-password` | Pública; el formulario solo aparece con la sesión de recuperación abierta por el enlace del correo |
| `/auth/confirm` | Callback de los enlaces de correo (`token_hash` + `verifyOtp`) |
| `/auth/signout` | Cierre de sesión (`POST`) |
| `/` | Redirige a `/dashboard` o `/login` según la sesión |
| `/dashboard`, `/subscriptions`, `/categories`, `/payments` (y los detalles `/subscriptions/<id>`, `/payments/<id>`) | Privadas (sin sesión → `/login?next=…`) |

Probar la autenticación a mano (con `.env.local` apuntando al Supabase local):

1. `npm run dev` y abrir http://localhost:3000 → redirige a `/login`.
2. Iniciar sesión con `ana@example.test` / `subscriptionhub-demo` → `/dashboard`. Recargar: la sesión se mantiene. "Cerrar sesión" (barra lateral o menú de usuario) → `/login`.
3. Registro: `/register` con un email nuevo → mensaje "Te hemos enviado un correo de confirmación". Abrir Mailpit (http://127.0.0.1:54324), abrir el correo "Confirma tu cuenta de SubscriptionHub" y pulsar el enlace → `/dashboard` con la sesión iniciada. Antes de confirmar, el login responde "Debes confirmar tu correo electrónico…".
4. Recuperación: `/forgot-password` → correo "Restablece tu contraseña de SubscriptionHub" en Mailpit → enlace → `/reset-password` → nueva contraseña → `/login` con aviso de éxito. Un enlace ya usado o inventado lleva a `/forgot-password` con "El enlace no es válido…".
5. Protección: sin sesión, `/subscriptions` → `/login?next=%2Fsubscriptions` (tras el login vuelve allí); `/login?next=//evil.com` → tras el login, `/dashboard`.

### Categorías (etapa 4)

`/categories` lista las categorías del usuario (orden alfabético, color, nombre y número de suscripciones vinculadas, obtenido en la misma consulta), con buscador por nombre (`?q=` en la URL), contador y estados de carga, vacío, error y "sin resultados". Crear, editar y eliminar se hacen en diálogos con Server Actions validadas con Zod en el cliente y en el servidor. Cada cuenta nueva recibe 10 categorías predeterminadas propias (Entretenimiento, Música, Inteligencia artificial, Productividad, Software, Educación, Almacenamiento, Gaming, Salud y bienestar, Otros), editables y eliminables; una eliminada no se vuelve a crear. Detalle en [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) §10.

Probar las categorías a mano (con `.env.local` apuntando al Supabase local y `npx supabase db reset` reciente):

1. Iniciar sesión con `ana@example.test` / `subscriptionhub-demo` y abrir "Categorías": 10 categorías; "Música" muestra "1 suscripción" y "Entretenimiento" "2 suscripciones".
2. Buscar "musica" (sin acento): solo aparece "Música" y la URL pasa a `/categories?q=musica`; recargar conserva el filtro. "zzz" muestra "Sin resultados" y "Limpiar búsqueda".
3. "Nueva categoría": enviar vacío → "Introduce un nombre para la categoría."; "música" → "Ya tienes una categoría con ese nombre."; "Viajes" con color "Violeta" o "Personalizado" (`#123abc`) → se cierra el diálogo, aparece en el listado y se anuncia "Categoría «Viajes» creada.".
4. Menú "Acciones de Gaming" → "Editar": muestra el nombre y el color actuales; cambiar a "gaming" (solo mayúsculas) se permite; cambiar a "Software" se rechaza.
5. Menú "Acciones de Otros" → "Eliminar" → "Cancelar" la conserva; "Eliminar" la borra. En "Música" (con suscripciones) el diálogo explica que no se puede eliminar hasta reasignarlas y no ofrece el botón.
6. Una cuenta nueva registrada en `/register` recibe también sus 10 categorías.

### Suscripciones (etapa 5)

`/subscriptions` lista las suscripciones del usuario con categoría, importe, periodicidad, equivalente mensual, estado y próxima renovación con indicador (Vencida, Hoy, Próxima en 7 días, Futura; "—" en pausadas y canceladas), y encima los "Totales generales" (total, activas y gasto mensual y anual equivalente de las activas). Búsqueda por nombre, filtros por categoría, estado y periodicidad y 8 órdenes, todo reflejado en la URL. Crear, editar, pausar, cancelar, reactivar y eliminar se hacen en diálogos con Server Actions validadas con Zod; `/subscriptions/[id]` muestra el detalle con las mismas acciones. La próxima renovación se propone a partir de la fecha de inicio y la periodicidad, y nunca se avanza sola. Detalle en [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) §11.

Probar las suscripciones a mano (con `.env.local` apuntando al Supabase local y `npx supabase db reset` reciente):

1. Iniciar sesión con `ana@example.test` / `subscriptionhub-demo` y abrir "Suscripciones": 8 suscripciones (6 activas), gasto anual equivalente 795,76 € y mensual 66,31 €. "ChatGPT Plus" (pausada) y "HBO Max" (cancelada) muestran "—" y van al final.
2. Buscar "netflix", elegir "Estado: Activa" u "Ordenar por: Nombre (A-Z)": la URL cambia (`?q=netflix&…`) y al recargar se conserva; "Limpiar filtros" lo deshace.
3. "Nueva suscripción": enviar vacío muestra los errores; importe `12,999` → error de formato; elegir "Sin categoría" o una categoría; al cambiar la fecha de inicio o la periodicidad se recalcula la próxima renovación y se avisa. Una fecha fuera del calendario muestra la fecha válida más cercana.
4. Menú "Acciones de HBO Max" (cancelada, con la renovación del 20/10/2026 ya vencida) → "Reactivar": el diálogo permite conservar esa fecha o actualizarla a la propuesta.
5. Menú "Acciones de Netflix" → "Eliminar": tiene pagos, así que no se puede eliminar y se ofrece "Cancelar la suscripción". Una suscripción nueva sin pagos sí se elimina.
6. "Ver detalle" abre `/subscriptions/<id>`; un id inventado muestra "Suscripción no encontrada".

### Pagos (etapa 6)

Los pagos se registran a mano, de uno en uno, para la **próxima renovación pendiente** de una suscripción **activa**. El diálogo "Registrar pago" (en el menú de cada suscripción activa, en su detalle y en "Historial de pagos") propone el precio actual y la fecha de hoy, muestra la renovación que se abona (no editable) y, antes de guardar, una confirmación con la nueva próxima renovación. Al confirmar, la base de datos registra el pago y avanza la renovación un periodo en una sola operación atómica (función `register_subscription_payment`). Los pagos no se editan ni se eliminan, así que una suscripción con pagos solo se puede cancelar. `/payments` muestra el "Gasto real registrado" (este mes, este año, total y número de pagos) y el historial con búsqueda, filtros, orden y subtotal en la URL; `/payments/<id>` es el detalle de un pago; el detalle de cada suscripción incluye su historial. Detalle en [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) §12.

Probar los pagos a mano (con `.env.local` apuntando al Supabase local y `npx supabase db reset` reciente):

1. Iniciar sesión con `ana@example.test` / `subscriptionhub-demo` y abrir "Historial de pagos": 9 pagos y un total histórico de 366,95 €. Buscar "subida" o elegir "Suscripción: Netflix", un rango de fechas, un mes o un año: la URL cambia, aparece el subtotal filtrado y al recargar se conserva; "Limpiar filtros" lo deshace.
2. En "Suscripciones", menú "Acciones de Netflix" → "Registrar pago": importe 13,99, fecha de hoy y "Renovación que se abona" 15/12/2026 (solo lectura). Cambiar el importe a `6,99` → "Continuar": la confirmación avisa de que el precio habitual no cambia y muestra la nueva renovación (15/01/2027). "Confirmar pago": mensaje de éxito y la tarjeta muestra la nueva renovación; el precio sigue siendo 13,99 €.
3. Importe vacío o `0`, o una fecha de pago futura o anterior al inicio → errores en el formulario; "Cancelar" no registra nada.
4. "ChatGPT Plus" (pausada) y "HBO Max" (cancelada) no ofrecen "Registrar pago"; "Ver historial" de HBO Max muestra su pago histórico.
5. En "Historial de pagos" → "Registrar pago": el selector solo muestra suscripciones activas. "Ver detalle" de un pago abre `/payments/<id>`; un id inventado (o un pago de `bruno@example.test`) muestra "Pago no encontrado".
6. Conflicto: abrir "Registrar pago" de una suscripción en dos pestañas y confirmar en ambas: la segunda avisa de que la renovación ya se registró, no duplica el pago y actualiza los datos.

### Dashboard (etapa 7)

`/dashboard` resume la cuenta: indicadores **estimados** (gasto mensual y anual de las suscripciones activas, RN-04) y **registrados** (pagado este mes y este año), próximas renovaciones (0–30 días, máximo 5 y el total), renovaciones vencidas con «Registrar pago», gasto mensual por categoría (gráfico de anillo y tabla), evolución de pagos registrados (6 o 12 meses), suscripciones por estado, últimos 5 pagos y acciones rápidas. Todo se calcula con una lectura en paralelo y lógica de dominio pura; detalle en [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) §13.

Probar el dashboard a mano (con `.env.local` apuntando al Supabase local y `npx supabase db reset` reciente; las cifras son las del seed a 4/12/2026 y dependen de la fecha de hoy):

1. Iniciar sesión con `ana@example.test` / `subscriptionhub-demo`: saludo «Hola, ana.», fecha de hoy y botón «+ Suscripción». Gasto mensual estimado 66,31 € y anual 795,76 € (6 activas de 8); pagado este mes 0,00 € (0 pagos) y este año 297,95 €.
2. «Próximas renovaciones»: Netflix (15/12) y Spotify Premium (31/12). «Suscripciones por estado»: 6 activas, 1 pausada y 1 cancelada. «Gasto mensual por categoría»: la tabla suma el total mensual; «Sin categoría» incluye «Periódico digital».
3. «Evolución de pagos registrados»: alternar «6 meses» / «12 meses»; la barra del mes en curso aparece resaltada. Los «Últimos pagos» enlazan a la suscripción y al detalle del pago.
4. Crear, editar, pausar o cancelar una suscripción, o registrar un pago, y volver al dashboard: los indicadores se actualizan. Si una suscripción activa tiene la renovación en el pasado, aparece en «Renovaciones vencidas» con «Registrar pago».
5. Una cuenta nueva muestra el estado vacío «Todavía no tienes suscripciones» con indicadores a cero. Los datos de `bruno@example.test` nunca aparecen en el dashboard de Ana.

### Experiencia de usuario (etapa 8)

Identidad índigo con contraste AA en claro y oscuro, selector de tema (Claro / Oscuro / Sistema) en la cabecera y en las pantallas de acceso, notificaciones (toasts) tras cada operación, iconos de suscripción por iniciales, páginas 404 y de error propias y navegación móvil con panel lateral. Detalle en [docs/DESIGN_SYSTEM.md](docs/DESIGN_SYSTEM.md); auditoría y capturas antes/después en [docs/UX_AUDIT.md](docs/UX_AUDIT.md) y `docs/screenshots/`.

Probarlo a mano: cambiar el tema con el botón del sol/luna y recargar (se conserva); crear una categoría (toast «Categoría «…» creada.»); abrir una ruta inexistente (404 con «Ir al inicio»); reducir la ventana a 320 px (sin desplazamiento horizontal, menú con el botón de la cabecera).

### Auditoría y Release Candidate (etapa 9)

Auditoría integral independiente (Testing) con su informe en [docs/QA_REPORT.md](docs/QA_REPORT.md), la revisión de seguridad en [docs/SECURITY_REVIEW.md](docs/SECURITY_REVIEW.md) y la trazabilidad de requisitos en [docs/REQUIREMENTS_TRACEABILITY.md](docs/REQUIREMENTS_TRACEABILITY.md). Correcciones principales:

- **Edición coherente con los pagos**: el formulario de edición envía la versión de la suscripción que vio; si entretanto se registró un pago (u otra edición), no se guarda nada y se pide reabrir el formulario. La próxima renovación no puede volver a un periodo ya abonado y la fecha de inicio no puede quedar después de los pagos; la base de datos lo garantiza también para cualquier cliente de la API (trigger `subscriptions_guard_paid_periods`). Detalle en [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) §12.12.
- **Cabeceras de seguridad** en todas las respuestas (CSP, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`) y sin `X-Powered-By`. Detalle y comprobaciones pendientes para producción en [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) §14.1.

Probarlo a mano: abrir «Editar» de una suscripción activa, registrar su pago en otra pestaña y guardar el formulario: aparece «La suscripción ha cambiado mientras la editabas…» y la renovación no cambia. En «Editar» de una suscripción con pagos, poner como próxima renovación un periodo ya pagado o una fecha de inicio posterior a un pago: error en el campo. `curl -I http://localhost:3000/login` muestra las cabeceras.

## Scripts

| Script | Qué hace |
|---|---|
| `npm run dev` | Servidor de desarrollo |
| `npm run build` / `npm run start` | Build de producción y arranque |
| `npm run lint` | ESLint |
| `npm run typecheck` | Genera los tipos de rutas de Next.js y ejecuta `tsc --noEmit` |
| `npm run format` / `npm run format:check` | Prettier: formatea / comprueba el formato |
| `npm run test` | Tests unitarios (Vitest, `tests/unit/`); sin red ni credenciales |
| `npm run test:coverage` | Unitarios con cobertura; umbral 90 % de líneas sobre todos los módulos medidos y, por separado, sobre `src/lib/domain/`. Se miden el dominio y los módulos puros de autenticación, categorías, suscripciones, pagos, dashboard, notificaciones, cabeceras de seguridad y utilidades (lista en `vitest.config.mts`) |
| `npm run test:integration` | Tests de integración (integridad y RLS; desde la etapa 6 también registro de pagos, concurrencia y paridad TS/SQL de la renovación) contra el Supabase **local** de pruebas; requiere `.env.test.local` |
| `npm run test:db` | Tests de esquema con pgTAP (`supabase test db`) contra el Supabase local |
| `npm run db:types` | Regenera `src/types/database.ts` desde el esquema del Supabase local |
| `npm run test:e2e` | E2E con Playwright (Chromium) contra el Supabase **local** (con Mailpit); compila y arranca la app; requiere `.env.test.local`. No ejecutar a la vez que `test:dev` en la misma copia del repositorio |
| `npm run screenshots -- <before|after> [url]` | Capturas de referencia (no es una suite) contra un servidor local con el seed; ver [docs/DESIGN_SYSTEM.md](docs/DESIGN_SYSTEM.md) §11 |
| `npm run test:smoke` | Smoke **no destructiva** contra la URL pública (`SMOKE_BASE_URL`, obligatoria): acceso sin login de Vercel, HTTPS, cabeceras, login, rutas privadas, 404 y sin secretos en el JS; con `SMOKE_DEMO_EMAIL` y `SMOKE_DEMO_PASSWORD` definidas en la terminal, recorre además la cuenta demo en solo lectura. No forma parte de `test:e2e` ni de la CI ([docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) §10) |
| `npm run test:dev` | Comprobación del modo dev: recorre las rutas con y sin sesión contra `next dev` (puerto 3100) y falla si Next.js registra errores o insights (p. ej. «Instant») en el log del servidor o en la consola del navegador; mismos requisitos que `test:e2e`. Puede ejecutarse con `npm run dev` en marcha |

La primera vez, instala el navegador de Playwright: `npx playwright install chromium`.

Navegadores: las pruebas automatizadas usan solo **Chromium** (base de Chrome y Edge). Firefox y Safari no tienen pruebas automatizadas (RNF-10); su comprobación es manual sobre la URL de producción (login, dashboard, alta de suscripción, registro de pago y cambio de tema) y está pendiente ([docs/PRODUCTION_CHECKLIST.md](docs/PRODUCTION_CHECKLIST.md) §7).

CI: [.github/workflows/ci.yml](.github/workflows/ci.yml) en cada push a `develop`/`main` y en cada pull request hacia ellas, con tres jobs obligatorios: `quality` (lint, typecheck, format:check, test, test:coverage, build), `integration` (Supabase local en el runner: migraciones y seed desde cero, linter de BD, pgTAP, tipos al día y `test:integration`) y `e2e` (Supabase local con Mailpit en el runner, `test:e2e` y `test:dev`). No usa secretos (detalle en [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) §8).

## Pruebas y entornos

Desarrollo, pruebas y producción están separados:

| Entorno | Configuración | Supabase |
|---|---|---|
| Desarrollo | `.env.local` (copia de `.env.example`) | Supabase local (o un proyecto de desarrollo; nunca producción) |
| Pruebas automatizadas | `.env.test.local` (copia de `.env.test.example`); en CI lo genera el workflow | **Supabase local** (CLI + Docker), aislado |
| Producción | Variables de entorno de Vercel | Proyecto de producción (solo migraciones, nunca el seed) |

- Es **obligatorio** un entorno Supabase independiente y aislado para cualquier prueba que use la base de datos: el Supabase local. **Prohibido ejecutar pruebas automatizadas contra producción.**
- `npm run test:integration` y `npm run test:e2e` cargan explícitamente `.env.test.local` y **nunca** `.env.local`. El servidor de la app que arranca Playwright se ejecuta con `NODE_ENV=test`, con lo que Next.js tampoco carga `.env.local`.
- Una guardia (`tests/helpers/test-env.ts`) aborta las pruebas con BD si faltan variables, si no está la marca `SUPABASE_ENV=test`, si la URL no es válida, si coincide con la referencia de producción declarada en `SUPABASE_PRODUCTION_PROJECT_REF` o si el destino no está identificado como de pruebas: solo se acepta el Supabase local o un proyecto remoto cuya ref figure en `SUPABASE_TEST_PROJECT_REF`.
- Sin `.env.test.local`, `npm run test:integration` falla con un mensaje que explica qué configurar (nunca da un éxito simulado).
- Las pruebas solo usan la clave publicable: crean sus propios usuarios (`signUp`) con email único, los confirman con el enlace real del correo que reciben en Mailpit (`verifyOtp`) y no dependen del seed. Nunca `service_role`. Los tests de autenticación (integración y E2E) necesitan el Mailpit del Supabase local (`MAILPIT_URL`, por defecto `http://127.0.0.1:54324`; solo se acepta una dirección local).
- Limpieza: cada test borra sus datos con su propio cliente (desde la etapa 6 los pagos no se pueden borrar: los borra, junto con sus suscripciones, la limpieza de cuentas), y `npm run test:integration` y `npm run test:e2e` borran al inicio y al final las cuentas de prueba de la suite (solo emails con la forma exacta `shub-it-<etiqueta>+<marca>@example.test`, etiqueta y marca en minúsculas, dígitos y guiones) con `supabase db query` de la CLI, **solo** contra el Supabase local y solo si es el mismo stack que usa la CLI (mismo puerto que el `API_URL` de `npx supabase status`); nunca toca las cuentas del seed ni otras. Con un destino no local, con otro stack local (otro puerto) o si no puede determinarlo, no borra nada y lo indica, sin hacer fallar la suite. `npx supabase db reset` también elimina cualquier cuenta residual.

Configuración de las pruebas con BD:

```bash
npx supabase start                     # si no está arrancado
npx supabase db reset                  # opcional: partir de una BD limpia (migraciones + seed)
cp .env.test.example .env.test.local   # SUPABASE_ENV=test, NEXT_PUBLIC_SUPABASE_URL=API_URL (http://127.0.0.1:54321)
                                       # y NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=PUBLISHABLE_KEY de `npx supabase status -o env`
npm run test:integration
npm run test:db
```

Las claves del Supabase local son de demostración, pero no se versionan: cada uno las obtiene con `npx supabase status -o env` (copia solo `API_URL` y `PUBLISHABLE_KEY`; nunca `SECRET_KEY` ni `SERVICE_ROLE_KEY`).

```bash
npx playwright install chromium        # la primera vez
npm run test:e2e                       # compila y arranca la app con NODE_ENV=test contra el Supabase local
npm run test:dev                       # next dev (puerto 3100) sin errores ni insights de Next.js en ninguna ruta
```

`npm run test` y `npm run test:coverage` no necesitan Supabase.

## Producción y demo

Despliegue con GitHub Free, Supabase Free (`eu-central-1`) y Vercel Hobby (`fra1`): guía paso a paso en [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) y verificación en [docs/PRODUCTION_CHECKLIST.md](docs/PRODUCTION_CHECKLIST.md).

- URL pública: https://subscriptionhub-app.vercel.app (proyecto de Vercel `subscriptionhub-app`, Supabase `subscriptionhub-production`). Estado verificado en [docs/PRODUCTION_CHECKLIST.md](docs/PRODUCTION_CHECKLIST.md); smoke de producción en verde (DEPLOYMENT §10).
- Solo `main` se despliega automáticamente (`vercel.json`); las vistas previas no tienen credenciales de producción y están protegidas con Vercel Authentication.
- Variables en Vercel (solo entorno Production): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` y `NEXT_PUBLIC_SITE_URL`. El build de producción se detiene con un mensaje claro si falta alguna o no es válida. Nunca `service_role`.
- Base de datos: solo las migraciones (`npx supabase db push --remote=<ref>`); nunca el seed de desarrollo ni `db reset`.
- **Demo**: una cuenta creada a mano en Supabase (confirmada) con datos generados por `supabase/demo/seed-demo.sql` (idempotente, con fechas relativas al día de ejecución): 9 suscripciones y 33 pagos. Las credenciales **no** están en el repositorio: se facilitan por un canal privado.
- **Limitación conocida del correo**: el registro público con confirmación y la recuperación de contraseña por correo **no funcionan en producción**. En el plan Free, con el correo por defecto de Supabase, no se pueden aplicar las plantillas propias (la API responde `entitlement_required`): el enlace de la plantilla por defecto no lleva el `token_hash` que espera `/auth/confirm`, y además ese correo solo se entrega a los miembros del equipo. Solución futura, sin cambios de código: configurar un SMTP propio (p. ej. Brevo o Resend, con plan gratuito) y aplicar las plantillas de `supabase/templates/` ([docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) §5.3). En local (Mailpit) ambos flujos funcionan y están cubiertos por las pruebas.
- Otras limitaciones de los planes gratuitos: Supabase Free se pausa tras unos 7 días de inactividad ([docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) §13).

## Seguridad

Los secretos no se versionan: `.env*` está ignorado salvo las plantillas `.env.example` y `.env.test.example` (sin valores reales); `.env.local` y `.env.test.local` nunca se suben. La aplicación solo usa la clave publicable de Supabase, protegida por Row Level Security (políticas por operación en las tres tablas, `anon` sin privilegios); no se usa `service_role` en la aplicación, los tests, el seed ni la CI. Las contraseñas solo las guarda Supabase Auth (cifradas); la sesión vive en cookies gestionadas por `@supabase/ssr` (nada en `localStorage`), las rutas privadas se sirven con `Cache-Control: private, no-store` y los destinos de redirección tras el login se limitan a una lista blanca de rutas internas. Todas las respuestas llevan cabeceras de seguridad (CSP con `frame-ancestors 'none'`, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy` y `Permissions-Policy`) y no exponen `X-Powered-By` ([docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) §14.1). Revisión de seguridad de la etapa 9: [docs/SECURITY_REVIEW.md](docs/SECURITY_REVIEW.md).
