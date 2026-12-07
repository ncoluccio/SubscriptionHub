# Changelog

Todos los cambios relevantes de SubscriptionHub. Formato basado en [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/); versionado [SemVer](https://semver.org/lang/es/).

La versión actual de `package.json` es `1.0.0`, publicada en producción el 07/12/2026 (https://subscriptionhub-app.vercel.app). Estado verificado en [docs/PRODUCTION_CHECKLIST.md](docs/PRODUCTION_CHECKLIST.md).

## [1.0.0] - 2026-12-07

### Autenticación

- Registro con confirmación de correo, inicio y cierre de sesión y recuperación de contraseña con Supabase Auth (email y contraseña, mínimo 8 caracteres).
- Sesión en cookies con `@supabase/ssr`, renovada por el proxy de Next.js y verificada en el servidor con `getUser()` en páginas, layout y Server Actions.
- Rutas privadas con redirección a `/login?next=…`, destinos tras el login limitados a una lista blanca y `Cache-Control: private, no-store` en el contenido privado.
- Plantillas de correo propias en español con el flujo `/auth/confirm` (`token_hash` + `verifyOtp`), operativas en local; en producción pendientes de un SMTP propio (ver «Limitaciones conocidas»).

### Categorías

- Listado con búsqueda (en la URL) y número de suscripciones vinculadas; crear, editar y eliminar en diálogos validados con Zod en cliente y servidor.
- 10 categorías predeterminadas por cuenta, creadas por un trigger al darse de alta; nombre único por usuario sin distinguir mayúsculas y paleta de colores con color personalizado.
- Una categoría en uso no se puede eliminar hasta reasignar sus suscripciones.

### Suscripciones

- Periodicidades mensual, trimestral, semestral y anual; estados activa, pausada y cancelada con pausar, cancelar y reactivar.
- Próxima renovación calculada desde la fecha de inicio con día ancla y ajuste a fin de mes (incluidos años bisiestos), sin avanzar sola.
- Búsqueda, filtros por categoría, estado y periodicidad y 8 órdenes reflejados en la URL; totales y equivalentes mensual y anual; detalle por suscripción.
- Una suscripción con pagos no se puede eliminar (solo cancelar); la edición detecta cambios concurrentes y no permite volver a un periodo ya pagado.

### Pagos

- Registro manual del pago de la renovación pendiente de una suscripción activa, atómico (función `register_subscription_payment`): un pago por renovación y avance de la próxima renovación en la misma operación.
- Importe histórico propio por pago; fecha de pago no futura ni anterior al inicio; los pagos no se editan ni se eliminan.
- Historial global y por suscripción con búsqueda, filtros, orden, subtotal y detalle de cada pago.

### Dashboard y estadísticas

- Gasto mensual y anual estimado de las suscripciones activas (cálculos en céntimos, RN-04) y pagado este mes y este año.
- Próximas renovaciones (30 días), renovaciones vencidas con acceso a registrar el pago, gasto mensual por categoría (gráfico de anillo y tabla), evolución de pagos de 6 o 12 meses, suscripciones por estado y últimos pagos.

### Temas y experiencia de usuario

- Modo claro, oscuro y del sistema con selector en la cabecera y en las pantallas de acceso, sin parpadeo al cargar.
- Sistema de diseño con contraste AA, notificaciones tras cada operación, estados vacíos y de error, páginas 404 y de error propias y accesibilidad verificada con axe.

### Responsive

- Interfaz adaptada de 320 a 1920 px, con navegación móvil en panel lateral y sin desplazamiento horizontal.

### Seguridad

- Row Level Security forzado en las tres tablas con una política por operación para `authenticated`, sin privilegios para `anon`, privilegios de columna y claves foráneas compuestas que impiden mezclar datos de usuarios.
- Validación con Zod en el servidor en todas las Server Actions; `user_id` siempre desde la sesión; nunca `service_role`.
- Cabeceras de seguridad en todas las respuestas (CSP, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`) y sin `X-Powered-By`.
- Auditoría de calidad y seguridad de la etapa 9 con sus correcciones (informes en `docs/QA_REPORT.md` y `docs/SECURITY_REVIEW.md`).

### Testing automatizado

- Tests unitarios con Vitest y cobertura mínima del 90 % de líneas en el dominio y los módulos puros.
- Integración (integridad, RLS y concurrencia) y pgTAP contra un Supabase local aislado; nunca contra producción.
- E2E con Playwright (Chromium) contra el build de producción y comprobación del modo dev de Next.js.
- CI en GitHub Actions con tres jobs obligatorios (`quality`, `integration`, `e2e`) sin secretos.

### Despliegue (etapa 10)

- Guía de despliegue (`docs/DEPLOYMENT.md`) y lista de comprobación de producción (`docs/PRODUCTION_CHECKLIST.md`).
- `vercel.json` que limita los despliegues automáticos a `main` y comprobación de las variables de entorno en el build de producción de Vercel.
- Script idempotente de datos de demostración para una cuenta concreta (`supabase/demo/seed-demo.sql`) y smoke de producción no destructiva (`npm run test:smoke`).

### Producción

- Publicada en https://subscriptionhub-app.vercel.app: Vercel Hobby (proyecto `subscriptionhub-app`, funciones en `fra1`, Node.js 24.x) y Supabase Free (`subscriptionhub-production`, `eu-central-1`), desplegando `main`.
- Base de datos de producción con las 7 migraciones aplicadas con `db push` (sin el seed de desarrollo), RLS en las tres tablas y `db lint` sin errores.
- Supabase Auth de producción configurado con `supabase config push` desde una configuración mínima: Site URL y única Redirect URL de producción, confirmación de correo activada y contraseña mínima de 8 caracteres.
- Cuenta demo con datos de ejemplo (9 suscripciones y 33 pagos); credenciales fuera del repositorio.
- Smoke de producción: 7 passed con la cuenta demo (solo lectura).

### Limitaciones conocidas

- **Correo de Auth en producción**: el registro público con confirmación de correo y la recuperación de contraseña por correo no funcionan. En el plan Free, con el correo por defecto de Supabase, no se pueden aplicar las plantillas propias (`entitlement_required`): el enlace de la plantilla por defecto no lleva el `token_hash` que espera `/auth/confirm`, y ese correo solo se entrega a los miembros del equipo. Solución prevista, sin cambios de código: configurar un SMTP propio y aplicar las plantillas de `supabase/templates/` ([docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) §5.3).
- Supabase Free pausa el proyecto tras unos 7 días de inactividad ([docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) §13).

### Arquitectura multiagente

- Desarrollo con tres agentes de Claude Code: Orchestrator (planifica y coordina), Develop (implementa) y Testing (revisión independiente con veredicto PASS/FAIL), con un máximo de 5 iteraciones por tarea, ramas por etapa y Quality Gates antes de integrar. Registro de ejecuciones reales en `docs/DEVELOPMENT_LOG.md`.
