# Ficha de entrega — SubscriptionHub

Prueba técnica «Desarrollador/a Full Stack con experiencia en IA».

| Campo | Valor |
|---|---|
| Proyecto | SubscriptionHub |
| Descripción | Aplicación web para gestionar suscripciones personales y gastos recurrentes: gasto mensual y anual, próximas renovaciones, categorías e historial de pagos. En español y en EUR |
| URL de producción | https://subscriptionhub-app.vercel.app |
| Repositorio | https://github.com/nicolasmcoluccio/SubscriptionHub (público) |
| Versión | `1.0.0` (tag `v1.0.0`) |
| Commit desplegado | `12a8f43` (`main`), publicado el 07/12/2026 |
| Infraestructura | Vercel Hobby (funciones en `fra1`), Supabase Free (`eu-central-1`), GitHub Actions; coste 0 |
| Autor | Nicolas Coluccio ([@nicolasmcoluccio](https://github.com/nicolasmcoluccio)) |

## Acceso

- Abrir https://subscriptionhub-app.vercel.app: la URL es pública (sin login de Vercel) y redirige a `/login`.
- Las credenciales de la cuenta de demostración se proporcionan de forma privada mediante el formulario de entrega; no están en el repositorio. La cuenta tiene datos ficticios: 10 categorías, 9 suscripciones y 33 pagos.
- La cuenta demo es compartida: los cambios que se hagan en ella (altas, ediciones o pagos registrados) los verán los demás revisores y no se pueden deshacer en el caso de los pagos.
- El registro de cuentas nuevas y la recuperación de contraseña por correo no funcionan en producción (ver «Limitaciones»).
- Si la aplicación no carga los datos tras un periodo sin uso, puede deberse a la pausa por inactividad de Supabase Free (se reanuda desde el panel del proyecto).

## Stack

Next.js 16.4.6 (App Router) · React 19.3.0 · TypeScript 5.9.3 estricto · Supabase (PostgreSQL, Auth, RLS) · Tailwind CSS 4.3.3 · shadcn/ui · Lucide · Recharts 3.11.3 · Zod 4.6.7 · Vitest 5.1.2 · Playwright 1.65.1 · pgTAP · GitHub Actions · Vercel. Detalle en el [README](../README.md#stack).

## Funcionalidades

- Autenticación con Supabase Auth (registro con confirmación de correo, login, logout, recuperación de contraseña) y rutas privadas protegidas en el servidor.
- Suscripciones con periodicidad mensual, trimestral, semestral o anual y estados activa, pausada y cancelada.
- Categorías personalizables (10 predeterminadas por cuenta).
- Registro manual y atómico de pagos (un pago por renovación) e historial con filtros y subtotales.
- Dashboard con gasto estimado y registrado, próximas renovaciones y vencidas, gasto por categoría, evolución de pagos y distribución por estado.
- Búsqueda y filtros en la URL, modo claro/oscuro, diseño responsive y accesibilidad comprobada con axe.

## Desarrollo con agentes de IA

Desarrollado con tres agentes de Claude Code: el **Orchestrator** (sesión principal, [CLAUDE.md](../CLAUDE.md)) planifica, fija criterios de aceptación, delega, coordina e integra; **Develop** ([.claude/agents/develop.md](../.claude/agents/develop.md)) implementa; **Testing** ([.claude/agents/testing.md](../.claude/agents/testing.md)) revisa de forma independiente, ejecuta las pruebas y emite PASS o FAIL. Ante un FAIL, los hallazgos vuelven íntegros a Develop (máximo 5 iteraciones). Registro: hasta la etapa 10, 37 revisiones de Testing, 11 con FAIL corregidas. Ver [AGENT_WORKFLOW.md](AGENT_WORKFLOW.md).

## Estado de las pruebas

Resumen con fecha y origen de cada resultado en el [README](../README.md#testing); auditoría y estado final de los hallazgos en [QA_REPORT.md](QA_REPORT.md). La CI de la versión publicada (run 47923917714, PR #38) terminó en verde en sus tres jobs.

## Evidencias

| Evidencia | Documento |
|---|---|
| Registro de ejecuciones reales de los agentes | [DEVELOPMENT_LOG.md](DEVELOPMENT_LOG.md) |
| Informes de cada revisión de Testing | [test-reports/](test-reports/) |
| Casos de FAIL → corrección → PASS | [AGENT_EVIDENCE.md](AGENT_EVIDENCE.md) |
| Auditoría de calidad, seguridad y trazabilidad | [QA_REPORT.md](QA_REPORT.md), [SECURITY_REVIEW.md](SECURITY_REVIEW.md), [REQUIREMENTS_TRACEABILITY.md](REQUIREMENTS_TRACEABILITY.md) |
| Verificación de producción | [PRODUCTION_CHECKLIST.md](PRODUCTION_CHECKLIST.md), [DEPLOYMENT.md](DEPLOYMENT.md) |
| Resumen, decisiones y guía | [PROJECT_SUMMARY.md](PROJECT_SUMMARY.md), [ARCHITECTURAL_DECISIONS.md](ARCHITECTURAL_DECISIONS.md), [INTERVIEW_GUIDE.md](INTERVIEW_GUIDE.md) |

## Limitaciones

- Registro con confirmación y recuperación de contraseña por correo no operativos en producción: falta un SMTP propio ([DEPLOYMENT.md](DEPLOYMENT.md) §5.3). En local funcionan y están probados.
- Supabase Free se pausa tras unos 7 días de inactividad.
- Pruebas automatizadas solo en Chromium; comprobaciones manuales en Firefox y Safari pendientes.
- Hallazgos diferidos con justificación (QA-011, QA-013) e issue #34 abierta (menor). Detalle en el [README](../README.md#limitaciones-conocidas).
