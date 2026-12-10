# Roadmap — SubscriptionHub

Cada etapa se completa con el ciclo Develop → Testing de [AGENT_WORKFLOW.md](AGENT_WORKFLOW.md). Una etapa se cierra solo cuando todas sus tareas tienen `PASS` y se cumplen sus criterios de aceptación. Las comprobaciones de cada etapa están en [TESTING_GUIDELINES.md §2](TESTING_GUIDELINES.md).

**Ramas** (estrategia completa en [CLAUDE.md](../CLAUDE.md), «Estrategia de ramas»): a partir de la etapa 1, cada etapa se desarrolla en su propia rama `feature/<NN>-<slug>`, creada desde `develop` por el Orchestrator; las correcciones independientes usan `fix/<slug>`. Develop y Testing trabajan en esa misma rama. Tras `PASS` en todas las tareas y superar los Quality Gates ([TESTING_GUIDELINES.md §2.2](TESTING_GUIDELINES.md)), el Orchestrator integra la rama en `develop` mediante un PR de GitHub ligado a su issue, con la CI en verde (las etapas 1 y 2 se integraron antes con `git merge --no-ff` local y PR respectivamente). La integración de `develop` en `main` solo se hace con autorización explícita del usuario (prevista antes de la publicación, etapa 10). Sin force push y sin secretos ni `.env.local` versionados.

| # | Etapa | Estado |
|---|---|---|
| 0 | Configuración multiagente | Completada |
| 1 | Inicialización técnica | Completada |
| 2 | Base de datos y seguridad | Completada |
| 3 | Autenticación | Completada |
| 4 | Categorías | Completada |
| 5 | Suscripciones | Completada |
| 6 | Pagos | Completada |
| 7 | Dashboard | Completada |
| 8 | Experiencia de usuario | Completada |
| 9 | QA y seguridad | Completada |
| 10 | Publicación | Completada |
| 11 | Entrega | Completada (preparada para entregar; formulario pendiente del usuario) |
| 12 | Modo demo (portafolio) | Completada en `develop` (publicación en producción pendiente) |

---

## Etapa 0 — Configuración multiagente

**Objetivo**: definir agentes, requisitos, arquitectura, pruebas y plan sin escribir código.

Entregables: `CLAUDE.md`, `.claude/agents/develop.md`, `.claude/agents/testing.md`, `docs/{REQUIREMENTS,ARCHITECTURE,TESTING_GUIDELINES,ROADMAP,AGENT_WORKFLOW,DEVELOPMENT_LOG}.md`, `README.md`, `.gitignore`, `.env.example`.

Criterios de aceptación:
- [x] Existen los 12 archivos.
- [x] `CLAUDE.md` define al Orchestrator, el ciclo PASS/FAIL, el límite de 5 iteraciones y el reporte de bloqueo.
- [x] Develop y Testing son subagentes nativos con frontmatter válido; Develop está obligado a cumplir `TESTING_GUIDELINES.md`; Testing solo puede modificar tests y documentación de pruebas.
- [x] Requisitos funcionales, no funcionales y reglas de negocio definidos y numerados.
- [x] Modelo de datos, RLS y arquitectura modular definidos.
- [x] Pruebas obligatorias y criterios de aceptación por etapa definidos.
- [x] `.gitignore` excluye secretos; `.env.example` sin valores reales.
- [x] No hay código de aplicación ni Next.js inicializado.
- [x] Revisión documental de Testing con veredicto `PASS` registrada en `DEVELOPMENT_LOG.md`.

## Etapa 1 — Inicialización técnica

**Objetivo**: proyecto Next.js funcional con todas las herramientas configuradas.

**Rama**: `feature/01-project-setup` (desde `develop`; se integra en `develop` mediante PR con CI en verde tras PASS y Quality Gates).

