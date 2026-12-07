## Informe Testing
Veredicto: FAIL
Tarea: 3.1 — Autenticación (Etapa 3), issue GitHub #6
Iteración: 1
Rama revisada: feature/03-authentication
Commit base (HEAD): 781bcdf (= develop) — Estado del árbol: cambios sin commit (entrega de Develop: configuración, `src/**` de autenticación, layout, UI, plantillas de Supabase, tests y documentación; `CLAUDE.md` y `docs/ROADMAP.md` del Orchestrator) + 2 archivos de test de Testing + este informe.

Fecha: 2026-12-02. Entorno: Windows 11, Node 24, Docker; Supabase local (API 127.0.0.1:54321, Mailpit 127.0.0.1:54324) con confirmación de correo activada.

### Comprobaciones ejecutadas (salida real)
| Comando | Resultado | Detalle |
|---|---|---|
| `git branch --show-current` | OK | `feature/03-authentication` |
| `git status` | OK | Solo cambios sin commit coherentes con el handoff (20 `M`/`D`, nuevos en `src/app/(app)`, `(auth)`, `auth/`, `src/features/auth`, `src/components/{layout,shared,ui}`, `src/lib/site-url.ts`, `src/lib/supabase/proxy.ts`, `src/proxy.ts`, `supabase/templates/`, tests) |
| `git log --oneline develop..HEAD` | OK | Vacío (sin commits en la rama) |
| `git rev-parse main` / `develop` / `HEAD` | OK | main = 04cda6f01e31… (coincide con el brief); develop = HEAD = 781bcdf |
| `git diff develop main --stat` | OK | 44 archivos: es la etapa 2 integrada en develop y aún no en main (esperado según el brief) |
| `git diff develop...HEAD --stat` / `git diff --stat` | OK | Primero vacío; segundo: 19 archivos rastreados modificados + nuevos sin rastrear, todos dentro del alcance |
| `git ls-files \| grep -E '(^\|/)\.env'` | OK | Solo `.env.example` y `.env.test.example` (sin valores; solo se añade `MAILPIT_URL=` vacío) |
| Búsqueda de secretos en el diff (incluidos archivos nuevos) | OK | Sin `eyJ…`, `sb_secret_`, claves publicables reales, `service_role` en uso ni los valores locales de `SECRET_KEY`/`SERVICE_ROLE_KEY`/`JWT_SECRET` (comparación literal) |
| `npm ci` | OK | 636 paquetes, 0 vulnerabilidades |
| `npx supabase db reset` | OK | Migración + seed aplicados (al inicio y al final) |
| `npm run lint` | OK | exit 0 |
| `npm run format:check` | OK | "All matched files use Prettier code style!" |
| `npm run typecheck` | OK | exit 0 |
| `npm run test` | OK | Develop: 14 archivos, 290/0. Con el test de Testing: 15 archivos, 342/0 |
| `npm run test:coverage` | OK | 100 % líneas (104/104), statements (129/129), ramas (101/101), funciones (21/21). Incluye `src/lib/domain/**` (vacío) y `src/features/auth/{schemas,routes,errors}.ts`, `src/lib/site-url.ts` (4 archivos) |
| `npm run test:db` | OK | pgTAP 34 tests, PASS |
| `npm run test:integration` (1.ª) | OK | 6 archivos, 155/0; limpieza inicio 0, fin 18; conteos antes 2 usuarios / 8/13/13, después 2 / 8/13/13 |
| `npm run test:integration` (2.ª, sin reset) | OK | 6 archivos, 155/0; limpieza inicio 0, fin 18; conteos 2 / 8/13/13 |
| `npm run test:e2e` (1.ª, suite de Develop) | OK con hallazgo | 35 passed / 0 failed / 0 flaky; limpieza fin 16; **90 errores `Error: Route "…": Next.js encountered the unstable value Date.now() while prerendering` en el log del servidor** (H2) |
| `npm run test:e2e` (2.ª, suite de Develop) | OK con hallazgo | 35/0/0; limpieza fin 16; 93 errores `Date.now()` en el log del servidor |
| `npx playwright test tests/e2e/testing-regressions.spec.ts` | ERROR (esperado) | 1 failed: el test de regresión de H1 falla con el código actual |
| `npm run test:e2e` (3.ª, con el test de Testing) | ERROR | 35 passed (Develop) / 1 failed (regresión H1) / 0 flaky; exit 1 |
| `npm run build` (NODE_ENV=test, `.env.test.local`) | OK | Compila; `/dashboard`, `/subscriptions`, `/categories`, `/payments`, `/` dinámicas; `/reset-password` PPR; `/login`, `/register`, `/forgot-password` estáticas |
| Secretos en bundle (`.next/static`, `.next/server`) y HTML servido | OK | 0 apariciones de `SECRET_KEY`, `SERVICE_ROLE_KEY` y `JWT_SECRET` locales, ni de `service_role`/`sb_secret_`. La clave publicable tampoco aparece en el cliente (no se usa el cliente de navegador) |
| Contraseñas/tokens en logs | OK | Logs de integración, de `next start` y del informe de Playwright (descomprimido): sin contraseñas reales ni `token_hash` reales (solo valores ficticios de casos inválidos como `secreta-123` o `enlace-inventado`) |
| Validación del YAML de CI | OK | Parseado (`yaml`): jobs `quality`, `integration`, `e2e`; sin `if` en integration/e2e; Mailpit no excluido; `MAILPIT_URL` existe en `supabase status -o env`; el enmascarado cubre `ANON_KEY`, `JWT_SECRET`, `PUBLISHABLE_KEY`, `SECRET_KEY`, `SERVICE_ROLE_KEY`. Ejecución en GitHub: pendiente del PR (`actionlint` no instalado) |
| Pruebas manuales contra `next start` (curl + scripts Playwright/supabase-js) | Ver criterios y hallazgos | Detalle abajo |
| Estado final | OK | `db reset`, 2 usuarios / 8/13/13; sin servidor en :3000; sin `.env.local`; sha256 de `.env.test.local` igual antes y después (`4a342605…c2f593`) |

