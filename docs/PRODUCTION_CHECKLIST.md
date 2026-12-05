# Lista de comprobación de producción — SubscriptionHub

Plantilla de la etapa 10. Se rellena **después** de publicar, solo con resultados reales observados (salidas de comandos, panel de Supabase/Vercel, navegador). Un valor no comprobado se queda como «pendiente»; nada se da por hecho. Procedimiento en [DEPLOYMENT.md](DEPLOYMENT.md).

Estado de la plantilla: **sin rellenar**. Ningún valor de abajo se ha comprobado todavía.

## 1. Identificación

| Campo | Valor |
|---|---|
| URL pública de producción | pendiente |
| Fecha y hora de la verificación (Europe/Madrid) | pendiente |
| Persona que verifica | pendiente |
| Commit de `main` desplegado (SHA) | pendiente |
| PR `develop` → `main` | pendiente |
| Versión (`package.json`) | pendiente (hoy `1.0.0-rc.1`; `1.0.0` tras el veredicto) |
| Tag | pendiente (`v1.0.0`) |
| Proyecto Supabase (nombre / región) | pendiente (`subscriptionhub-production` / `eu-central-1`) |
| Proyecto Vercel / región de funciones | pendiente (`fra1`) |

## 2. Build y despliegue

| Comprobación | Resultado | Evidencia |
|---|---|---|
| Build de producción de Vercel en verde (sin errores de variables) | pendiente | |
| La validación de variables se ejecutó: el log del build (Deployments → despliegue → Building) contiene `[configuración] Variables de producción validadas (VERCEL_ENV=production): …` (solo nombres, sin valores). Si falta, la comprobación no corrió: revisar que Settings → Environment Variables → «Enable access to System Environment Variables» (antes «Automatically expose System Environment Variables») esté marcada, porque sin ella Vercel no define `VERCEL_ENV` (DEPLOYMENT §6.3) | pendiente | |
| Node.js del build = 24.x | pendiente | |
| Despliegue de producción asignado al dominio público | pendiente | |
| Solo `main` despliega automáticamente (push a otra rama sin despliegue) | pendiente | |
| Variables de Vercel: solo las 3 de la app, solo en Production, sin `service_role` | pendiente | |
| Deployment Protection: Standard Protection (producción pública, vistas previas protegidas) | pendiente | |

## 3. Base de datos (migraciones)

| Comprobación | Resultado | Evidencia |
|---|---|---|
| `npx supabase db push --remote=<ref> --dry-run` revisado | pendiente | |
| `npx supabase migration list --remote=<ref>`: las 7 migraciones aplicadas | pendiente | |
| RLS activado en `categories`, `subscriptions` y `payments` | pendiente | |
| Trigger `subscriptions_guard_paid_periods` presente | pendiente | |
| Trigger de categorías predeterminadas en `auth.users` presente | pendiente | |
| Security Advisor sin avisos relevantes | pendiente | |
| El seed de desarrollo **no** se ha aplicado (sin `ana@example.test` ni `bruno@example.test`) | pendiente | |

## 4. GitHub Actions

| Comprobación | Resultado | Evidencia (enlace a la ejecución) |
|---|---|---|
| CI del PR `develop` → `main`: `quality` | pendiente | |
| CI del PR `develop` → `main`: `integration` | pendiente | |
| CI del PR `develop` → `main`: `e2e` | pendiente | |
| CI del push a `main` tras el merge | pendiente | |

## 5. Verificación pública

| Comprobación | Resultado | Evidencia |
|---|---|---|
| La URL abre sin login de Vercel (ventana privada) | pendiente | |
| HTTPS y `Strict-Transport-Security` | pendiente | |
| `curl -sI https://<app>/login`: CSP, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`; sin `X-Powered-By` | pendiente | |
| `connect-src` con la URL de Supabase **de producción** | pendiente | |
| Rutas privadas sin sesión → `/login?next=…` | pendiente | |
| 404 propio en una ruta inexistente | pendiente | |
| Consola del navegador sin violaciones de CSP (login, registro, dashboard, suscripciones, pagos, categorías, tema) | pendiente | |

## 6. Autenticación

| Comprobación | Resultado | Evidencia |
|---|---|---|
| Site URL = URL pública | pendiente | |
| Redirect URLs = exactamente `https://<app>/auth/confirm` (sin comodines) | pendiente | |
| Confirmación de correo activada; contraseña mínima 8 | pendiente | |
| Plantillas «Confirm signup» y «Reset password» de `supabase/templates/` con sus asuntos | pendiente | |
| Login y logout con la cuenta demo | pendiente | |
| Registro con confirmación (dirección del equipo del proyecto, por la limitación del SMTP por defecto) | pendiente | |
| Recuperación de contraseña (dirección del equipo del proyecto) | pendiente | |
| SMTP propio | pendiente (no configurado; mejora opcional) | |

## 7. Funcionalidades

| Comprobación | Resultado | Evidencia |
|---|---|---|
| Dashboard con indicadores, próximas, vencidas, gráfico por categoría y evolución de 6 meses | pendiente | |
| Listado, búsqueda y filtros de suscripciones | pendiente | |
| Historial de pagos con filtros y subtotal | pendiente | |
| Categorías | pendiente | |
| Alta de suscripción y registro de pago (solo con una cuenta de prueba propia, nunca sobre la demo) | pendiente | |
| Tema claro/oscuro y responsive (móvil) | pendiente | |
| Firefox: login, dashboard y tema | pendiente | |
| Safari: login, dashboard y tema | pendiente | |

## 8. Seguridad

| Comprobación | Resultado | Evidencia |
|---|---|---|
| Smoke: ningún `service_role`, clave secreta ni JWT privilegiado en HTML/JS | pendiente | |
| Ninguna variable secreta en Vercel ni en el repositorio | pendiente | |
| Repositorio público sin secretos (`git ls-files` sin `.env.local`; búsqueda de secretos) | pendiente | |
| Datos de un usuario no visibles para otro (dos cuentas de prueba) | pendiente | |

## 9. Cuenta demo

| Comprobación | Resultado | Evidencia |
|---|---|---|
| Cuenta creada en Authentication → Users, confirmada | pendiente | |
| Contraseña generada en local y guardada en el gestor de contraseñas (nunca en el repositorio) | pendiente | |
| `supabase/demo/seed-demo.sql`: resultado `creado` (categorías / suscripciones / pagos) | pendiente | |
| Segunda ejecución: resultado `omitido` | pendiente | |

## 10. Resultados de la smoke (`npm run test:smoke`)

| Ejecución | Comando | Resultado real |
|---|---|---|
| Sin cuenta demo | `SMOKE_BASE_URL=https://<app> npm run test:smoke` | pendiente |
| Con cuenta demo | igual, con `SMOKE_DEMO_EMAIL` y `SMOKE_DEMO_PASSWORD` en la terminal | pendiente |

## 11. Veredicto

| Campo | Valor |
|---|---|
| Veredicto | pendiente (APTO / NO APTO) |
| Incidencias abiertas | pendiente |
| Decisión sobre la release `v1.0.0` | pendiente |
