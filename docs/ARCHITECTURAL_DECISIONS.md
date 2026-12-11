# Decisiones de arquitectura — SubscriptionHub

Registro de las decisiones reales del proyecto, en formato breve. Solo se citan alternativas cuando están documentadas en el repositorio; la justificación completa está en la fuente indicada en cada decisión (sobre todo [ARCHITECTURE.md](ARCHITECTURE.md), cuyas decisiones de modelo de datos se numeran D1–D18 en §9.6).

| ID | Decisión | Fuente |
|---|---|---|
| ADR-01 | Monolito Next.js (App Router) sin API REST propia | ARCHITECTURE §1 |
| ADR-02 | Supabase (PostgreSQL + Auth) con `supabase-js`, sin ORM | ARCHITECTURE §1, §9 |
| ADR-03 | Módulos por funcionalidad y lógica de dominio pura | ARCHITECTURE §2, RNF-09 |
| ADR-04 | Supabase Auth con cookies y `getUser()` en el servidor | ARCHITECTURE §4 |
| ADR-05 | Seguridad de datos en la BD: RLS forzado, privilegios mínimos y sin `service_role` | ARCHITECTURE §3, D9 |
| ADR-06 | Dinero en `numeric(10,2)` y céntimos enteros, agregando costes anuales | RN-01 a RN-04, D4 |
| ADR-07 | Próxima renovación almacenada con día ancla, sin avance automático | RN-05, RN-06, D5 |
| ADR-08 | Registro de pagos con una función atómica `SECURITY DEFINER` | D17, ARCHITECTURE §12.3 |
| ADR-09 | Prevención de pagos duplicados en varias capas | D7, ARCHITECTURE §12.4 |
| ADR-10 | Historial inmutable e integridad de la edición en la BD | D2, D3, D18, ARCHITECTURE §12.12 |
| ADR-11 | CSP sin nonce y Zod sin JIT | ARCHITECTURE §14.1 |
| ADR-12 | Separación de entornos: Supabase local para pruebas, producción aislada | D11, D15, ARCHITECTURE §7, DEPLOYMENT §3 |
| ADR-13 | Estrategia de ramas con integración por PR | CLAUDE.md |
| ADR-14 | Desarrollo con tres agentes de Claude Code | CLAUDE.md, AGENT_WORKFLOW |
| ADR-15 | Modo demo con usuarios anónimos de Supabase Auth y limpieza a las 24 h | ARCHITECTURE §15, D19, DEPLOYMENT §15 |

---

## ADR-01 — Monolito Next.js sin API REST propia