#### Pruebas manuales de seguridad (resumen de resultados reales)
- Anónimo: `/` y `/dashboard` → 307 `/login`; `/subscriptions`, `/payments`, `/categories/x` → 307 `/login?next=…`; todas con `Cache-Control: private, no-cache, no-store, max-age=0, must-revalidate`. `/login`, `/register`, `/forgot-password` 200 (estáticas, `s-maxage`, sin datos privados). `/auth/signout` GET 405.
- Bypass del proxy: `x-middleware-subrequest` (`middleware`, `proxy`, `src/proxy` ×5), `RSC: 1`, `Next-Router-Prefetch`, `HEAD`, `POST` → nunca contenido privado (307/405). Petición RSC real capturada con sesión y repetida sin cookie (y con `x-middleware-subrequest`) → 307 `/login?next=…`. `/Dashboard`, `/%64ashboard`, `/dashboard%2F` → 404.
- Con sesión: privadas 200 `no-store`; `/login` y `/register` → `/dashboard`; `/login?next=/payments` → `/payments`; RSC privadas `no-store`.
- Open redirect, 29 variantes en `/login?next=` con sesión (`//evil.com`, `/\evil.com`, `%2F%2Fevil.com`, `https://evil.com`, `javascript:`, `/dashboard/../..//evil`, espacios, tabulaciones, mayúsculas, unicode, `///`, `/%09/`, `http:evil.com`, `@`, …) → siempre `/dashboard`; legítimas (`/payments`, `/subscriptions/new`, `/payments/x/y`) conservadas. En la Server Action de login (campo `next` inyectado y llamada directa: `x-action-redirect: /dashboard`) y en `/auth/confirm?next=` con `token_hash` reales de Mailpit: siempre `/dashboard`; en recuperación siempre `/reset-password`. Enlace reutilizado → `/login?notice=link-invalid`.
- Logout: Origin ajeno, `null` y `http://localhost:3000.evil.com` → 403 y la sesión sigue; mismo origen → 303 `/login?notice=signed-out`, `Set-Cookie … Max-Age=0`, `no-store`. Cookie antigua tras logout → `/login` (documento y RSC) y borrado de la cookie.
- Cookies manipuladas (JWT con `sub`/email de otro usuario, `alg: none`, basura, tokens inventados con `expires_at` futuro) → 307 `/login`, sin datos de ana. Bruno solo ve su email.
- Server Actions sin sesión: `updatePassword` directo (en `/reset-password` y en `/dashboard`) → "El enlace no es válido…", sin cambios; una acción enviada a `/dashboard` no renderiza la página. Origin ajeno en Server Action → rechazado por Next ("Invalid Server Actions request").
- Enumeración: login (existente con contraseña mala vs inexistente) → mismo mensaje; recuperación (existente vs inexistente) → mismo mensaje; **registro (existente vs nuevo) → mensajes distintos (H1)**.
- Cambio de contraseña: revoca los refresh tokens de las demás sesiones (su access token sigue válido hasta caducar, ≤ 1 h).
- Cookie de sesión `sb-127-auth-token`: `Path=/`, `SameSite=Lax`, `Max-Age` 400 días, **sin `HttpOnly` ni `Secure`** (H3); nada en `localStorage`/`sessionStorage`.