Tareas: crear app Next.js (App Router, TypeScript strict, Tailwind, ESLint, `src/`); inicializar shadcn/ui; instalar Lucide, Recharts, Zod, `@supabase/ssr`, `@supabase/supabase-js`, `next-themes`; configurar Vitest (con `@vitest/coverage-v8`, umbral 90 % de líneas en `src/lib/domain/`) y Playwright; configurar Prettier; scripts `dev`, `build`, `start`, `lint`, `typecheck`, `format`, `format:check`, `test`, `test:coverage`, `test:integration`, `test:e2e` (ARCHITECTURE §8); `ci.yml`; estructura de carpetas de ARCHITECTURE §2; página inicial placeholder en español.

Criterios de aceptación:
- [x] `npm run lint`, `typecheck`, `format:check`, `test`, `build` pasan.
- [x] Un test unitario smoke y un E2E smoke pasan.
- [x] `tsconfig` con `strict: true`; `<html lang="es">`.
- [x] Workflow de CI válido con lint, typecheck, format:check, test, test:coverage, build y E2E smoke sin BD en cada push/PR; integración (y E2E con BD, cuando existan) condicionados a la existencia de los secretos del entorno Supabase de pruebas (ARCHITECTURE §8, RNF-06). _CI verificada en GitHub: run 46738746775 en `develop` en verde._
- [x] Existen los scripts `test:coverage` y `test:integration` (ARCHITECTURE §8), y `start`, `format` y `format:check` (Prettier).
- [x] Sin secretos versionados.

## Etapa 2 — Base de datos y seguridad

**Objetivo**: Supabase local, esquema, RLS, tipos y clientes Supabase, seed e integración en CI (RNF-02, RNF-06, RN-05, RN-09, RN-11, RN-12, RN-13; decisiones D1–D15 en ARCHITECTURE §9.6).

**Rama**: `feature/02-database-security` (desde `develop`; se integra en `develop` mediante PR con CI en verde tras PASS y Quality Gates).

Tareas: Supabase CLI como `devDependency` y `supabase/config.jsonc` (ARCHITECTURE §9.1); migración con enums, tablas, índices, checks, FK compuestas, trigger `updated_at`, privilegios y políticas RLS (ARCHITECTURE §3); tipos generados `database.ts` (`npm run db:types`) y clientes Supabase servidor/navegador tipados; seed reproducible solo local; guardia con identificación explícita del entorno de pruebas; tests de integración (integridad y seguridad) y pgTAP; CI con integración obligatoria sobre Supabase local; documentación.

