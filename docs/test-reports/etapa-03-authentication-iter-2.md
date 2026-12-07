## Informe Testing
Veredicto: PASS
Tarea: 3.1 — Autenticación (Etapa 3), issue GitHub #6
Iteración: 2
Rama revisada: feature/03-authentication
Commit base (HEAD): 781bcdf (= develop) — Estado del árbol: cambios sin commit (entrega de Develop de la etapa 3 completa + correcciones H1–H6; `CLAUDE.md`/`docs/ROADMAP.md` del Orchestrator) + tests de Testing + informes de Testing.

Fecha: 2026-12-02. Entorno: Windows 11, Node 24.14.1, Docker; Supabase local (API 127.0.0.1:54321, Mailpit 127.0.0.1:54324), confirmación de correo activada.

### Comprobaciones ejecutadas (salida real)
| Comando | Resultado | Detalle |
|---|---|---|
| `git branch --show-current` | OK | `feature/03-authentication` |
| `git status` | OK | Solo cambios sin commit dentro del alcance (auth, layout, UI, plantillas, tests, docs) |
| `git log --oneline develop..HEAD` | OK | Vacío |
| `git rev-parse main` / `develop` / `HEAD` | OK | main = 04cda6f (coincide con el brief); develop = HEAD = 781bcdf |
| `git diff develop main --stat` | OK | 44 archivos: etapa 2 integrada en develop y aún no en main (esperado) |
| `git diff develop...HEAD --stat` / `git diff --stat` | OK | Vacío / 21 archivos rastreados (+513 −173) + nuevos sin rastrear, todos en alcance |
| `git ls-files \| grep -E '(^\|/)\.env'` | OK | Solo `.env.example` y `.env.test.example` |
| `npm ci` | OK | 636 paquetes, 0 vulnerabilidades |
| `npx supabase db reset` | OK | Al inicio y al final; estado final 2 usuarios / 8 categorías / 13 suscripciones / 13 pagos |
| `npm run lint` | OK | exit 0 (también al final, con el test añadido) |
| `npm run format:check` | OK | "All matched files use Prettier code style!" |
| `npm run typecheck` | OK | exit 0 |
| `npm run test` | OK | 17 archivos, 387 aprobados / 0 fallidos (incluye `testing-auth-redirects.test.ts`) |
| `npm run test:coverage` | OK | 100 %: statements 146/146, branches 119/119, functions 25/25, lines 119/119 |
| `npm run test:db` | OK | pgTAP 34 tests, `Result: PASS` |
| `npm run test:integration` (1.ª) | OK | 6 archivos, 157/0; limpieza inicio 0, fin 21 |
| `npm run test:integration` (2.ª, sin reset) | OK | 6 archivos, 157/0; limpieza inicio 0, fin 21; conteos tras ambas: 2 / 8 / 13 / 13 |
| `npm run test:e2e` (1.ª) | OK | 36 passed / 0 failed / 0 flaky (incluye la regresión H1 de la iteración 1, que ahora pasa); limpieza fin 17; log del servidor: **0 errores**, 0 `Date.now()`, 12 avisos esperados |
| `npm run test:e2e` (2.ª) | OK | 36/0/0; limpieza inicio 0, fin 17; log: 0 errores, 12 avisos esperados |
| Mutación H2: quitar `await connection()` de `src/lib/supabase/server.ts` y `npm run test:e2e` | OK (detecta) | 36 passed pero **exit 1**: "el servidor registró 94 error(es)". Archivo restaurado: `sha256sum -c` OK (idéntico) |
| `npm run test:e2e` (3.ª, con el test de regresión nuevo de Testing) | OK | 37/0/0; limpieza inicio 3 (cuentas de mis pruebas manuales), fin 18; log: 0 errores, 9 avisos esperados |
| `npm run build` sin variables (como el job `quality` de CI) | OK | exit 0, sin avisos; `/`, `/dashboard`, `/subscriptions`, `/categories`, `/payments`, `/auth/*` dinámicas; `/reset-password` PPR; `/login`, `/register`, `/forgot-password` estáticas |
| `NODE_ENV=test npm run build` (sin `NEXT_PUBLIC_SITE_URL`) | OK | exit 0, mismas rutas |
| `NODE_ENV=test NEXT_PUBLIC_SITE_URL=https://subscriptionhub.example.com npm run build` | OK | exit 0 (para simular HTTPS) |
| Pruebas manuales contra `next start` (curl + scripts Playwright/supabase-js) | OK | Detalle abajo |
| Validación del YAML de CI (`js-yaml`) | OK | Jobs `quality`, `integration` (30 min), `e2e` (30 min); ninguno con `if`; e2e arranca Supabase con Mailpit, genera `.env.test.local` con enmascarado y `NEXT_PUBLIC_SITE_URL`; `NODE_VERSION: "24"`. `actionlint` no instalado; ejecución en GitHub pendiente del PR |
| Secretos en diff, bundle y logs | OK | `SECRET_KEY`, `SERVICE_ROLE_KEY`, `JWT_SECRET`, `ANON_KEY` locales (comparación literal): 0 en diff/archivos nuevos, `.next/static`, `.next/server`, `test-logs/e2e-server.log` y logs de E2E/integración/`next start`. La clave publicable solo en `.next/server` (pública por diseño). Sin `eyJ…`/`sb_secret_`/uso de `service_role` en el diff |
| Contraseñas/tokens en logs | OK | 0 apariciones de la contraseña del seed, contraseñas `pw-<uuid>`, `token_hash` reales, `access_token`/`refresh_token` o cookies `base64-eyJ` en `test-logs/` ni en los demás logs. `test-logs/` ignorado (`.gitignore:26`) |
| Estado final | OK | `db reset` hecho; sin servidores en :3000/:3001; sin `.env.local`; sha256 de `.env.test.local` = `4a342605…c2f593` (igual al inicio) |