### Criterios de aceptación
- [ ] Registro, login y logout funcionan con mensajes en español — login y logout OK (E2E y manual). El registro funciona, pero **revela si el email ya está registrado** (H1), lo que incumple RF-01.1 y el requisito de seguridad del usuario.
- [x] Rutas protegidas redirigen a `/login` sin sesión; `/login` y `/register` redirigen a `/dashboard` con sesión — curl anónimo y con sesión; E2E `auth-protection`.
- [x] La sesión persiste al recargar — E2E `auth-session` (3 ejecuciones); cookies con `Max-Age`, nada en `localStorage`.
- [x] Esquemas de auth validados con Zod y testeados — `auth-schemas.test.ts`; cobertura del 100 %; validación en el servidor comprobada con llamadas directas a las acciones.
- [ ] E2E de autenticación pasa — los 35 E2E de Develop pasan 3 veces sin flaky, pero el E2E de regresión de H1 falla y H2 genera errores de servidor en cada render autenticado.
- [x] Sin open redirect, sin bypass del proxy, identidad en servidor, logout con CSRF, sesión antigua inválida, RLS intacto (integración 155/0, pgTAP 34).
- [x] Sin secretos en repositorio, bundle, HTML ni logs; separación de entornos (`NODE_ENV=test`, guardia); CI con integración y E2E obligatorios (validado localmente).
- [ ] Sin errores internos — H2.

### Hallazgos
- [H1][bloqueante] `src/features/auth/actions.ts` (`register`, `if (error) return { ok: false, error: getAuthErrorMessage(error, "register") }`) + `src/features/auth/errors.ts` (rama `register`) — Enumeración de cuentas en el registro. Con la confirmación de correo activada, Supabase Auth responde `user_already_exists` (422) a un email ya registrado y confirmado (comprobado con `ana@example.test` y con una cuenta creada y confirmada por el flujo real). La acción devuelve entonces "No se ha podido completar el registro. Si ya tienes una cuenta, inicia sesión o recupera tu contraseña." mientras que un email nuevo recibe "Te hemos enviado un correo de confirmación…". Además, repetir el registro de una cuenta pendiente de confirmar dentro de `max_frequency` (1 s en local, 60 s por defecto en producción) devuelve `over_email_send_rate_limit` (429) → "Has realizado demasiados intentos…", también distinto de un email nuevo. `ARCHITECTURE.md` §4.4 afirma que "Supabase devuelve un usuario ofuscado" y que no se revelan cuentas: no es cierto con esta configuración.
  Reproducción: crear y confirmar una cuenta; en `/register` enviar ese email con una contraseña válida (o `npx playwright test tests/e2e/testing-regressions.spec.ts`).
  Esperado: el mismo mensaje de éxito neutro que para un email nuevo ("Te hemos enviado un correo de confirmación…") / Obtenido: alerta "No se ha podido completar el registro. Si ya tienes una cuenta…".
  Sugerencia: en `register`, tratar `user_already_exists`/`email_exists` (y los 429 de envío de correo, como ya hace `requestPasswordReset`) como éxito con el mensaje neutro; mantener los mensajes propios solo para `weak_password`, `signup_disabled` y fallos 5xx. Corregir `ARCHITECTURE.md` §4.4 y añadir un test de integración del código que devuelve Supabase para un email existente. No modificar el test de regresión.
