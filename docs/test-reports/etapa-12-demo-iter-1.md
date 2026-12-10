## Informe Testing
Veredicto: PASS
Tarea: Etapa 12 — Modo demo (portafolio), issue #45
Iteración: 1
Rama revisada: feature/12-demo-mode
Commit base (HEAD): 9937b79 — Estado del árbol: cambios sin commit (entrega de Develop: migración `20261210120000_demo_mode.sql`, `src/features/demo/`, cambios de auth y layout, `supabase/config.jsonc`, `vitest.config.mts`, tests y documentación; además, los archivos de Testing listados al final)

### Comprobaciones ejecutadas (salida real)
| Comando | Resultado | Detalle |
|---|---|---|
| `git branch --show-current` | OK | `feature/12-demo-mode` |
| `git status` | OK | Solo cambios coherentes con el handoff, más los de Testing |
| `git log --oneline develop..HEAD` | OK | Vacío: HEAD = develop = `9937b79`; todo está sin commit |
| `git rev-parse main` / `git diff develop main --stat` | OK (con observación H3) | La rama local `main` = `12a8f43` está desactualizada (`origin/main` = `47078d0`). `git diff develop main` no está vacío solo por eso: `main` es ancestro de `develop` y `git diff develop origin/main --stat` sale vacío. Nada se ha commiteado en `main` |
| `git diff develop...HEAD --stat` / `git diff --stat` | OK | Vacío / 22 archivos de Develop (+277 −42) más 9 archivos nuevos sin seguimiento |
| `git ls-files \| grep -E '(^\|/)\.env'` | OK | Solo `.env.example` y `.env.test.example` |
| `npm ci` | OK (exit 0) | found 0 vulnerabilities |
| `npm run lint` | OK (exit 0) | — |
| `npm run typecheck` | OK (exit 0) | — |
| `npm run format:check` | OK (exit 0) | «All matched files use Prettier code style!» (también tras los cambios de Testing) |
| `npm run test` | OK (exit 0) | 66 archivos, 1729 passed |
| `npm run test:coverage` | OK (exit 0) | Líneas 100 %, sentencias 99,7 %, ramas 97,85 %; `src/features/demo/messages.ts` al 100 % |
| `npx supabase db reset` | OK (exit 0) | Migraciones (8) y seed aplicados |
| `npx supabase db lint --fail-on warning` | OK (exit 0) | «No schema errors found» |
| Tipos al día (`supabase gen types` en el scratchpad + Prettier + `diff` con `src/types/database.ts`) | OK | Idénticos. No se usó `npm run db:types` para no escribir en `src/` |
| `npm run test:db` | OK (exit 0) | 5 archivos, 173 tests, Result: PASS (`demo_mode.test.sql` ok) |
| `npm run test:integration` | OK (exit 0) | 23 archivos, 420 passed; limpieza al final: 64 cuentas |
| `npm run build` | OK (exit 0) | — |
| `E2E_BASE_URL=http://localhost:3201 npm run test:e2e` | OK (exit 0) | 207 passed (4,1 min): 197 de Develop + 10 de `demo-security.spec.ts`. Log del servidor: 0 errores, 14 avisos esperados. Sin nada en paralelo |
| `npm run test:dev` (1.ª, sin el test nuevo) | OK (exit 0) | 9 passed; log de `next dev`: 0 errores e insights |
| `npm run test:dev` (2.ª, con el test de la sesión demo) | OK (exit 0) | 10 passed (3,9 min), incluido «sesión demo: «Probar demo», rutas privadas con el aviso y «Crear una cuenta» (etapa 12)»; log de `next dev`: 0 errores e insights |
| `npm audit --omit=dev` | OK (exit 0) | found 0 vulnerabilities |
| Gitleaks (`ghcr.io/gitleaks/gitleaks:latest dir --redact`) sobre los 36 archivos modificados o nuevos | OK (exit 0) | «no leaks found» |
| grep de secretos en `git diff` y en los archivos nuevos | OK | Solo menciones documentales de `service_role` y los `revoke … service_role` de la migración |
| Datos demo reales (transacción deshecha con `psql` como `postgres` en el Supabase local) | OK | `create_demo_data()` → `t`; 33 pagos; renovaciones a −10 (ChatGPT, vencida), +4, +12, +20, +31, +45 y +75 días de hoy; pausada a −66 y cancelada a −104 |