#### Pruebas manuales (resultados reales)
- **Enumeración en el registro** (navegador real contra `next start`, capturando la respuesta de la Server Action): email nuevo (×2), `ana@example.test` ya confirmado (×2), cuenta pendiente (alta, repetición inmediata, repetición tras 1,5 s). En los 7 casos: HTTP 200, cuerpo de la respuesta de 8312 bytes con contenido idéntico, sin `Set-Cookie`, sin `x-action-redirect`, URL `/register`, mismo texto de estado "Te hemos enviado un correo de confirmación…", 0 alertas. Con supabase-js: pendiente repetido → `429 over_email_send_rate_limit`; ana → `422 user_already_exists` (ambos se convierten en la respuesta neutra). Tiempos: nuevo 209–352 ms; existente/pendiente repetido 103–146 ms (ver H7).
- **Cookies (http, `NEXT_PUBLIC_SITE_URL` ausente)**: login → `sb-127-auth-token=…; Path=/; Max-Age=34560000; SameSite=lax`, sin `Secure` ni `HttpOnly`; `localStorage`/`sessionStorage` vacíos. Cookie con `expires_at` vencido → `/dashboard` 200, contenido de ana y `Set-Cookie` renovada con los mismos atributos.
- **Cookies (HTTPS simulado, build con `NEXT_PUBLIC_SITE_URL=https://…`)**: cookie con `expires_at` vencido → 200 y `Set-Cookie: …; Secure; SameSite=lax`. Log sin errores.
- **Redirecciones**: sin sesión `/` y `/dashboard` → 307 `/login`; `/subscriptions`, `/payments/x`, `/categories` → 307 `/login?next=…`; `/login`, `/register`, `/forgot-password`, `/reset-password` 200; `GET /auth/signout` 405. Con sesión: 5 privadas 200 con `Cache-Control: private, no-cache, no-store…`; `/login`, `/register`, `/` → `/dashboard`; `/login?next=/payments` → `/payments`; `next=//evil.com`, `/%2Fevil.com`, `https://evil.com`, `/\evil.com` → `/dashboard`.
- **Logout**: `Origin: https://evil.com` → 403 y la sesión sigue (200); mismo origen → 303 `/login?notice=signed-out`, `Set-Cookie … Max-Age=0`, `no-store`; cookie antigua → 307 `/login`.
- **H6 en ejecución**: build sin `NEXT_PUBLIC_SITE_URL` + `next start` → aviso `[configuración] NEXT_PUBLIC_SITE_URL falta…` en el log (2 veces en todo el proceso, ver H8), las páginas funcionan. Con la variable definida (E2E y build https): ningún aviso. Build sin ninguna variable: compila sin avisos (en ejecución falla antes por `MissingSupabaseEnvError`, comportamiento previo esperado).
- Log de los servidores manuales: 0 errores.

#### Comprobación automática del log del servidor E2E
- Detecta errores reales: con el fix H2 quitado, 94 errores y exit 1 (reproducido). La detección funciona con los códigos ANSI de la salida local.
- Lista de tolerados cerrada: una sola expresión anclada al inicio de línea para el `console.warn` de `@supabase/ssr` (cookie no decodificable); las 9 líneas de pila que siguen a cada aviso no contienen `Error` y no cuentan. Un mensaje distinto de `@supabase/ssr` con `Error` sí cuenta (test unitario). No oculta errores reales en la práctica.
- Sin secretos en `test-logs/` (ver tabla). El log se trunca al inicio de cada ejecución.
- CI: `web-server.mts` solo usa módulos `node:` y anotaciones de tipo borrables; ejecutado aquí con Node 24.14.1 (CI fija Node 24). En CI el `webServer` hereda `NODE_ENV=test` y las variables de Supabase; los reintentos (`retries: 2`) no ocultan errores del servidor porque el log es de toda la ejecución.