- [H2][mayor] `src/features/auth/session.ts` (`getCurrentUser` → `createClient()` → `supabase.auth.getUser()`) — En el build de producción (`next start`), cada render autenticado de `/dashboard`, `/subscriptions`, `/categories`, `/payments` y `/reset-password` registra `Error: Route "/…": Next.js encountered the unstable value Date.now() while prerendering` (pila `__loadSession` → `_useSession` → `_emitInitialSession` de supabase-js). 90 y 93 errores en las dos ejecuciones E2E; con curl, +1 por petición con sesión; 0 sin sesión. `node_modules/next/dist/docs/01-app/02-guides/migrating-to-cache-components.md` (l. 101) indica que esta E/S síncrona hay que corregirla ("It can't be deferred") y que `instant = false` no la resuelve. Las páginas se sirven bien, pero los logs de producción tendrán un error en cada navegación privada (ocultando errores reales) y no se cumple "sin errores internos".
  Reproducción: `npm run build` y `next start` con `.env.test.local`; iniciar sesión y pedir `/dashboard` → el log del servidor muestra el error.
  Esperado: log del servidor sin errores en navegaciones válidas / Obtenido: un `Error: Route …` por petición autenticada.
  Sugerencia: marcar la lectura de la sesión como dinámica antes de crear el cliente (p. ej. `await connection()` de `next/server` en `getCurrentUser`, o al inicio de `createClient`), comprobar que el log de `next start` queda limpio y que se mantiene la protección. No hay test automatizable desde las rutas de Testing (Playwright no expone el stdout del `webServer`); se verificará leyendo el log de `npm run test:e2e`.
- [H3][menor] `src/lib/supabase/server.ts`, `src/lib/supabase/proxy.ts` — La cookie de sesión usa los valores por defecto de `@supabase/ssr`: sin `HttpOnly` (legible por JavaScript aunque ninguna pantalla usa el cliente de navegador) y sin `Secure` en ningún entorno (en producción HTTPS debería llevarlo). `SameSite=Lax` correcto. No está documentado en `ARCHITECTURE.md` §4.3.
  Sugerencia: `cookieOptions` con `httpOnly: true` y `secure` cuando la URL del sitio sea https, en ambos clientes de servidor; o documentar la decisión. El usuario pidió revisar "HttpOnly/SameSite/Secure según entorno": el Orchestrator decide si exigirlo.
- [H4][menor, observación] `/reset-password` acepta cualquier sesión válida (ARCHITECTURE §4.8). Evaluación: no es un riesgo nuevo. Con `secure_password_change = false`, cualquier sesión ya puede cambiar la contraseña con la API de Auth (`updateUser`). El cambio revoca los refresh tokens de las otras sesiones (comprobado). Riesgo residual: quien tenga acceso momentáneo a una sesión abierta puede cambiar la contraseña sin conocer la actual. Mitigación opcional en producción: `secure_password_change`/reautenticación.
- [H5][menor, observación] Logout con `scope: "local"`: no cierra otros dispositivos y el access token de la sesión cerrada sigue siendo un JWT válido para PostgREST hasta caducar (≤ 1 h). La app rechaza la cookie antigua (getUser comprueba la sesión). Documentado; aceptable.
- [H6][menor] `src/lib/site-url.ts` — Si en producción falta `NEXT_PUBLIC_SITE_URL`, se usa `http://localhost:3000` sin aviso en `emailRedirectTo`/`redirectTo`. El impacto es bajo porque las plantillas usan `{{ .SiteURL }}`. Sugerencia: documentarlo en la etapa 10 o fallar de forma explícita en producción.

CSRF de Server Actions: Next rechaza un `Origin` ajeno (comprobado). Logout: comprobación de `Origin` correcta. `Origin` ausente se acepta (no es un navegador; aceptable).

### Tests añadidos
- `tests/e2e/testing-regressions.spec.ts`: regresión H1. Registrar un email ya confirmado debe responder igual que un registro nuevo. **Falla ahora** (1 failed).
- `tests/unit/testing-auth-redirects.test.ts`: 52 casos. 40 variantes de open redirect pedidas por el usuario sobre `parseSafeRedirectPath`, `getSafeRedirectPath` y `buildLoginPath`; destinos internos aceptados; orígenes ajenos en `isSameOriginRequest`. Pasa (cubre casos límite que no se habían probado).

### Archivos modificados por Testing
- `tests/e2e/testing-regressions.spec.ts` (nuevo)
- `tests/unit/testing-auth-redirects.test.ts` (nuevo)
- `docs/test-reports/etapa-03-authentication-iter-1.md` (este informe)
