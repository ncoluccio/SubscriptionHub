## Informe Testing
Veredicto: PASS
Tarea: 10.2 «Documentación de producción y versión 1.0.0» y verificación independiente de producción (fase C)
Iteración: 1
Rama revisada: feature/10-production-release
Commit base (HEAD): d0d04ac (= `develop`; `origin/main` = `d28a362`, PR #36). Estado del árbol: cambios sin commit de Develop (`CHANGELOG.md`, `README.md`, `docs/ARCHITECTURE.md`, `docs/DEPLOYMENT.md`, `docs/PRODUCTION_CHECKLIST.md`, `package.json`, `package-lock.json`, `supabase/config.jsonc`), del Orchestrator (`docs/DEVELOPMENT_LOG.md`, no revisado como entrega) y de Testing (ver al final).

Verificación de producción **solo de lectura**:
- sin registro, sin login con cuentas y sin cambios de configuración;
- sin credenciales demo (no las tengo ni las he pedido);
- ninguna suite que escriba ni pruebas de carga contra producción.

En Supabase solo he usado `db query --read-only`, `db lint` y `config diff`; según su `--help`, `config diff` es de solo lectura. En local no he usado el puerto 3000 ni he leído `.env.local` ni `.env.test.local`. No queda ningún servidor en marcha. La configuración temporal de `config diff` estaba en el scratchpad y ya está borrada.

### Comprobaciones ejecutadas (salida real)
| Comando | Resultado | Detalle |
|---|---|---|
| `git branch --show-current` / `status` / `log develop..HEAD` / `ls-files .env` | OK | Rama correcta. `develop..HEAD` vacío: todo sin commit. Solo hay plantillas `.env*` rastreadas. `.gitignore` sin cambios. `.vercel` y `.env.local` están ignorados |
| `git ls-remote origin` | OK | `main` = `d28a362`, `develop` = `d0d04ac`. El `main` local (`04cda6f`) está desactualizado, pero solo es la referencia local; no hay cambios en `main` fuera de lo autorizado |
| `npm run lint` / `typecheck` / `format:check` | OK (0/0/0) | También después de añadir el test de Testing |
| `npm run test` | OK (0) | 1676 tests |
| `npm run build` | OK (0) | — |
| Versión | OK | `package.json`, `package-lock.json` y `packages[""]` = `1.0.0` |
| `SMOKE_BASE_URL=https://subscriptionhub-app.vercel.app npm run test:smoke` (sin cuenta demo) | OK (0) | Antes de mi test: 6 pasan y 1 se omite (cuenta demo). Con él: 7 pasan y 1 se omite |
| `curl -sI https://…/login` | OK | 200, con HSTS `max-age=63072000; includeSubDomains; preload` y CSP con `connect-src 'self' https://<ref>.supabase.co`, `frame-ancestors 'none'` y `object-src 'none'`. Están `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy` y `Permissions-Policy`; no hay `X-Powered-By` |
| `curl` a HTTP | OK | 308 a https |
| `curl` a rutas sin sesión | OK | `/` y `/dashboard` responden 307 a `/login`. `/subscriptions`, `/payments`, `/categories` y el detalle responden 307 a `/login?next=…`. `/no-existe` responde 404 |
| URL generada del despliegue (`subscriptionhub-g7whcnw32-…vercel.app/login`) | OK | 302 a `vercel.com/sso-api`, es decir, protegida |
| Consola en `/login`, `/register`, `/forgot-password` y selector de tema (test nuevo `tests/smoke/testing-console.spec.ts`) | OK (0) | 0 violaciones de CSP y 0 errores de consola |
| `npx vercel api /v9/projects/subscriptionhub-app` (GET) | OK | Ver detalle debajo de la tabla |
| `npx vercel ls subscriptionhub-app` y `vercel api /v6/deployments` (GET) | OK | Un único despliegue, `production`, READY, rama `main`, commit `d28a362`. El repositorio se vinculó el 07/12 a las 19:33Z y la última subida a `develop` fue el 05/12, así que todavía no ha habido ninguna subida a otra rama que permita observar la ausencia de despliegue |
| Documentación de la API de Vercel («Update an existing project», GET) | OK | `framework` (enum con `nextjs`), `nodeVersion` (enum con `24.x`) y `resourceConfig.functionDefaultRegions` (array de string) existen en el esquema del PATCH |
| `gh run view 47904672184` | OK | `push` a `main`, `d28a362`, completed/success; los 3 jobs (quality, integración y E2E) en success |
| `gh repo view --json visibility` | OK | `PUBLIC` |
| `npx supabase db query --remote=<ref> --read-only` | OK | Ver detalle debajo de la tabla |
| `npx supabase db lint --remote=<ref> --schema public --fail-on warning` | OK (0) | «No schema errors found». La CLI inicializa su propio rol de login; es un mecanismo de la CLI y no modifica el esquema |
| `npx supabase config diff --remote=<ref> --workdir <temporal>` con solo `site_url`, `additional_redirect_urls`, `minimum_password_length` y `email.enable_confirmations` | OK | `update: 0`: producción coincide con lo declarado. Las 8 diferencias `remote_only` son valores no declarados que dejan los ajustes por defecto, como `max_frequency` 1m, `otp_length` 8 o TOTP |
| `--help` de los comandos citados en la documentación | OK | Existen `db lint --remote`, `config diff/push --remote --workdir` (push pide confirmación con «No» por defecto y solo envía lo declarado) y `db query --read-only` |
| Gitleaks `git` (todas las refs) y `dir` (`--redact`) | OK con el falso positivo conocido (exit 1) | `git`: 1 coincidencia (`tests/unit/secret-redaction.test.ts`). `dir`: 56, todas en archivos ignorados (`.env.local`, `.env.test.local`, `.next/`) salvo ese falso positivo |
| Búsqueda de credenciales y emails en el diff de los documentos | OK | Solo aparecen `ana@` y `bruno@example.test` (usuarios ficticios del seed, citados como ausentes). No hay claves, tokens, email de la demo ni contraseñas; la ref aparece como `<ref>` |

**Detalle del proyecto de Vercel** (`vercel api /v9/projects/subscriptionhub-app`):
- `framework: nextjs`, `nodeVersion: 24.x`;
- `resourceConfig.functionDefaultRegions: ["fra1"]` y `serverlessFunctionRegion: fra1`;
- `productionBranch: main`, Git `github`;
- `ssoProtection.deploymentType: all_except_custom_domains` (Standard Protection: protege todo salvo los dominios de producción);
- `autoExposeSystemEnvs: true`;
- variables: solo las 3 `NEXT_PUBLIC_*`, con `target: ["production"]`.

**Detalle de la base de datos de producción** (`db query --read-only`):
- RLS y FORCE en `categories`, `subscriptions` y `payments`, con 4 políticas cada una, todas para `authenticated`.
- `anon` y `service_role` no tienen ningún privilegio de tabla ni de columna.
- `authenticated` tiene:
  - en `categories`: SELECT y DELETE de tabla, e INSERT/UPDATE solo de columnas (`user_id`, `name`, `color`);
  - en `subscriptions`: SELECT y DELETE de tabla, e INSERT/UPDATE solo de columnas;
  - en `payments`: solo SELECT.

  Es lo mismo que en local.
- Los 4 triggers están activos (`O`): `on_auth_user_created_default_categories` en `auth.users`, `categories_set_updated_at`, `subscriptions_set_updated_at` y `subscriptions_guard_paid_periods`.
- Funciones de `public` y `private`:
  - todas con `search_path` vacío;
  - solo 2 son SECURITY DEFINER: `register_subscription_payment`, ejecutable solo por `authenticated`, y `private.handle_new_user_default_categories`, sin EXECUTE para la API.
- 7 migraciones, de `20261201120000` a `20261206120000`.
- Datos: 1 usuario (confirmado), 0 usuarios del seed, 10 categorías, 9 suscripciones (7 activas, 1 pausada y 1 cancelada) y 33 pagos. No he leído ningún email.

### Criterios de aceptación
- [x] **Documentación coherente con los hechos**, en los puntos que he podido verificar:
  - URL, proyectos, `fra1`, Node 24.x y framework;
  - variables solo en Production;
  - Standard Protection con la URL de despliegue protegida;
  - 7 migraciones, RLS, políticas, triggers y `db lint`;
  - Site URL, Redirect URL única, confirmación activada y contraseña mínima de 8 (con `config diff`);
  - datos demo 9/33 y ningún usuario del seed;
  - CI de `main` en verde.
- [x] **La limitación del correo es coherente** en README, CHANGELOG, DEPLOYMENT §3, §5.1, §5.3 y §13, ARCHITECTURE §4.6 y §14.1, el comentario de `supabase/config.jsonc` y la checklist §6. Todos dicen lo mismo: plantillas no aplicadas por `entitlement_required`, registro y recuperación por correo no operativos, y como solución un SMTP propio más las plantillas, sin cambios de código.
- [x] **Sin credenciales demo, emails personales, tokens ni claves** en los archivos de Develop.
- [x] **Los comandos citados existen** (`--help`). Los campos del PATCH de Vercel (`framework`, `nodeVersion`, `resourceConfig.functionDefaultRegions`) existen en la API y en el proyecto tienen los valores documentados.
- [x] **Versión `1.0.0`** en `package.json` y en el lockfile. CHANGELOG `[1.0.0] - 2026-12-07`, sin funcionalidades inventadas: lo nuevo es la sección «Producción» y la de limitaciones, y lo he comprobado.
- [x] **Producción, verificación independiente no destructiva:** smoke, cabeceras, HSTS, redirecciones, 404, acceso público, URL de despliegue protegida y consola de las pantallas públicas: todo correcto.
- [x] **Regresión local proporcional en verde.**

### Hallazgos (todos menores, ninguno bloquea)
- **[R1][menor] `docs/PRODUCTION_CHECKLIST.md` §4, fila «CI del push a `main` tras el merge».** Dice «pendiente / No registrado», pero ya es verificable. Acción: poner OK con el run 47904672184 (`push` a `main`, `d28a362`, success; quality, integración y E2E en success).
- **[R2][menor] `docs/PRODUCTION_CHECKLIST.md` §8, fila «Repositorio público sin secretos».** Dice «pendiente», pero se puede marcar OK con esta evidencia:
  - `gh repo view` devuelve `PUBLIC`;
  - `git ls-files` solo rastrea `.env.example` y `.env.test.example`;
  - Gitleaks del 07/12 (git con todas las refs, y dir): solo el falso positivo conocido de `tests/unit/secret-redaction.test.ts`; el resto está en archivos ignorados;
  - `.gitignore` está intacto tras `vercel link`.
- **[R3][menor] `docs/PRODUCTION_CHECKLIST.md` §5, fila de la consola sin violaciones de CSP.** Puede pasar a «OK parcial» para `/login`, `/register`, `/forgot-password` y el cambio de tema: el test nuevo de la smoke da 0 violaciones y 0 errores. Las pantallas privadas (dashboard con gráficos, suscripciones, pagos y categorías) siguen pendientes de comprobación manual con la cuenta demo.
- **[R4][menor] `docs/DEPLOYMENT.md` §6.1 (incidencias) y §6.4: la región `fra1` no se fijó en el panel.**
  - §6.4 dice «La región se fija en el panel», pero según `DEVELOPMENT_LOG` y el GET del proyecto se fijó con el mismo PATCH de la API: `{"framework":"nextjs","nodeVersion":"24.x","resourceConfig":{"functionDefaultRegions":["fra1"]}}`. El proyecto partía de `iad1` y `nodeVersion` 26.x.
  - Acción: en §6.1, citar el PATCH completo incluyendo `resourceConfig.functionDefaultRegions`, y en §6.4 indicar que se puede fijar en el panel o con ese campo de la API. Los tres nombres de campo están verificados.
- **[R5][menor, opcional] `docs/PRODUCTION_CHECKLIST.md` §6, filas de Site URL, Redirect URLs y confirmación/longitud.** Se puede añadir como evidencia `npx supabase config diff --remote=<ref>` con una configuración mínima (`update: 0`). §3 «Security Advisor» puede seguir pendiente, aunque ya hay pruebas equivalentes por consulta: `db lint` sin errores, RLS, FORCE, privilegios, triggers y funciones con `search_path` vacío.
- **Nota para el Orchestrator (sin severidad):** la fila de la checklist §2 «Solo `main` despliega» sigue pendiente con razón: no ha habido ninguna subida a otra rama desde que se vinculó el repositorio. Al subir `feature/10-production-release`, `npx vercel ls subscriptionhub-app` debería seguir mostrando solo el despliegue de `main`; eso cerraría la comprobación.

### Tests añadidos
- `tests/smoke/testing-console.spec.ts`: comprueba que la consola del navegador no registra violaciones de CSP ni errores en `/login`, `/register` y `/forgot-password` de producción, ni al cambiar el tema. Es no destructivo: no envía formularios ni inicia sesión. Entra en `npm run test:smoke`, que ahora tiene 8 tests (7 sin la cuenta demo), y sigue fuera de `test:e2e` y de la CI. Contra producción pasa.

### Archivos modificados por Testing
- `tests/smoke/testing-console.spec.ts` (nuevo)
- `docs/test-reports/etapa-10-release-iter-1.md` (este informe)
