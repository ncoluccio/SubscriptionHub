# SubscriptionHub

Aplicación web para gestionar suscripciones personales y gastos recurrentes: cuánto se gasta al mes y al año, qué se renueva pronto, en qué categorías y qué pagos se han registrado. Interfaz en español, importes en EUR.

- **Producción**: https://subscriptionhub-app.vercel.app
- **Versión**: `1.0.0` (tag `v1.0.0`, commit `12a8f43` en `main`, publicada el 07/12/2026). Cambios en el [CHANGELOG](CHANGELOG.md).
- **Contexto**: prueba técnica «Desarrollador/a Full Stack con experiencia en IA». El proyecto se ha construido orquestando **tres agentes de Claude Code** (Orchestrator, Develop y Testing) con revisiones independientes y evidencias versionadas: ver [Desarrollo mediante agentes de IA](#desarrollo-mediante-agentes-de-ia).

## Índice

[Presentación](#presentación) · [Demostración](#demostración) · [Funcionalidades](#funcionalidades) · [Stack](#stack) · [Desarrollo mediante agentes de IA](#desarrollo-mediante-agentes-de-ia) · [Arquitectura](#arquitectura) · [Base de datos](#base-de-datos) · [Seguridad](#seguridad) · [Testing](#testing) · [Instalación local](#instalación-local) · [Ejecución de pruebas](#ejecución-de-pruebas) · [Estrategia Git](#estrategia-git) · [Documentación](#documentación) · [Limitaciones conocidas](#limitaciones-conocidas) · [Autor](#autor)

## Presentación

**Problema.** Las suscripciones (streaming, música, software, IA, almacenamiento…) se renuevan solas, con periodicidades distintas y fechas que se olvidan. Sin una vista conjunta es difícil saber el gasto real al mes o al año y qué cargo llega la semana siguiente.

**Objetivo.** Un MVP sencillo y fiable: registrar suscripciones y categorías, calcular el gasto estimado y el registrado, avisar de las próximas renovaciones y conservar un historial de pagos coherente. El alcance se mantuvo deliberadamente reducido para priorizar la corrección de las reglas financieras y de fechas, la seguridad (RLS), las pruebas y una entrega completa en producción. Resumen del proyecto y sus decisiones en [docs/PROJECT_SUMMARY.md](docs/PROJECT_SUMMARY.md).

No incluye pagos reales, integraciones bancarias, notificaciones por correo, multimoneda ni importación/exportación ([docs/REQUIREMENTS.md](docs/REQUIREMENTS.md) §1).

## Demostración

- **URL**: https://subscriptionhub-app.vercel.app
- **Cuenta de demostración**: existe una cuenta demo con datos ficticios (10 categorías, 9 suscripciones y 33 pagos). Las credenciales **se proporcionan de forma privada mediante el formulario de entrega**; no están en el repositorio.
- En producción no funcionan el registro con confirmación de correo ni la recuperación de contraseña por correo (falta un SMTP propio): ver [Limitaciones conocidas](#limitaciones-conocidas).
- **Modo demo «Probar demo»** (etapa 12): un clic en el login o el registro abre una sesión temporal sin registro, con datos de ejemplo propios que se eliminan a las 24 h. Implementado y probado en local. En producción, la migración y los usuarios anónimos ya están configurados en Supabase (11/12/2026), pero **el código aún no está desplegado** (pendiente del merge en `main`) y el flujo no se ha verificado allí ([DEPLOYMENT §15](docs/DEPLOYMENT.md#15-modo-demo-etapa-12-configuración-en-producción)). Ver [Cómo probar la demo](#cómo-probar-la-demo).
- **Riesgo conocido del modo demo**: la sesión anónima se abre desde el servidor, así que Supabase cuenta el límite de tasa (30 por hora) contra la IP de Vercel: funciona como un tope global de demos nuevas por hora. Se activó en Supabase con este diseño; como mejora futura se puede adoptar una de las alternativas: llamar a `signInAnonymously` desde el cliente o activar CAPTCHA (Turnstile o hCaptcha) en Supabase Auth ([DEPLOYMENT §15](docs/DEPLOYMENT.md#15-modo-demo-etapa-12-configuración-en-producción)).

### Capturas de pantalla

Capturas de producción con la cuenta demo, generadas en solo lectura con `npm run screenshots:production` (ver [Ejecución de pruebas](#ejecución-de-pruebas)). Todas en [docs/screenshots/production/](docs/screenshots/production/).

| Dashboard (claro) | Dashboard (oscuro) |
|---|---|
| ![Dashboard en tema claro](docs/screenshots/production/02-dashboard-light.png) | ![Dashboard en tema oscuro](docs/screenshots/production/03-dashboard-dark.png) |

| Suscripciones | Registrar pago (sin enviar) | Móvil |
|---|---|---|
| ![Listado de suscripciones](docs/screenshots/production/04-subscriptions.png) | ![Diálogo Registrar pago](docs/screenshots/production/07-register-payment-dialog.png) | ![Dashboard en móvil](docs/screenshots/production/08-dashboard-mobile.png) |

Otras capturas: `01-login.png`, `05-categories.png` y `06-payments.png` en la misma carpeta.

### Cómo probar la demo

1. Abre `/login` (o `/register`) y pulsa **«Probar demo»**. No hace falta correo ni contraseña.
2. La aplicación crea un usuario anónimo temporal, carga sus datos de ejemplo (fechas relativas a hoy) y te lleva al dashboard. Arriba verás el aviso «Estás en modo demo: los datos son de ejemplo y se eliminarán en 24 h.».
3. Puedes usar toda la aplicación (crear, editar, pausar, registrar pagos…): los datos son solo tuyos y nadie más los ve.
4. **«Crear una cuenta»** (en el aviso) cierra la sesión demo y lleva al registro; los datos de la demo no se conservan. Pasadas 24 h, la cuenta demo y sus datos se borran solos.

En local funciona con `npx supabase start` (los usuarios anónimos están activados en `supabase/config.jsonc`). En producción, los pasos de Supabase de [DEPLOYMENT §15](docs/DEPLOYMENT.md#15-modo-demo-etapa-12-configuración-en-producción) se aplicaron el 11/12/2026; falta desplegar el código (merge en `main`) y comprobar el flujo allí.

## Funcionalidades

| Área | Qué hace | Detalle |
|---|---|---|
| Autenticación | Registro con confirmación de correo, login, logout y recuperación de contraseña (Supabase Auth); rutas privadas protegidas en el servidor | [ARCHITECTURE §4](docs/ARCHITECTURE.md#4-autenticación-etapa-3) |
| Suscripciones | Alta, edición, pausa, cancelación, reactivación y borrado (solo sin pagos); periodicidad mensual, trimestral, semestral o anual; detalle con historial | [§11](docs/ARCHITECTURE.md#11-suscripciones-etapa-5) |
| Categorías | 10 predeterminadas por cuenta, personalizables, con color de paleta o personalizado; una categoría en uso no se puede borrar | [§10](docs/ARCHITECTURE.md#10-categorías-etapa-4) |
| Registro manual de pagos | Pago de la renovación pendiente de una suscripción activa, con confirmación; atómico y un solo pago por renovación | [§12](docs/ARCHITECTURE.md#12-pagos-etapa-6) |
| Historial de pagos | Global y por suscripción, con «Gasto real registrado», filtros, orden, subtotal y detalle de cada pago | [§12.5](docs/ARCHITECTURE.md#125-lectura-e-historial) |
| Dashboard financiero | Gasto mensual y anual **estimado** de las activas y pagado este mes y este año (**registrado**) | [§13](docs/ARCHITECTURE.md#13-dashboard-etapa-7) |
| Estadísticas | Gasto mensual por categoría (anillo + tabla), evolución de pagos de 6 o 12 meses, suscripciones por estado, últimos pagos | [§13](docs/ARCHITECTURE.md#13-dashboard-etapa-7) |
| Próximas renovaciones | Renovaciones de los próximos 30 días y vencidas (con «Registrar pago»); indicador Vencida / Hoy / Próxima / Futura | [RF-05.4](docs/REQUIREMENTS.md) |
| Estados | Activa, pausada y cancelada; solo las activas suman en los totales y admiten pagos | [RN-02, RN-07](docs/REQUIREMENTS.md#3-reglas-de-negocio) |
| Búsqueda y filtros | Búsqueda sin mayúsculas ni acentos, filtros combinables y orden en suscripciones, categorías y pagos, reflejados en la URL | [RF-06](docs/REQUIREMENTS.md) |
| Modo claro/oscuro | Claro, oscuro o sistema, sin parpadeo; contraste AA en ambos temas | [DESIGN_SYSTEM](docs/DESIGN_SYSTEM.md) |
| Modo demo | «Probar demo» sin registro: usuario anónimo de Supabase Auth con datos de ejemplo propios (9 suscripciones en distintos estados y ciclos, pagos de los últimos meses), aislado por RLS, aviso visible y borrado automático a las 24 h (`pg_cron`) | [§15](docs/ARCHITECTURE.md#15-modo-demo-etapa-12-adr-15-d19) |
| Responsive y accesibilidad | De 320 a 1920 px sin desplazamiento horizontal, navegación móvil, axe sin infracciones en las pantallas principales | [DESIGN_SYSTEM §8](docs/DESIGN_SYSTEM.md#8-accesibilidad-wcag-22-aa-aplicable) |

## Stack

Versiones exactas instaladas (`package.json` y `package-lock.json`).

| Tecnología | Versión | Uso |
|---|---|---|
| Next.js (App Router, Cache Components) | 16.4.6 | Aplicación full stack: Server Components, Server Actions, proxy de sesión |
| React | 19.3.0 | Interfaz |
| TypeScript (`strict`) | 5.9.3 | Tipado estricto, sin `any` |
| Supabase: `@supabase/supabase-js` / `@supabase/ssr` / CLI `supabase` | 2.120.0 / 0.12.7 / 3.5.0 | PostgreSQL, Auth y RLS; sesión en cookies; Supabase local con Docker |
| Tailwind CSS + shadcn/ui (`@base-ui/react`) | 4.3.3 + 4.23.1 (1.9.0) | Estilos y componentes accesibles |
| Lucide (`lucide-react`) | 1.85.0 | Iconos |
| Recharts | 3.11.3 | Gráficos del dashboard |
| Zod | 4.6.7 | Validación en cliente y servidor (modo `jitless`, compatible con la CSP) |
| next-themes / Sonner | 0.4.6 / 2.0.8 | Tema claro/oscuro / notificaciones |
| Vitest (+ `@vitest/coverage-v8`) | 5.1.2 | Pruebas unitarias, cobertura e integración |
| Playwright (+ `@axe-core/playwright`) | 1.65.1 (4.14.1) | E2E, comprobación del modo dev, smoke de producción y accesibilidad |
| pgTAP (vía `supabase test db`) | — | Pruebas de esquema, RLS y funciones de la BD |
| GitHub Actions · Vercel (Hobby) · Supabase (Free) | — | CI, hosting (`fra1`) y base de datos (`eu-central-1`), coste 0 |
| Node.js | 24.x | Mismo runtime en local, CI y Vercel (`engines`) |

## Desarrollo mediante agentes de IA

El proyecto se desarrolló con **Claude Code** usando su mecanismo nativo de subagentes: una sesión principal (Orchestrator) y dos subagentes definidos en el repositorio (`.claude/agents/`), cada uno con su propio contexto aislado, sus instrucciones y sus herramientas declaradas en el *frontmatter*. Se invocan con la herramienta `Agent` (`subagent_type: "develop"` o `"testing"`); está prohibido simular un agente cambiando de rol en la conversación. Las definiciones son el entregable de la etapa 0 y están versionadas como el resto del código.

| Agente | Definición | Responsabilidad | Puede modificar |
|---|---|---|---|
| Orchestrator | [CLAUDE.md](CLAUDE.md) | Analiza, planifica y divide cada etapa en tareas; fija criterios de aceptación verificables; delega con un *brief* autocontenido; prioriza hallazgos; gestiona ramas, commits, PR e integraciones; registra cada ejecución | Solo documentación de coordinación (`ROADMAP`, `DEVELOPMENT_LOG`, `CLAUDE.md`) |
| Develop | [.claude/agents/develop.md](.claude/agents/develop.md) | Implementa lo delegado cumpliendo las directrices de pruebas; ejecuta lint, typecheck, formato, tests y build; devuelve un *handoff* con la salida real | Código, migraciones, configuración y sus tests unitarios |
| Testing | [.claude/agents/testing.md](.claude/agents/testing.md) | Revisa de forma independiente sin confiar en el *handoff*; ejecuta todas las comprobaciones; añade pruebas de regresión; emite `PASS` o `FAIL` con hallazgos accionables | **Solo** tests e informes de pruebas |

```mermaid
flowchart TD
    U["Usuario"] -->|"objetivos y autorizaciones"| O["Orchestrator"]
    O -->|"brief: objetivo, rama, criterios"| D["Develop"]
    D -->|"handoff con salida real"| O
    O -->|"brief de revisión + handoff"| T["Testing"]
    T -->|"informe PASS o FAIL"| O
    O -->|"FAIL: hallazgos íntegros, máximo 5 iteraciones"| D
    O -->|"PASS + Quality Gates"| G["Commit, PR a develop, CI en verde, merge"]
    O -->|"cada ejecución"| L["DEVELOPMENT_LOG.md"]
```

**Cómo se trabajó** (detalle en [docs/AGENT_WORKFLOW.md](docs/AGENT_WORKFLOW.md)):

1. **Distribución de tareas.** El Orchestrator descompone cada etapa del [ROADMAP](docs/ROADMAP.md) en tareas pequeñas, cada una en su rama `feature/*` o `fix/*`.
2. **Criterios de aceptación.** Cada *brief* incluye criterios verificables tomados de [REQUIREMENTS](docs/REQUIREMENTS.md) y [TESTING_GUIDELINES](docs/TESTING_GUIDELINES.md), y las comprobaciones obligatorias de la etapa.
3. **Revisión independiente.** Testing revisa la misma rama, repite él mismo todas las comprobaciones y escribe pruebas que deben fallar con el defecto y pasar con la corrección.
4. **Gestión de FAIL y delegación de correcciones.** Ante un `FAIL`, el Orchestrator reenvía a Develop **todos** los hallazgos tal como los redactó Testing; el Orchestrator nunca corrige código para que una revisión pase. Límite: 5 iteraciones por tarea; después, se detiene y consulta al usuario.
5. **Aprobación final.** Solo con `PASS` en la última iteración y los Quality Gates: comprobaciones en verde, diff de Testing limitado a rutas permitidas (verificado comparando *hashes* antes y después de cada revisión) y sin secretos. La integración en `develop` es por PR con la CI en verde; `main` y las acciones en servicios externos, solo con autorización explícita del usuario.
6. **Conservación de evidencias.** [docs/DEVELOPMENT_LOG.md](docs/DEVELOPMENT_LOG.md) registra solo ejecuciones reales (agente, tarea, iteración, comandos y resultado); los informes de Testing están en [docs/test-reports/](docs/test-reports/); los criterios de prueba en [docs/TESTING_GUIDELINES.md](docs/TESTING_GUIDELINES.md).

**Resultado medible** (contado en el registro y en `docs/test-reports/`, **hasta la etapa 10**): 37 revisiones de Testing con informe, 11 con `FAIL` y 26 con `PASS`, más las revisiones de la etapa 11 (entrega), registradas en el mismo log; ninguna tarea agotó las 5 iteraciones (el máximo fue 3, en la auditoría de la etapa 9 y en la documentación de la release). Casos reales de FAIL → corrección → PASS (enumeración de cuentas, historial truncado a 1000 pagos, ediciones obsoletas que revertían renovaciones pagadas, violación de CSP, falsos conflictos bajo carga) en [docs/AGENT_EVIDENCE.md](docs/AGENT_EVIDENCE.md).

**Supervisión humana y límites.** Los `push`, la integración en `main` y cualquier cambio en servicios externos requieren autorización explícita del usuario ([CLAUDE.md](CLAUDE.md)); el registro anota esas autorizaciones (creación del repositorio, PR hacia `main`, proyecto de Vercel, migraciones de producción), y las acciones con credenciales las hizo el propio usuario en su terminal o en los paneles. Los agentes también se equivocan: Testing detectó, por ejemplo, una afirmación incorrecta del propio Orchestrator en el registro sobre una ejecución de la CI y afirmaciones no medidas en la documentación de Develop; ambas se corrigieron con evidencia (casos en [AGENT_EVIDENCE](docs/AGENT_EVIDENCE.md)).

## Arquitectura

Monolito Next.js sin API REST propia: las lecturas se hacen en Server Components y las escrituras en Server Actions validadas con Zod, que toman la identidad de la sesión (nunca un `user_id` del cliente). La seguridad de datos vive en la base de datos (RLS), y las reglas que no deben depender de la aplicación (registro atómico de pagos, periodos ya abonados) se garantizan con una función y un trigger de PostgreSQL.

```mermaid
flowchart LR
    B["Navegador"] --> V["Vercel fra1: Next.js App Router"]
    V --> SC["Server Components: lecturas"]
    V --> SA["Server Actions: mutaciones validadas con Zod"]
    V --> PX["proxy.ts: renovación de sesión y redirecciones"]
    SC --> S["Supabase eu-central-1"]
    SA --> S
    PX --> S
    S --> AU["Auth: email y contraseña"]
    S --> DB["PostgreSQL: RLS, triggers y RPC atómica"]
```

- **Módulos por funcionalidad**: `src/features/{auth,categories,subscriptions,payments,dashboard}` (acciones, consultas, esquemas, errores, filtros y componentes); lógica de negocio pura y testeable en `src/lib/domain/` (dinero en céntimos, fechas, renovaciones, pagos, dashboard), sin React, Next ni Supabase.
- **Operaciones transaccionales**: `register_subscription_payment` bloquea la suscripción, valida, inserta el pago y avanza la renovación en una sola transacción.
- **Despliegue**: Vercel despliega solo `main` (`vercel.json`); la CI de GitHub Actions no usa secretos ni toca producción.

Detalle completo en [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) y decisiones en [docs/ARCHITECTURAL_DECISIONS.md](docs/ARCHITECTURAL_DECISIONS.md).

## Base de datos

```mermaid
erDiagram
    AUTH_USERS ||--o{ CATEGORIES : "posee"
    AUTH_USERS ||--o{ SUBSCRIPTIONS : "posee"
    AUTH_USERS ||--o{ PAYMENTS : "posee"
    CATEGORIES |o--o{ SUBSCRIPTIONS : "clasifica"
    SUBSCRIPTIONS ||--o{ PAYMENTS : "registra"
    CATEGORIES {
        uuid id PK
        uuid user_id FK
        text name
        text color
    }
    SUBSCRIPTIONS {
        uuid id PK
        uuid user_id FK
        uuid category_id FK
        numeric amount
        billing_cycle billing_cycle
        subscription_status status
        date start_date
        smallint billing_anchor_day
        date next_billing_date
    }
    PAYMENTS {
        uuid id PK
        uuid user_id FK
        uuid subscription_id FK
        numeric amount
        date payment_date
        date billing_period
    }
```

- **Entidades**: `categories`, `subscriptions` y `payments`, cada una con `user_id` (borrado en cascada al eliminar la cuenta). Importes `numeric(10,2)` en la BD y céntimos enteros en el dominio; solo EUR.
- **Migraciones**: 7 archivos SQL versionados en [supabase/migrations/](supabase/migrations/); los tipos de TypeScript se generan desde el esquema y la CI falla si no están al día.
- **RLS**: activado y forzado en las tres tablas, una política por operación solo para `authenticated`; `anon` sin privilegios; privilegios de `INSERT`/`UPDATE` por columnas.
- **Integridad**: claves foráneas compuestas `(id, user_id)` que impiden mezclar datos de usuarios distintos; checks de importes, fechas y calendario de facturación (día ancla).
- **Prevención de duplicados**: `unique (subscription_id, billing_period)` (un pago por renovación) y bloqueo `for update` en la función de registro.
- **Conservación del historial**: los pagos no se editan ni se borran (`authenticated` solo tiene `SELECT` en `payments`); una suscripción con pagos solo se cancela; una categoría en uso no se borra. Un trigger impide mover la próxima renovación a un periodo ya pagado o la fecha de inicio después de los pagos.

Modelo y decisiones D1–D19 en [docs/ARCHITECTURE.md §3 y §9](docs/ARCHITECTURE.md#3-modelo-de-datos).

## Seguridad

Resumen; ningún sistema se declara invulnerable y los riesgos residuales están documentados en [docs/SECURITY_REVIEW.md](docs/SECURITY_REVIEW.md) (§10).

- Aislamiento por RLS, comprobado con usuarios reales y un cliente anónimo (lectura, escritura, recuentos, GraphQL e IDs ajenos en la interfaz).
- Identidad verificada en el servidor con `getUser()` en el proxy, el layout, cada página privada y cada Server Action; destinos de redirección en lista blanca; contenido privado con `Cache-Control: private, no-store`.
- Sin `service_role` en la aplicación, los tests, el seed ni la CI; solo la clave publicable. Secretos fuera del repositorio (solo se versionan las plantillas `.env.example` y `.env.test.example`); Gitleaks sobre todo el historial sin hallazgos reales.
- Cabeceras CSP, `X-Frame-Options`, `nosniff`, `Referrer-Policy` y `Permissions-Policy`, sin `X-Powered-By`; HSTS de Vercel. `npm audit`: 0 vulnerabilidades.
- Modo demo (etapa 12): cada visitante es un usuario anónimo propio aislado por la misma RLS; la carga de datos solo actúa sobre su cuenta anónima y la limpieza a las 24 h no la puede ejecutar ningún rol de la API ([SECURITY_REVIEW §12](docs/SECURITY_REVIEW.md#12-modo-demo-con-usuarios-anónimos-etapa-12-adr-15)).
- Riesgos residuales aceptados: cookie de sesión sin `HttpOnly` (la necesita el cliente de navegador de `@supabase/ssr`), `'unsafe-inline'` en la CSP, posible enumeración por tiempo de respuesta en el registro, acciones de GitHub fijadas por etiqueta (QA-011).

## Testing

Pirámide de pruebas definida en [docs/TESTING_GUIDELINES.md](docs/TESTING_GUIDELINES.md); auditoría integral y estado final en [docs/QA_REPORT.md](docs/QA_REPORT.md). Las pruebas con base de datos se ejecutan **solo** contra un Supabase local aislado (Docker), nunca contra producción.

| Tipo | Herramienta | Último resultado registrado | Dónde y cuándo |
|---|---|---|---|
| Unitarias (dominio, esquemas, utilidades) | Vitest | 1676 passed | Local, Testing, 05/12/2026 (etapa 10, tarea 10.1, iteración 2) y 07/12/2026 (tarea 10.2, iteración 3) |
| Cobertura | `@vitest/coverage-v8` | Umbral del 90 % de líneas global y por separado en `src/lib/domain/`; 100 % de líneas | Local, Testing, 05/12/2026 |
| Integración (RLS, concurrencia, paridad TS/SQL) | Vitest + Supabase local | 404 passed | Local, Testing, 05/12/2026 |
| Base de datos | pgTAP | 133 PASS | Local, Testing, 05/12/2026 |
| E2E (Chromium) | Playwright | 188/188 | Local, Testing, 05/12/2026; CI run 47570708918 sobre `c9e40e7` (05/12) y run 47914492362 sobre `f8c8e94` (07/12) |
| Modo dev sin errores ni avisos de Next.js | Playwright | 9/9 | Local, Testing, 05/12/2026; también en el job `e2e` de la CI |
| CI completa (`quality`, `integration`, `e2e`) | GitHub Actions | success | Run 47923917714 (PR #38, `c0e676e`, 07/12/2026), contenido idéntico al de `main` = `12a8f43` |
| Smoke de producción (no destructiva) | Playwright | 17 passed con la cuenta demo; sin ella, 7 passed y 10 skipped (suite actual de 17 tests, ampliada por Testing en la etapa 11) | Producción (`12a8f43`), etapa 11: con la cuenta demo, en la terminal del usuario; sin ella, Testing (tarea 11.2) |
| Accesibilidad y buenas prácticas | Lighthouse 13.7.0 | 100/100 en `/login`, `/dashboard`, `/subscriptions` y `/payments` | Build de producción local, Testing, 05/12/2026 (etapa 9) |
| Seguridad | `npm audit`, Gitleaks | 0 vulnerabilidades; solo un falso positivo conocido (contraseña ficticia de un test) | Local, Testing, 05–07/12/2026 |

Origen de cada cifra: [docs/DEVELOPMENT_LOG.md](docs/DEVELOPMENT_LOG.md) (entradas de las etapas 9 y 10) y los informes de [docs/test-reports/](docs/test-reports/).

## Instalación local

Requisitos: Node.js 24.x, npm y Docker (Docker Desktop en Windows/macOS) para el Supabase local.

```bash
git clone https://github.com/nicolasmcoluccio/SubscriptionHub.git
cd SubscriptionHub
npm ci                            # dependencias, incluida la CLI de Supabase
npx supabase start                # Supabase local: Postgres, Auth, API, Studio y Mailpit
npx supabase db reset             # aplica las 8 migraciones y el seed de desarrollo
npx supabase status -o env        # muestra API_URL y PUBLISHABLE_KEY del Supabase local
cp .env.example .env.local        # NEXT_PUBLIC_SUPABASE_URL=API_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=PUBLISHABLE_KEY
npm run dev                       # http://localhost:3000
```

- El seed crea dos cuentas **ficticias y solo locales** con datos de ejemplo; sus datos y los recorridos manuales por funcionalidad están en [docs/LOCAL_DEVELOPMENT.md](docs/LOCAL_DEVELOPMENT.md).
- Los correos de confirmación y recuperación del Supabase local llegan a Mailpit (http://127.0.0.1:54324); Studio en http://127.0.0.1:54323.
- Nunca uses credenciales de producción en `.env.local`; la aplicación no necesita (ni admite) la clave `service_role`.
- Build de producción en local: `npm run build && npm run start`.

## Ejecución de pruebas

```bash
npm run lint && npm run typecheck && npm run format:check
npm run test                      # unitarias (sin red ni credenciales)
npm run test:coverage             # con umbrales de cobertura
npm run build

# Con Supabase local (nunca contra producción):
cp .env.test.example .env.test.local   # API_URL y PUBLISHABLE_KEY de `npx supabase status -o env`
npm run test:integration          # RLS, integridad, concurrencia
npm run test:db                   # pgTAP
npx playwright install chromium   # la primera vez
npm run test:e2e                  # E2E contra el build de producción
npm run test:dev                  # next dev sin errores ni avisos de Next.js

# Contra la URL pública, solo lectura (variables definidas solo en la terminal):
SMOKE_BASE_URL=https://subscriptionhub-app.vercel.app npm run test:smoke
```

- Una guardia (`tests/helpers/test-env.ts`) aborta las pruebas con base de datos si el destino no es un Supabase de pruebas identificado; `.env.test.local` nunca se versiona.
- **Capturas de producción**: `npm run screenshots:production` con `SMOKE_BASE_URL`, `SMOKE_DEMO_EMAIL` y `SMOKE_DEMO_PASSWORD` definidas solo en la terminal. Inicia sesión con la cuenta demo, recorre las pantallas y abre el diálogo «Registrar pago» sin enviarlo; no escribe datos. No forma parte de `test:e2e`, `test:smoke` ni la CI. En PowerShell, la contraseña se puede pedir sin mostrarla: `$p = Read-Host -AsSecureString` y `$env:SMOKE_DEMO_PASSWORD = [Net.NetworkCredential]::new('', $p).Password`; al terminar, `Remove-Item Env:SMOKE_DEMO_PASSWORD`.
- Scripts, entornos y reglas de limpieza de cuentas de prueba: [docs/LOCAL_DEVELOPMENT.md](docs/LOCAL_DEVELOPMENT.md) y [docs/TESTING_GUIDELINES.md](docs/TESTING_GUIDELINES.md).

## Estrategia Git

| Rama | Uso |
|---|---|
| `main` | Solo código estable y aprobado; es la rama que despliega Vercel. Se integra desde `develop` solo con autorización explícita del usuario |
| `develop` | Integración del desarrollo |
| `feature/<NN>-<slug>` | Una rama por etapa o funcionalidad, creada desde `develop` |
| `fix/<slug>` | Correcciones independientes, creadas desde `develop` |

- Commits en formato Conventional Commits (`feat:`, `fix:`, `test:`, `docs:`, `chore:`), uno por tarea aprobada.
- Integración en `develop` solo tras `PASS` de Testing y los Quality Gates, mediante PR ligado a una issue, con la CI en verde y merge commit. Sin force push ni reescritura de historial.
- Los subagentes no crean ramas ni hacen commits: lo gestiona el Orchestrator ([CLAUDE.md](CLAUDE.md), «Estrategia de ramas»).

## Documentación

| Documento | Contenido |
|---|---|
| [docs/PROJECT_SUMMARY.md](docs/PROJECT_SUMMARY.md) | Resumen del proyecto, alcance y decisiones |
| [docs/DELIVERY.md](docs/DELIVERY.md) | Ficha de entrega |
| [docs/INTERVIEW_GUIDE.md](docs/INTERVIEW_GUIDE.md) | Guía para la entrevista técnica |
| [docs/REQUIREMENTS.md](docs/REQUIREMENTS.md) | Requisitos funcionales, reglas de negocio y no funcionales |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Arquitectura, modelo de datos, seguridad y CI/CD |
| [docs/ARCHITECTURAL_DECISIONS.md](docs/ARCHITECTURAL_DECISIONS.md) | Registro de decisiones de arquitectura |
| [docs/DESIGN_SYSTEM.md](docs/DESIGN_SYSTEM.md) · [docs/UX_AUDIT.md](docs/UX_AUDIT.md) | Sistema de diseño y auditoría de UX |
| [docs/LOCAL_DEVELOPMENT.md](docs/LOCAL_DEVELOPMENT.md) | Desarrollo local, scripts y pruebas manuales |
| **Agentes** | |
| [CLAUDE.md](CLAUDE.md) · [.claude/agents/develop.md](.claude/agents/develop.md) · [.claude/agents/testing.md](.claude/agents/testing.md) | Definiciones del Orchestrator y de los subagentes |
| [docs/AGENT_WORKFLOW.md](docs/AGENT_WORKFLOW.md) | Flujo entre agentes y plantillas |
| [docs/AGENT_EVIDENCE.md](docs/AGENT_EVIDENCE.md) | Casos reales de FAIL → corrección → PASS |
| [docs/DEVELOPMENT_LOG.md](docs/DEVELOPMENT_LOG.md) · [docs/ROADMAP.md](docs/ROADMAP.md) | Registro de ejecuciones reales y etapas |
| **Calidad** | |
| [docs/TESTING_GUIDELINES.md](docs/TESTING_GUIDELINES.md) | Directrices de pruebas |
| [docs/QA_REPORT.md](docs/QA_REPORT.md) · [docs/SECURITY_REVIEW.md](docs/SECURITY_REVIEW.md) · [docs/REQUIREMENTS_TRACEABILITY.md](docs/REQUIREMENTS_TRACEABILITY.md) | Auditoría, seguridad y trazabilidad |
| [docs/test-reports/](docs/test-reports/) | Informes de cada revisión de Testing |
| **Producción** | |
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) · [docs/PRODUCTION_CHECKLIST.md](docs/PRODUCTION_CHECKLIST.md) · [CHANGELOG.md](CHANGELOG.md) | Despliegue, verificación de producción y cambios |

## Limitaciones conocidas

- **Correo de Auth en producción**: el registro con confirmación y la recuperación de contraseña por correo no funcionan (plan Free sin SMTP propio: no se pueden aplicar las plantillas y el correo por defecto solo llega al equipo). Solución futura sin cambios de código: SMTP propio y plantillas ([DEPLOYMENT §5.3](docs/DEPLOYMENT.md#53-limitación-conocida-correo-de-auth-en-producción)). En local ambos flujos funcionan y están probados.
- **Planes gratuitos**: Supabase Free pausa el proyecto tras unos 7 días de inactividad (se reanuda desde el panel); Vercel Hobby, una región y uso no comercial ([DEPLOYMENT §13](docs/DEPLOYMENT.md#13-limitaciones-de-los-planes-gratuitos)).
- **Navegadores**: las pruebas automatizadas usan solo Chromium; Firefox, Safari y algunas comprobaciones manuales en producción (tema, responsive, alta y pago con una cuenta propia) siguen pendientes ([PRODUCTION_CHECKLIST](docs/PRODUCTION_CHECKLIST.md)).
- **Diferidos con justificación**: rendimiento móvil de `/dashboard` y `/payments` en Lighthouse (QA-013) y acciones de GitHub fijadas por etiqueta (QA-011) ([QA_REPORT](docs/QA_REPORT.md)).
- **Por diseño en el MVP**: los pagos no se editan, anulan ni eliminan; varias renovaciones atrasadas se registran una a una; sin multimoneda, notificaciones ni importación.
- **Issue abierta #34** (menor): la comparación de versiones en `src/features/subscriptions/latest.ts` usa precisión de milisegundos.

## Autor

**Nicolas Coluccio** — GitHub [@nicolasmcoluccio](https://github.com/nicolasmcoluccio).