### Criterios de aceptación
- [x] Botón «Probar demo» en el login con `signInAnonymously` que lleva al dashboard con datos relativos a hoy. Evidencia: `src/features/demo/actions.ts`; E2E `demo.spec.ts` (login y registro → dashboard con 84,21 €/mes y 1010,52 €/año, próximas renovaciones, gráfico y últimos pagos); integración (fechas ≤ hoy y pagos recientes); consulta real de las fechas relativas.
- [x] La carga solo funciona para anónimos, es idempotente y no afecta a otros usuarios; aislamiento por RLS. Evidencia: pgTAP (rechazos con claim y `auth.users` en todas las combinaciones, sin `sub`, `anon` → 42501, sin datos en otras cuentas); integración (cuenta registrada → `not_anonymous`, idempotencia también con llamadas simultáneas, aislamiento entre dos demos y frente a una cuenta registrada).
- [x] Aviso visible de modo demo. Evidencia: E2E (región «Modo demo» con el texto de 24 h en todas las páginas y tras recargar; axe en claro y oscuro; 375 px).
- [x] Limpieza programada solo de anónimos de más de 24 h, en cascada y no ejecutable por `anon` ni `authenticated`. Evidencia: pgTAP (tarea `17 * * * *` activa como `postgres`; límites de 23 h 59 min y 24 h 1 min; cascada; registrados intactos; 42501 para `anon` y `authenticated`); integración (PostgREST 404/406).
- [x] Sin `service_role`; límite de tasa de anónimos configurado. Evidencia: diff y Gitleaks; `supabase/config.jsonc` → `anonymous_users: 300` en local; el valor de producción (30) está documentado como paso pendiente (DEPLOYMENT §15). Valoración del diseño en H1.
- [x] Pruebas unitarias, de integración, pgTAP y E2E. Evidencia: ejecutadas arriba, todas en verde.
- [x] Documentación (README, ARCHITECTURE §15 y D19, DEPLOYMENT §15, SECURITY_REVIEW §12 y ADR-15). Revisada: no afirma nada como hecho en producción (DEPLOYMENT §15: «NO aplicado»). Imprecisión menor en H2.
- [x] Quality Gates completos en verde. Evidencia: tabla anterior.

### Hallazgos
- [H1][menor] `src/features/demo/actions.ts:45` (`signInAnonymously` en la Server Action) — Límite de tasa compartido, valoración pedida en el brief.
  Reproducción (razonada; no se ha ejecutado nada contra producción): en producción Supabase ve la IP de salida de Vercel. Unas 30 peticiones por hora a la Server Action, sin cookies (las puede enviar un script desde una sola IP), agotan `anonymous_users = 30`, y durante esa hora ningún visitante puede iniciar una demo.
  Esperado: un tope por visitante, o al menos que la indisponibilidad quede documentada como riesgo aceptado. / Obtenido: la indisponibilidad está documentada (ADR-15, ARCHITECTURE §15.4, DEPLOYMENT §15, SECURITY_REVIEW §12) y el impacto se limita al modo demo. Las cuentas registradas, la BD y el plan Free quedan protegidos: el tope acota el volumen. Por eso es aceptable para un portafolio y no bloquea. Matiz: no es exactamente «global», porque Vercel puede salir por varias IP; no está verificado.
  Sugerencia (para el Orchestrator y el usuario, antes de activar el modo demo en producción): (a) llamar a `signInAnonymously` desde el cliente de navegador, con lo que el límite pasa a ser por IP del visitante; el origen de Supabase ya está en `connect-src`, así que la CSP no cambia, y la RPC puede seguir en la Server Action. A cambio, el volumen total ya no tiene tope. (b) O Turnstile o CAPTCHA de Supabase Auth, que es la mitigación que Supabase recomienda para los anónimos. Si se mantiene el diseño actual, basta con conservar la nota.