Criterios de aceptación:
- [x] Supabase CLI como `devDependency`; `supabase/` inicializado y versionado sin secretos; `npx supabase start` arranca el entorno local.
- [x] `npx supabase db reset` aplica las migraciones desde cero y el seed sin errores.
- [x] Las 3 tablas con columnas, tipos, PK/FK, CHECK, NOT NULL, UNIQUE e índices según D1–D10.
- [x] RLS (y FORCE RLS) activado en las 3 tablas con políticas para las 4 operaciones; `anon` sin privilegios; sin `SECURITY DEFINER`.
- [x] Una categoría en uso y una suscripción con pagos no se pueden eliminar; borrar una cuenta borra todos sus datos (D2, D3).
- [x] Tipos generados desde el esquema real, versionados y al día; clientes tipados.
- [x] Seed reproducible con dos usuarios ficticios (D13).
- [x] Tests de integración y de restricciones (TESTING_GUIDELINES §3) pasan con `npm run test:integration` contra el Supabase local; `npm run test:db` pasa.
- [x] La guardia impide ejecutar pruebas contra producción y exige un destino identificado como de pruebas.
- [x] CI con el job `integration` obligatorio (no omitible) sobre Supabase local, sin claves en los logs. _CI verificada en GitHub: run 46868231879 (PR #4) con `integration` en verde: 34 pgTAP y 133 tests de integración._
- [x] No se usa `service_role` en ninguna parte.

## Etapa 3 — Autenticación

**Objetivo**: registro, login, logout y protección de rutas (RF-01).

**Rama**: `feature/03-authentication` (desde `develop`; se integra en `develop` mediante PR con CI en verde tras PASS y Quality Gates).

Criterios de aceptación:
- [x] Registro, login y logout funcionan con mensajes en español.
- [x] Rutas protegidas redirigen a `/login` sin sesión; `/login` y `/register` redirigen a `/dashboard` con sesión.
- [x] La sesión persiste al recargar.
- [x] Esquemas de auth validados con Zod y testeados.
- [x] E2E de autenticación pasa.

## Etapa 4 — Categorías

**Objetivo**: gestión completa de categorías (RF-02, RN-11, RN-12, D2, D16) con un patrón reutilizable para suscripciones y pagos (ARCHITECTURE §10).

**Rama**: `feature/04-categories` (desde `develop`; se integra en `develop` mediante PR con CI en verde tras PASS y Quality Gates). Issue de GitHub: #11.

Tareas (4.1 — Gestión de categorías): módulo `src/features/categories/` (colores, predeterminadas, esquemas, errores, búsqueda/orden, consultas, Server Actions y componentes); diálogos y confirmación compartidos; migración de categorías predeterminadas (trigger en `auth.users`, D16) y seed coherente; tests unitarios, de integración, pgTAP, E2E y del modo dev; documentación.

Criterios de aceptación:
- [x] Listado en `/categories` (privada) con solo las categorías propias, nombre, color, número de suscripciones vinculadas (una sola consulta, sin N+1) y acciones; orden alfabético; contador; estados de carga, vacío, error y sin resultados.
- [x] Buscador por nombre accesible, reflejado en la URL (`?q=`).
- [x] Crear y editar en diálogos con nombre y color; validación en cliente y servidor (Zod); mensajes de éxito y error en español; el listado se actualiza sin recargar; sin envíos duplicados; se conservan los datos ante errores.
- [x] Selector de color con la paleta de 9 colores con nombre (RF-02.6), color personalizado hexadecimal y vista previa; hex inválidos y el gris reservado rechazados en servidor.
- [x] Nombre único por usuario (sin distinguir mayúsculas) con error claro, también ante peticiones simultáneas (la BD es la última barrera); se puede conservar el nombre propio o cambiar solo sus mayúsculas.
- [x] Una categoría en uso no se puede eliminar: la interfaz lo impide con un mensaje claro (reasignar antes sus suscripciones, p. ej. a "Sin categoría") y la BD lo rechaza (`23503`, D2) con el mismo mensaje si se vincula entre la comprobación y el borrado. Una categoría sin suscripciones se elimina con confirmación.
- [x] 10 categorías predeterminadas por cuenta nueva, propias, editables y eliminables, sin duplicados (también ante reejecuciones o concurrencia) y nunca recreadas tras eliminarlas (D16).
- [x] Seguridad: identidad verificada en todas las operaciones; sin acceso a categorías ajenas manipulando ids; `user_id` no modificable; nada sin sesión; RLS sin debilitar; sin claves administrativas en el frontend.
- [x] Responsive (375 px), accesible (teclado, etiquetas, foco en diálogos) y en español.
- [x] Tests unitarios (con cobertura ≥ 90 % de los módulos puros de categorías), de integración, pgTAP, E2E y `test:dev` en verde; `db reset` desde cero, `db lint` y tipos al día.

## Etapa 5 — Suscripciones

**Objetivo**: CRUD, estados, periodicidades, búsqueda y filtros (RF-03, RF-06, RN-01, RN-04, RN-05, RN-06, RN-07, RN-08, RN-09, RN-13).

**Rama**: `feature/05-subscriptions` (desde `develop`; se integra en `develop` mediante PR con CI en verde tras PASS y Quality Gates). Issue de GitHub: #20.

Criterios de aceptación:
- [x] Privilegios de columna en `subscriptions` (patrón de ARCHITECTURE §10.6, issue #12): `authenticated` solo puede insertar y actualizar las columnas que la app necesita; `id`, `user_id` (en UPDATE), `created_at` y `updated_at` protegidos en la BD, con pgTAP y tests de integración.
- [x] CRUD completo con validación en cliente y servidor; importes en EUR (RN-13) convertidos a céntimos enteros en el dominio (RN-04).
- [x] Cambio de estado con `cancelled_at` coherente.
- [x] `billing_anchor_day` y `next_billing_date` calculados por el dominio desde la fecha de inicio al crear y editar (y al reactivar), coherentes con las checks de BD (RN-05, RN-06, D5).
- [x] Una suscripción con pagos no se puede eliminar: mensaje claro que ofrece cancelarla o eliminar antes sus pagos (RF-03.5, D3).
- [x] Descripción y sitio web opcionales validados con Zod (D6).
- [x] Próxima renovación correcta en listado y detalle, con "hoy" en `Europe/Madrid` (RN-08); "—" para `paused` y `cancelled` (RN-07).
- [x] Búsqueda, filtros combinables y orden, reflejados en la URL.
- [x] Tests unitarios de dominio (`billing.ts`, `money.ts`, `dates.ts`) con cobertura ≥ 90 % según `npm run test:coverage`.
- [x] E2E de CRUD, estados y filtros pasan.

Decisiones de la etapa (detalle en ARCHITECTURE §11): «Sin categoría» es una opción explícita del selector obligatorio; la próxima renovación es posterior al inicio y está en el calendario de la periodicidad; el listado no avanza las fechas vencidas (indicadores Vencida/Hoy/Próxima/Futura); todo cambio de estado, también desde la edición, pide confirmación. Detalle `/subscriptions/[id]` sin historial de pagos (etapa 6).

## Etapa 6 — Pagos

**Objetivo**: registro manual e historial (RF-04, RN-10).

**Rama**: `feature/06-payments` (desde `develop`; se integra en `develop` mediante PR con CI en verde tras PASS y Quality Gates). Issue de GitHub: #22. Hallazgos menores #23 (avisos de `notFound()` en `next dev`) y #24 (paginación de `fetchAllRows` ante escrituras concurrentes) resueltos en `fix/dev-notfound-and-pagination`.

Criterios de aceptación:
- [x] Privilegios mínimos en `payments` (sustituye al patrón de columnas de la issue #12, D17/D18): `authenticated` solo tiene `SELECT`; la única escritura es la función `public.register_subscription_payment` (`SECURITY DEFINER`, `search_path` vacío, `EXECUTE` solo para `authenticated`), con pgTAP y tests de integración.
- [x] Registrar pago (desde la suscripción activa y desde `/payments`) con importe por defecto de la suscripción, editable, y la renovación pendiente (`billing_period`); confirmación previa con la nueva renovación; fecha futura o anterior al inicio rechazada; un segundo pago de la misma renovación se rechaza con un mensaje claro (D7).
- [x] Inserción del pago y avance de `next_billing_date` en una única transacción (un periodo por pago, desde el periodo abonado y con el ancla); rollback, concurrencia y paridad TS/SQL probados.
- [x] Historial por suscripción y global con buscador, filtros (suscripción, categoría, fechas, mes y año) y orden en la URL; resumen de gasto real sobre todos los pagos.
- [x] Sin edición ni eliminación de pagos en el MVP (D18, sustituye a «Eliminar pago con confirmación»); garantizado en la BD.
- [x] Tests unitarios, de integración, pgTAP, E2E y `test:dev` pasan.

## Etapa 7 — Dashboard

**Objetivo**: métricas, próximas renovaciones y gráfico (RF-05, RN-01, RN-02, RN-03, RN-04, RN-07, RN-08).

**Rama**: `feature/07-dashboard` (desde `develop`; se integra en `develop` mediante PR con CI en verde tras PASS y Quality Gates).

Criterios de aceptación:
- [x] Gasto mensual y anual correctos según RN-01–RN-04 (verificado con datos conocidos en E2E; p. ej. tres suscripciones de 10,00 € trimestral → 120,00 €/año y 10,00 €/mes).
- [x] Cobertura de dominio ≥ 90 % según `npm run test:coverage`.
- [x] Contadores por estado y total pagado del mes.
- [x] Próximas renovaciones (de 0 a 30 días, ambos incluidos, con "hoy" en `Europe/Madrid`; solo activas; ordenadas).
- [x] Gráfico por categoría con colores de categoría y "Sin categoría".
- [x] Estado vacío con llamada a la acción.
- [x] Indicadores complementarios (pagado este año, vencidas, importe de próximas renovaciones a 30 días), evolución de pagos reales 6/12 meses, vencidas con «Registrar pago», distribución por estado, últimos 5 pagos y acciones rápidas; dashboard revalidado tras cada operación de suscripciones, pagos y categorías.

## Etapa 8 — Experiencia de usuario

**Objetivo**: pulido de UX (RF-07, RNF-03).

**Rama**: `feature/08-user-experience` (desde `develop`; se integra en `develop` mediante PR con CI en verde tras PASS y Quality Gates).

Criterios de aceptación:
- [x] Responsive sin desbordamiento horizontal a 375 px en todas las pantallas.
- [x] Tema claro/oscuro/sistema persistente y legible en todas las pantallas.
- [x] Estados de carga, errores y toasts en todas las mutaciones.
- [x] Navegación por teclado y labels en todos los formularios.
- [x] E2E de responsive y tema pasan.
- [x] Identidad visual propia (tokens índigo/slate con contraste AA, logotipo y favicon SVG), selector de tema, notificaciones (Sonner) tras operaciones reales, error de red recuperable en diálogos, páginas 404/error/global-error, accesibilidad automatizada con axe en ambos temas y responsive de 320 a 1920 px; auditoría en `docs/UX_AUDIT.md` y sistema de diseño en `docs/DESIGN_SYSTEM.md`.

## Etapa 9 — QA y seguridad

**Objetivo**: verificación integral antes de publicar.

**Rama**: `feature/09-quality-security-audit` (desde `develop`; se integra en `develop` mediante PR con CI en verde tras PASS y Quality Gates).

Criterios de aceptación:
- [x] Suite completa (`test`, `test:integration`, `test:e2e`) en verde; cobertura de dominio ≥ 90 % según `npm run test:coverage`.
- [x] `npm audit --omit=dev` sin vulnerabilidades altas o críticas.
- [x] Sin secretos en el repositorio ni en el historial de git.
- [x] Revisión de RLS y Server Actions sin hallazgos bloqueantes o mayores.
- [x] CI en verde en GitHub.
- [x] Auditoría inicial independiente de Testing (`docs/QA_REPORT.md`, `docs/SECURITY_REVIEW.md`, `docs/REQUIREMENTS_TRACEABILITY.md`): 14 hallazgos; HIGH y MEDIUM corregidos y verificados (QA-001 a QA-004, QA-014), QA-011 y QA-013 DEFERRED con justificación; cabeceras de seguridad, integridad de renovaciones en la BD (trigger), Gitleaks sobre todo el historial y Lighthouse; versión candidata `1.0.0-rc.1`.

## Etapa 10 — Publicación

**Objetivo**: producción pública (RNF-07, RNF-08). Requiere autorización del usuario para acciones en GitHub, Supabase y Vercel.

**Rama**: `feature/10-production-deployment` (desde `develop`; se integra en `develop` mediante PR con CI en verde tras PASS y Quality Gates). Antes de desplegar, la integración de `develop` en `main` (rama de producción) se hace solo con autorización explícita del usuario.

**Estado**: criterios cumplidos (2026-12-07). Producción publicada en https://subscriptionhub-app.vercel.app; documentación de producción y versión 1.0.0 en PASS de Testing (tarea 10.2, iteración 3), integradas en `main` con autorización del usuario (PR #38, `main` = `12a8f43`) y publicadas con el tag `v1.0.0`. Limitación conocida: correo de Auth sin SMTP propio (DEPLOYMENT §5.3).

Criterios de aceptación:
- [x] Repositorio en GitHub con código y archivos de agentes, sin secretos.
- [x] Proyecto Supabase de producción con migraciones aplicadas.
- [x] Despliegue en Vercel con variables de entorno configuradas; URL pública accesible sin login de Vercel.
- [x] Smoke E2E contra producción pasa; URLs de redirección de Auth configuradas.

## Etapa 11 — Entrega

**Objetivo**: documentación final para la entrevista.

**Rama**: `feature/11-final-delivery` (desde `develop`; se integra en `develop` mediante PR con CI en verde tras PASS y Quality Gates).

**Estado**: criterios cumplidos (2026-12-07). Tarea 11.1 (documentación de entrega y capturas reales, Develop) y tarea 11.2 (auditoría de requisitos y verificación final, Testing) en `PASS` (revisión final, iteración 3). Proyecto **técnicamente preparado para entregar**; el formulario de entrega de Speed Paradigm **no se ha enviado**: lo envía el usuario. La integración de `develop` en `main` requiere su autorización explícita. Hallazgo M3 (marcador de fecha en inglés en una captura) aceptado como cosmético.

Criterios de aceptación:
- [x] README con descripción, URL de producción, stack, instalación local, variables, scripts, pruebas y arquitectura multiagente.
- [x] `DEVELOPMENT_LOG.md` completo con todas las ejecuciones reales e informes en `docs/test-reports/`.
- [x] `ROADMAP.md` con todas las etapas cerradas.
- [x] Comprobaciones finales en verde.

## Etapa 12 — Modo demo (portafolio)

**Objetivo**: que cualquier visitante pruebe la aplicación en un clic, sin registrarse, con datos de ejemplo propios y aislados. Petición del usuario posterior a la entrega (issue #45).

**Rama**: `feature/12-demo-mode` (desde `develop`; se integra en `develop` mediante PR con CI en verde tras PASS y Quality Gates). La publicación en producción (integrar en `main`, activar los usuarios anónimos y aplicar la migración en el Supabase de producción) requiere autorización explícita del usuario y se hará después de la evaluación de Speed Paradigm.

**Estado**: criterios cumplidos (2026-12-10). Testing `PASS` (iteración 4; las iteraciones 3 y 4 corrigieron un test intermitente de contraste detectado por la CI del PR #46). Riesgo conocido aceptado: el límite de tasa de usuarios anónimos se cuenta contra la IP de Vercel (DEPLOYMENT §15, SECURITY_REVIEW §12); antes de publicar, decidir entre mantenerlo, crear la sesión desde el cliente o activar CAPTCHA. **No publicado en producción**: requiere autorización del usuario (migración, configuración de Auth e integración en `main`).

Criterios de aceptación:
- [x] Botón «Probar demo» en el login: crea una sesión anónima de Supabase (`signInAnonymously`) y lleva al dashboard con datos de ejemplo (categorías, suscripciones en distintos estados y ciclos, pagos) con fechas relativas al día actual.
- [x] La carga de datos de ejemplo solo funciona para usuarios anónimos, es idempotente y no puede afectar a otros usuarios; cada usuario demo ve solo sus datos (RLS existente).
- [x] Aviso visible de modo demo en la aplicación (datos temporales, se eliminan a las 24 h).
- [x] Limpieza automática programada de los usuarios anónimos con más de 24 h (y sus datos, en cascada); no afecta a usuarios registrados; no ejecutable por `anon` ni `authenticated`.
- [x] Sin `service_role`; límite de tasa de creación de usuarios anónimos configurado.
- [x] Pruebas: unitarias, integración (aislamiento, idempotencia, rechazo a no anónimos, limpieza), pgTAP (funciones y privilegios) y E2E del flujo demo.
- [x] Documentación: README, ARCHITECTURE, DEPLOYMENT (pasos para producción), SECURITY_REVIEW y decisión de arquitectura.
- [x] Quality Gates completos en verde.