- **Contexto**: aplicación personal con tres entidades y lecturas/escrituras simples.
- **Problema**: cómo servir datos y mutaciones con la menor superficie posible.
- **Decisión**: Next.js 16 con App Router: lecturas en Server Components, mutaciones en Server Actions que devuelven `{ ok, data } | { ok: false, error }` y revalidan rutas; Route Handlers solo para `/auth/confirm` y `/auth/signout`; proxy (`src/proxy.ts`) para la sesión.
- **Justificación**: menos código y menos superficie de ataque que una API propia.
- **Consecuencias**: la validación de entrada vive en las Server Actions (Zod) y la autorización en la BD (RLS). Con Cache Components hubo que adaptar la sesión (`await connection()`) y declarar `instant = false` en las páginas privadas (issue #9).
- **Limitaciones**: sin API pública para otros clientes; cualquier cliente de la API de Supabase queda limitado por RLS, no por la aplicación (de ahí ADR-05 y ADR-10).

## ADR-02 — Supabase con `supabase-js`, sin ORM

- **Contexto**: se necesitaban PostgreSQL, autenticación y despliegue gratuito.
- **Decisión**: Supabase (plan Free en producción) con `@supabase/supabase-js` y `@supabase/ssr`; tipos de TypeScript generados desde el esquema (`npm run db:types`) y comprobados en la CI.
- **Alternativa documentada**: un ORM; se descartó porque `supabase-js` basta para 3 tablas y RLS aplica el aislamiento en la BD.
- **Consecuencias**: las reglas de integridad complejas se escriben en SQL (función, trigger, checks) y se prueban con pgTAP e integración; los listados largos necesitan paginación propia por el límite `max_rows` de PostgREST (1000 filas; `fetchAllRows` con *keyset*, ARCHITECTURE §12.5).
- **Limitaciones**: dependencia de un proveedor; el plan Free pausa el proyecto tras inactividad y su correo por defecto no permite plantillas (DEPLOYMENT §5.3, §13).

## ADR-03 — Módulos por funcionalidad y dominio puro

- **Decisión**: `src/features/<feature>/` con `actions`, `queries`, `schemas`, `errors`, `filters` y `components`; lógica de negocio en `src/lib/domain/` (dinero, fechas, renovaciones, pagos, dashboard) sin React, Next ni Supabase. Dependencias `app → features → lib`, con excepciones documentadas (ARCHITECTURE §2).
- **Justificación**: las reglas financieras y de fechas se prueban con Vitest sin red ni base de datos (RNF-09); umbral de cobertura del 90 % también solo para `src/lib/domain/`.
- **Consecuencias**: el patrón de la etapa 4 (categorías) se reutilizó en suscripciones y pagos sin capas genéricas adicionales.

## ADR-04 — Supabase Auth con cookies y verificación en el servidor

- **Decisión**: email y contraseña con confirmación de correo; sesión en cookies con `@supabase/ssr`; `getUser()` en el proxy, el layout privado, cada página privada y cada Server Action; logout por Route Handler `POST` con navegación completa.
- **Alternativas documentadas**: `getClaims()` (verifica la firma localmente) frente a `getUser()`, elegido porque detecta sesiones cerradas o revocadas; logout con Server Action frente a Route Handler, elegido para descartar el estado conservado por `<Activity>` (ARCHITECTURE §4.2, §4.4).
- **Consecuencias**: una petición a Auth por navegación; destinos `next` en lista blanca; respuesta neutra en el registro para no revelar cuentas (corregido tras un `FAIL` de Testing, [AGENT_EVIDENCE](AGENT_EVIDENCE.md) caso 1).
- **Limitaciones (riesgos aceptados, ARCHITECTURE §4.8)**: cookie sin `HttpOnly` (la necesita el cliente de navegador de `@supabase/ssr`), access token válido hasta caducar tras el logout, canal de tiempo en el registro, `/reset-password` con cualquier sesión.

## ADR-05 — RLS forzado, privilegios mínimos y sin `service_role`

- **Decisión**: RLS y `FORCE ROW LEVEL SECURITY` en las tres tablas; una política por operación para `authenticated` con `user_id = (select auth.uid())`; `anon` sin privilegios; `INSERT`/`UPDATE` concedidos por columnas; claves foráneas compuestas `(id, user_id)`; la clave `service_role` no se usa en la app, los tests, el seed ni la CI, y se le retiran los privilegios sobre las tablas (D9).
- **Justificación**: aunque falle una comprobación en la aplicación, un usuario no puede leer ni escribir datos ajenos.
- **Consecuencias**: dos excepciones `SECURITY DEFINER` acotadas y probadas (categorías predeterminadas, D16; registro de pagos, D17). Las pruebas de seguridad usan usuarios reales y un cliente anónimo; lo que exige privilegios se prueba con pgTAP en local.

## ADR-06 — Representación monetaria

- **Contexto**: en la etapa 0, Testing detectó que las reglas de redondeo eran contradictorias (3 × 10,00 € trimestral daba 9,99 € o 10,00 €/mes; H1 de [etapa-00-configuracion-iter-1.md](test-reports/etapa-00-configuracion-iter-1.md)).
- **Decisión**: `numeric(10,2)` en la BD (importes > 0 y ≤ 99.999,99, solo EUR) y céntimos enteros en el dominio; se agregan costes **anuales** enteros y se divide entre 12 una sola vez, sobre el total, con redondeo half-up solo al mostrar (RN-04). El texto del formulario se convierte a céntimos sin coma flotante.
- **Consecuencias**: el total es exacto; la suma de los mensuales por categoría puede diferir en 1 céntimo por categoría y se documenta (RN-03).

## ADR-07 — Próxima renovación almacenada con día ancla

- **Decisión**: se almacenan `next_billing_date` y `billing_anchor_day` (día de la fecha de inicio); cada renovación se calcula desde el ancla y, si el día no existe, se usa el último del mes (31/01 → 29/02 → 31/03). Checks en la BD garantizan la coherencia con el ancla y el calendario de la periodicidad (D5).
- **Alternativas documentadas**: calcularla sin almacenarla (modelo inicial, sustituido en la etapa 2) y avanzarla automáticamente al mostrarla (sustituido en la etapa 5).
- **Justificación**: permite ordenar y filtrar en SQL; el ancla evita el desfase de fin de mes; no avanzar sola evita ocultar una renovación pendiente sin pago.
- **Consecuencias**: una renovación pasada se muestra «Vencida» hasta registrar su pago; la paridad entre el cálculo en TypeScript (previsualización) y en SQL (decisión) se prueba con un fixture común (ARCHITECTURE §12.10).

## ADR-08 — Registro de pagos con una función atómica

- **Decisión**: `public.register_subscription_payment` (`SECURITY DEFINER`, `search_path` vacío, `EXECUTE` solo para `authenticated`) bloquea la suscripción con `for update`, comprueba sesión, propiedad, estado activo, renovación pendiente, importe y fechas, inserta el pago y avanza la renovación un periodo, todo en una transacción; `authenticated` solo tiene `SELECT` en `payments` (D17, D18).
- **Alternativa documentada**: `SECURITY INVOKER`, descartada porque el usuario necesitaría `INSERT` en `payments` y `UPDATE` de la renovación, y por la API podría registrar un pago sin avanzarla (o al revés).
- **Consecuencias**: errores `P0001` con códigos estables traducidos en la app; atomicidad probada en pgTAP con un fallo provocado.

## ADR-09 — Prevención de pagos duplicados

- **Decisión**: varias capas: `unique (subscription_id, billing_period)`; bloqueo de la fila en la función, que exige que el periodo sea el pendiente (`period_not_pending`, `period_already_paid`); y en la interfaz, el diálogo ignora un segundo envío mientras hay uno en curso.
- **Consecuencias**: con peticiones concurrentes solo una registra el pago; una petición obsoleta nunca registra la renovación siguiente (pruebas de concurrencia con varias sesiones, ARCHITECTURE §12.4).

## ADR-10 — Historial inmutable e integridad de la edición

- **Decisión**: los pagos no se editan ni se eliminan (D18, sustituye a RF-04.4); una suscripción con pagos no se puede borrar, solo cancelar (D3) y una categoría en uso no se puede borrar (D2), con claves foráneas `NO ACTION` y borrado en cascada solo al eliminar la cuenta. Desde la etapa 9, concurrencia optimista por `updated_at` en la edición y el trigger `subscriptions_guard_paid_periods`, que impide mover la renovación a un periodo pagado o la fecha de inicio después de los pagos, también por la API directa.
- **Alternativa documentada**: `RESTRICT` frente a `NO ACTION` en las FK compuestas; se eligió `NO ACTION` porque se comprueba al final de la sentencia y no rompe el borrado en cascada de una cuenta (ARCHITECTURE §9.6).
- **Consecuencias**: el historial es contable y coherente con la renovación; corregir un pago erróneo (anulaciones o devoluciones) queda fuera del MVP.

## ADR-11 — CSP sin nonce y Zod sin JIT

- **Decisión**: cabeceras de seguridad para todas las rutas con `'unsafe-inline'` en `script-src`/`style-src` y sin `'unsafe-eval'` en producción; Zod se importa siempre desde `src/lib/zod.ts`, con `jitless`, para que su detección de JIT no viole la CSP (QA-014).
- **Alternativa documentada**: CSP con nonce, descartada porque con `cacheComponents` y el prerenderizado parcial obligaría a renderizar todas las rutas de forma dinámica.
- **Limitaciones**: `'unsafe-inline'` reduce la defensa en profundidad frente a XSS (riesgo residual en SECURITY_REVIEW §10), mitigado porque React escapa el contenido y no se usa `dangerouslySetInnerHTML`.

## ADR-12 — Separación de entornos

- **Decisión**: desarrollo con `.env.local`; pruebas automatizadas con `.env.test.local` contra un **Supabase local** (CLI + Docker), también en la CI; producción solo con variables de Vercel en el entorno Production. Una guardia aborta las pruebas con BD si el destino no es un entorno de pruebas identificado. Vercel despliega solo `main` (`vercel.json`) y las vistas previas no tienen credenciales.
- **Alternativa documentada**: un proyecto Supabase remoto de pruebas con secretos en la CI (etapa 1), sustituido en la etapa 2 por Supabase local en el runner (D11, D15); un remoto solo se admite declarado en `SUPABASE_TEST_PROJECT_REF`.
- **Consecuencias**: la CI no usa secretos y la integración no puede omitirse; nunca se ejecutan pruebas que escriban contra producción (solo una smoke no destructiva).
- **Limitaciones**: sin entorno remoto de *staging*; las vistas previas de Vercel no se usan.

## ADR-13 — Estrategia de ramas

- **Decisión**: `main` (producción), `develop` (integración), `feature/<NN>-<slug>` y `fix/<slug>` desde `develop`; Conventional Commits; integración por PR ligado a una issue, con CI en verde y merge commit, tras `PASS` de Testing y los Quality Gates; `main` solo con autorización explícita del usuario; sin force push.
- **Consecuencias**: desde la etapa 2, cada etapa y cada hallazgo pendiente tienen su issue y su PR; la etapa 1 se integró con un merge local antes de adoptar los PR ([ROADMAP](ROADMAP.md), [DEVELOPMENT_LOG](DEVELOPMENT_LOG.md)).

## ADR-14 — Tres agentes de Claude Code

- **Decisión**: un Orchestrator (sesión principal) y dos subagentes nativos, Develop y Testing, con permisos de escritura separados (Testing solo tests e informes), ciclo Develop → Testing, máximo 5 iteraciones y registro de ejecuciones reales.
- **Justificación**: separar quien implementa de quien verifica y dejar evidencia comprobable de cada decisión.
- **Consecuencias**: hasta la etapa 10, 37 revisiones de Testing con informe, 11 de ellas `FAIL` corregidas en la misma rama ([AGENT_EVIDENCE](AGENT_EVIDENCE.md)).
- **Limitaciones**: los agentes también se equivocan (el registro recoge errores del Orchestrator detectados por Testing); las acciones con credenciales y las autorizaciones dependen del usuario.

## ADR-15 — Modo demo con usuarios anónimos de Supabase Auth

- **Contexto**: tras la entrega, el proyecto se usa como portafolio (issue #45). En producción el registro con confirmación de correo no funciona sin SMTP propio (DEPLOYMENT §5.3) y la cuenta demo compartida (DEPLOYMENT §8) exige repartir credenciales y la pueden modificar todos.
- **Problema**: que cualquier visitante pruebe la aplicación en un clic, con datos realistas, sin registrarse, sin ver ni alterar los datos de otros y sin acumular cuentas para siempre.
- **Decisión**: botón «Probar demo» en el login y el registro que abre una **sesión anónima** de Supabase Auth (`signInAnonymously` en una Server Action) y carga datos de ejemplo con la RPC `public.create_demo_data()` (`SECURITY DEFINER`, sin argumentos, solo para la cuenta anónima de `auth.uid()`, idempotente). Una tarea horaria de `pg_cron` ejecuta `private.purge_expired_demo_users()`, que borra los usuarios anónimos de más de 24 h y sus datos en cascada. Aviso de modo demo en todas las páginas privadas, con «Crear una cuenta» (cierra la sesión demo y lleva al registro). Límite de tasa nativo de Supabase Auth para la creación de anónimos; sin CAPTCHA.
- **Alternativas descartadas**: una cuenta demo compartida (datos alterables por todos y credenciales públicas); crear usuarios con `service_role` o una función administrativa expuesta (contradice ADR-05); una bandera de configuración propia para el modo demo (el ajuste de Supabase Auth ya lo activa o desactiva); CAPTCHA (exige cambios de código y un dominio nuevo en la CSP; queda como mejora opcional).
- **Justificación**: cada visitante es un usuario `authenticated` propio, así que la RLS existente (ADR-05) lo aísla sin políticas nuevas; no hay claves administrativas ni dominios nuevos; los datos se generan en la BD con las mismas reglas que la aplicación (`register_subscription_payment`, ADR-08) y fechas relativas a hoy.
- **Consecuencias**: dos funciones `SECURITY DEFINER` más, acotadas y con pgTAP (D19); la interfaz contempla usuarios sin email («Usuario demo»); las suites borran en local también los usuarios anónimos. En producción, la migración y la activación de los anónimos se aplicaron el 11/12/2026 con autorización del usuario; falta desplegar el código (merge en `main`) y verificar el flujo y la limpieza allí (DEPLOYMENT §15).
- **Limitaciones**: el límite por IP lo cuenta Supabase sobre la IP del servidor de Vercel, así que actúa como un tope global de demos por hora; los datos de la demo no se pueden convertir en una cuenta registrada; la limpieza tiene una granularidad de una hora (un usuario demo puede durar hasta unas 25 h).