- [H2][menor] `supabase/migrations/20261210120000_demo_mode.sql:31` — El comentario dice que los errores de la RPC se traducen «en `src/features/demo/errors.ts`», pero ese archivo no existe. `startDemo` (`src/features/demo/actions.ts:50-53`) convierte cualquier error de la RPC en `DEMO_ERROR_MESSAGES.dataFailed`.
  Reproducción: `ls src/features/demo` → `actions.ts`, `components/`, `messages.ts`.
  Esperado: comentario exacto. / Obtenido: referencia a un módulo inexistente.
  Sugerencia: corregir el comentario («todos se muestran como `dataFailed` en `src/features/demo/actions.ts`»). La migración todavía no está aplicada en producción, así que se puede editar.
- [H3][menor, observación de entorno] La rama local `main` está desactualizada (`12a8f43`; `origin/main` = `47078d0`). Por eso `git diff develop main --stat` no sale vacío; con `origin/main` sí sale vacío.
  Sugerencia: que el Orchestrator ejecute `git fetch origin main:main` antes de la integración (igual que H4 de la etapa 11). No afecta a la entrega.

Observaciones sin hallazgo:
- `isSameOriginRequest` acepta las peticiones sin `Origin`. El comportamiento es anterior a la etapa 12 y los navegadores envían `Origin` en un POST de otro origen. Con `next=register` el impacto no cambia: solo se elige entre el login y el registro.
- Las fechas de ejemplo se calculan restando meses a `hoy + N` y toman el día resultante como ancla. Cuando el mes de inicio es más corto (31 → 30/28), la renovación «a +4 días» puede caer 1-3 días antes. Sigue dentro de los próximos 7 días; aceptable.
- `test:dev` no recorría una sesión demo (layout con aviso, Server Action `startDemo`). Testing lo ha cubierto (ver «Tests añadidos»).

### Tests añadidos
- `tests/e2e/demo-security.spec.ts` (10 tests):
  - POST `/auth/signout` con `next=register` desde otro origen → 403, y la sesión demo sigue viva;
  - `next` = URL absoluta, `//host`, `/register`, `REGISTER`, ` register` o `/dashboard` → 303 a `/login?notice=signed-out` (sin open redirect) y sesión cerrada;
  - `next=register` en la query (no en el formulario) se ignora;
  - `next=register` del mismo origen → `/register`, con `Cache-Control: no-store`;
  - `/reset-password` con una sesión demo muestra «enlace no válido» y no muestra el formulario.
- `tests/dev/dev-validation.spec.ts`: test «sesión demo», en modo dev. Cubre «Probar demo» desde el login, la navegación cliente por las rutas privadas con el aviso, `/reset-password` y «Crear una cuenta», sin errores ni insights de Next.js.

### Archivos modificados por Testing
- `tests/e2e/demo-security.spec.ts` (nuevo)
- `tests/dev/dev-validation.spec.ts`
- `docs/TESTING_GUIDELINES.md`:
  - §1.1: limpieza de los anónimos sin email;
  - §2: fila de la etapa 12;
  - §3: «Modo demo» y el caso demo de «Modo dev».
- `docs/SECURITY_REVIEW.md` §12: estado revisado por Testing y valoración del límite de tasa.
- `docs/test-reports/etapa-12-demo-iter-1.md` (este informe)

Estado final del entorno: BD local en estado de seed (auth.users 2, 0 anónimos; categorías/suscripciones/pagos 20/13/13; las limpiezas de E2E y `test:dev` borraron las cuentas y los anónimos de la suite; la consulta de datos demo se hizo en una transacción deshecha). Ningún servidor de Next en marcha. El Supabase local sigue arrancado, como estaba al empezar.