### Criterios de aceptación
- [x] H1: registro con la misma respuesta neutra visible para email nuevo, ya confirmado, pendiente y 429 — prueba manual (7 casos, respuesta idéntica en estado, mensaje, URL, cabeceras y cuerpo), integración (`sin enumeración de cuentas`, 2 tests), regresión E2E de la iteración 1 y la nueva de esta iteración pasan; §4.4 corregido y fiel al comportamiento observado.
- [x] H2: 0 errores (0 `Date.now()`) en el log del servidor de producción en las 3 ejecuciones E2E; solución `await connection()` (documentación de Next 16.4.6, «Fix synchronous IO»); la comprobación automática detecta su ausencia.
- [x] H3: `Secure` con HTTPS (verificado) y sin él en http; `SameSite=Lax`; sin `HttpOnly` por incompatibilidad real con `createBrowserClient` de `@supabase/ssr` 0.12.7 (`DEFAULT_COOKIE_OPTIONS.httpOnly: false`, usa `document.cookie`, verificado en `node_modules`), decisión y mitigaciones en §4.3/§4.8; el cliente de navegador no lo usa ninguna pantalla (grep).
- [x] H4 y H5: riesgos residuales aceptados y documentados con precisión en §4.8 (coinciden con lo comprobado en la iteración 1).
- [x] H6: aviso explícito en producción si falta o no es válida (verificado en ejecución); build de CI y E2E sin romperse ni avisar; tests unitarios en `site-url.test.ts`.
- [x] Registro, login, logout, recuperación, sesión persistente y renovación, rutas protegidas e invitados, layout, validación/UX — E2E 37/0 y pruebas manuales.
- [x] Revisión de seguridad: identidad en servidor (`getUser`), cookies, renovación, sesiones inválidas, open redirect, CSRF del logout, secretos fuera del frontend y de los logs, sin enumeración en login/recuperación/registro (salvo el canal de tiempo, H7), RLS intacto (integración 157/0, pgTAP 34), callbacks y bypass (sin cambios desde la iteración 1).
- [x] Quality Gates de la etapa (§2): lint, format:check, typecheck, test, test:coverage, test:db, test:integration ×2, test:e2e ×2 (+1 con el test nuevo), build (con y sin variables) en verde.

### Hallazgos
- [H7][menor] `src/features/auth/actions.ts` (`register`) — Canal de tiempo en el registro: un email nuevo tarda 209–352 ms (Supabase hashea la contraseña y envía el correo) y uno existente o pendiente repetido 103–146 ms. Permite inferir con muestras repetidas si una cuenta existe, aunque la respuesta visible sea idéntica. Es una limitación del propio Supabase Auth; mitigada por los límites de peticiones de Auth en producción.
  Reproducción: medir el tiempo de la Server Action de `/register` con un email nuevo y con `ana@example.test`.
  Esperado: tiempos indistinguibles / Obtenido: diferencia de unos 100–200 ms.
  Sugerencia: documentarlo como riesgo residual en ARCHITECTURE §4.8 (no se pide relleno de tiempo).
- [H8][menor] `src/lib/site-url.ts` y ARCHITECTURE §4.8 — El aviso se emite "una vez por proceso" según la documentación, pero en `next start` aparece 2 veces (el proxy y el servidor de la app cargan instancias separadas del módulo). Solo afecta a la precisión del texto.
  Sugerencia: decir "una vez por instancia del módulo (proxy y servidor)" o aceptarlo.
- [H9][menor] `src/features/auth/errors.ts` (`getRegisterOutcome`) — Un 429 de alcance global (p. ej. el límite de envío de correos del proyecto, 2/h con el SMTP incluido o 30/h con SMTP propio) hace que todos los registros nuevos vean el mensaje de éxito sin recibir el correo y sin ningún rastro en el servidor. La consecuencia la aceptó el Orchestrator; el problema es solo que no se puede detectar en operación.
  Sugerencia: registrar en el servidor un aviso con el `code` (sin email ni otros datos personales, y sin la palabra `Error` para no activar la comprobación de los E2E), o dejarlo para la etapa 10.
- [H10][menor] `tests/e2e/global-teardown.ts` — Si `purgeE2EAccounts` y `checkServerLog` fallan a la vez, la excepción del bloque `finally` oculta la de la limpieza. Es un detalle de diagnóstico.

Ninguno bloquea.

### Tests añadidos
- `tests/e2e/testing-regressions.spec.ts`: nuevo test "repetir el registro de una cuenta pendiente de confirmar responde igual (también con 429)". Registra el mismo email nuevo 3 veces por la interfaz y comprueba que se muestra el mismo mensaje neutro, sin alertas y sin redirección. Pasa. El test H1 de la iteración 1 se mantiene sin cambios y pasa.

### Archivos modificados por Testing
- `tests/e2e/testing-regressions.spec.ts` (test añadido)
- `docs/test-reports/etapa-03-authentication-iter-2.md` (este informe)
- `src/lib/supabase/server.ts`: modificado solo de forma temporal para la mutación que pidió el Orchestrator y restaurado byte a byte (`sha256sum -c` OK)
