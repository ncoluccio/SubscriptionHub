# Resumen del proyecto — SubscriptionHub

Versión `1.0.0`, publicada el 07/12/2026 en https://subscriptionhub-app.vercel.app. Cada apartado remite al documento con el detalle.

## Problema

Las suscripciones personales se renuevan solas, con periodicidades distintas (mensual, trimestral, semestral, anual) y fechas difíciles de recordar. Sin una vista conjunta no se sabe cuánto se gasta al mes o al año, qué se renueva pronto ni qué se ha pagado realmente.

## Alcance del MVP

Autenticación con confirmación de correo; categorías; suscripciones con estados (activa, pausada, cancelada); registro manual de pagos e historial; dashboard con gasto estimado y registrado, próximas renovaciones y vencidas, gasto por categoría y evolución de pagos; búsqueda y filtros en la URL; modo claro/oscuro; responsive; español y EUR. Fuera de alcance: pagos reales, bancos, notificaciones por correo, multimoneda, importación/exportación, cuentas compartidas ([REQUIREMENTS](REQUIREMENTS.md) §1).

## Por qué este proyecto y por qué un alcance reducido

Un gestor de suscripciones tiene pocas pantallas pero reglas exigentes: dinero sin errores de redondeo, fechas de fin de mes, un historial que no debe contradecirse y aislamiento estricto entre usuarios. Eso permite demostrar en una prueba técnica lo que más importa en la entrega: **calidad**, **colaboración entre agentes con revisión independiente**, **seguridad**, **testing** y una **entrega completa en producción**, sin sobreingeniería (sin API propia, ORM, colas ni servicios adicionales).

## Arquitectura y stack

Monolito Next.js 16 (App Router) en Vercel: lecturas en Server Components, escrituras en Server Actions validadas con Zod, proxy de sesión. Supabase (PostgreSQL + Auth) con RLS. Módulos por funcionalidad (`src/features/*`) y lógica de negocio pura en `src/lib/domain/`. Stack: TypeScript estricto, Tailwind CSS, shadcn/ui, Lucide, Recharts, Zod, Vitest, Playwright, pgTAP, GitHub Actions. Detalle en [ARCHITECTURE](ARCHITECTURE.md) y versiones en el [README](../README.md#stack).

## Modelo de datos

Tres tablas propiedad del usuario: `categories`, `subscriptions` (importe, periodicidad, estado, fecha de inicio, día ancla y próxima renovación almacenada) y `payments` (importe histórico, fecha de pago y renovación abonada). Claves foráneas compuestas `(id, user_id)`, checks de importes y calendario, 7 migraciones versionadas y tipos generados ([ARCHITECTURE](ARCHITECTURE.md) §3 y §9).

## Autenticación y seguridad

Supabase Auth con email y contraseña, sesión en cookies (`@supabase/ssr`) y `getUser()` en el servidor en cada página privada y Server Action. RLS forzado en todas las tablas, `anon` sin privilegios, privilegios por columna, sin `service_role`, cabeceras de seguridad (CSP incluida) y secretos fuera del repositorio. Auditoría y riesgos residuales en [SECURITY_REVIEW](SECURITY_REVIEW.md).

## Reglas financieras

Importes en céntimos enteros; los totales se agregan como costes anuales enteros y se divide entre 12 una sola vez, redondeando half-up solo al mostrar (RN-01 a RN-04). Solo las suscripciones activas suman. El dashboard distingue lo **estimado** (suscripciones activas) de lo **registrado** (pagos reales).

## Renovaciones

La próxima renovación se calcula desde la fecha de inicio con un día ancla: si el día no existe en el mes, se usa el último (31/01 → 29/02/2028 → 31/03), sin acumular desfase (RN-05, RN-06). Se almacena y **nunca avanza sola**: una fecha pasada se muestra como «Vencida» hasta que se registra su pago.

## Pagos transaccionales

La función `register_subscription_payment` (PostgreSQL) bloquea la suscripción, valida sesión, propiedad, estado, renovación pendiente, importe y fechas, inserta el pago y avanza la renovación un periodo en una sola transacción. Un índice único impide dos pagos de la misma renovación. Los pagos no se editan ni se eliminan; un trigger impide que una edición vuelva a un periodo ya pagado ([ARCHITECTURE](ARCHITECTURE.md) §12).

## Testing

Unitarias con cobertura mínima del 90 % de líneas (también solo en el dominio), integración con usuarios reales contra Supabase local (RLS, concurrencia, paridad TS/SQL de la renovación), pgTAP, E2E con Playwright, comprobación de `next dev`, accesibilidad con axe y smoke no destructiva de producción. Resultados con fecha y origen en el [README](../README.md#testing) y en [QA_REPORT](QA_REPORT.md).

## Git, CI y despliegue

`main` (producción), `develop` (integración), `feature/*` y `fix/*`; Conventional Commits; integración por PR ligado a una issue tras `PASS` de Testing y CI en verde. La CI (lint, typecheck, formato, unitarias, cobertura, build, integración con Supabase local, E2E y modo dev) no usa secretos. Vercel despliega solo `main`; Supabase Free en `eu-central-1` y funciones en `fra1` ([DEPLOYMENT](DEPLOYMENT.md)).

## Desarrollo multiagente

Orchestrator (sesión principal de Claude Code) y dos subagentes nativos, Develop y Testing, con ciclo Develop → Testing, hallazgos reenviados íntegros, máximo 5 iteraciones, Quality Gates y registro de ejecuciones reales. Hasta la etapa 10, 37 revisiones de Testing (11 `FAIL`, 26 `PASS`). Ver [AGENT_WORKFLOW](AGENT_WORKFLOW.md) y [AGENT_EVIDENCE](AGENT_EVIDENCE.md).

## Decisiones principales

Registradas con su contexto en [ARCHITECTURAL_DECISIONS](ARCHITECTURAL_DECISIONS.md): monolito sin API propia, Supabase con RLS, renovación almacenada con día ancla, RPC atómica de pagos, historial inmutable, integridad también en la BD, Supabase local para pruebas y despliegue solo desde `main`.

## Limitaciones

- Registro con confirmación y recuperación de contraseña por correo no operativos en producción (sin SMTP propio; [DEPLOYMENT](DEPLOYMENT.md) §5.3).
- Supabase Free se pausa tras unos 7 días de inactividad.
- Pruebas automatizadas solo en Chromium; Firefox, Safari y algunas comprobaciones manuales de producción, pendientes ([PRODUCTION_CHECKLIST](PRODUCTION_CHECKLIST.md)).
- QA-011 y QA-013 diferidos con justificación; issue #34 abierta (menor).

## Mejoras futuras (no implementadas)

Ideas para una versión posterior, ninguna incluida en la 1.0.0:

- Configurar un SMTP propio y aplicar las plantillas de correo (sin cambios de código, [DEPLOYMENT](DEPLOYMENT.md) §5.3).
- Anulaciones o devoluciones de pagos y registro de varias renovaciones atrasadas a la vez.
- Mejorar el rendimiento móvil del dashboard (QA-013) y fijar las acciones de la CI por SHA (QA-011).
- Pruebas automatizadas en Firefox y WebKit.
- CAPTCHA en el registro y `secure_password_change` (riesgos residuales de [ARCHITECTURE](ARCHITECTURE.md) §4.8).
