## Informe Testing
Veredicto: PASS
Tarea: issue #47 — formularios de acceso sin respuesta del servidor (mensaje genérico en línea en lugar del error boundary)
Iteración: 1
Rama revisada: fix/auth-network-error
Commit base (HEAD): 4702e56 — Estado del árbol: cambios sin commit: `docs/ARCHITECTURE.md`, `docs/DESIGN_SYSTEM.md`, `src/features/auth/actions.ts`, `src/features/auth/components/use-auth-form.ts`; sin rastrear: `tests/e2e/auth-network-error.spec.ts` (Develop), `tests/e2e/testing-auth-network-reset.spec.ts` y este informe (Testing)

### Comprobaciones ejecutadas (salida real, en serie, sin procesos en paralelo)
| Comando | Resultado | Detalle |
|---|---|---|
| `git branch --show-current` | OK | `fix/auth-network-error` (no es `main` ni `develop`) |
| `git log --oneline develop..HEAD` | OK | vacío; HEAD = develop = `4702e56` |
| `git rev-parse main` / `git diff develop main --stat` | OK | `main` = `47078d0`; el diff es lo que `develop` lleva por delante de `main` (etapa 12 y fixes ya integrados en `develop`); no hay cambios nuevos en `main` |
| `git diff --stat` | OK | 4 archivos, +20/−9 (2 docs, `actions.ts` solo tipos de retorno, `use-auth-form.ts`) |
| `git ls-files \| grep -E '(^\|/)\.env'` | OK | solo `.env.example` y `.env.test.example` |
| `npm run lint` | OK | exit 0 |
| `npm run typecheck` | OK | exit 0 |
| `npm run format:check` | OK | exit 0, «All matched files use Prettier code style!» |
| `npm run test` | OK | exit 0, 66 archivos, 1729 tests |
| `npm run test:coverage` | OK | exit 0; total 99.7 % stmts; `lib/domain` 99.16 % stmts / 94.28 % ramas / 100 % funcs / 100 % líneas |
| `npm run build` | OK | exit 0 |
| `npx playwright test auth-network-error + testing-auth-network-reset` (con el arreglo) | OK | 5 passed |
| Mismos specs **sin** `callAction` (cambio temporal, ver abajo) | ERROR esperado | 5 failed: no aparece el `role="alert"` con el mensaje genérico |
| `npm run test:e2e` (suite completa, con el arreglo restaurado) | OK | exit 0, 216 passed (5.3 min); log del servidor: errores 0, avisos esperados 14 |
| `npm run test:dev` | OK | exit 0, 10 passed; errores e insights de Next.js: 0 |
| `npx eslint` / `npx prettier --check` del nuevo spec de Testing | OK | exit 0 |

Comprobación de detección de la regresión: se copió `src/features/auth/components/use-auth-form.ts` al scratchpad (sha256 `7428f7f4…9613`), se sustituyó temporalmente `callAction(() => action(previous, formData))` por `action(previous, formData)`, se ejecutaron los 5 tests (los 5 fallan) y se restauró la copia; el sha256 tras restaurar es idéntico (`7428f7f48da373eb681053786a4a4706cce5a836c1930058aec4f13765df9613`). La suite completa de E2E y `test:dev` se ejecutaron después, con el archivo restaurado (el servidor E2E recompila con `npm run build`).

### Criterios de aceptación
- [x] 1. Con la acción abortada ningún formulario de acceso muestra el error boundary; mensaje genérico en línea y se conserva lo escrito — los 4 tests de Develop (login, registro, recuperar) y el de Testing (restablecer) comprueban `alert` con el texto genérico dentro de `main`, el formulario visible, ausencia del encabezado «Algo no ha ido bien» y los valores de los campos (incluidas contraseñas).
- [x] 2. Tras el fallo se puede reenviar; login → dashboard sigue funcionando — botón habilitado tras el fallo; reintento: login → `/dashboard`, registro → mensaje de confirmación, recuperar → mensaje neutro, restablecer → `/login?notice=password-updated` y login con la nueva contraseña.
- [x] 3. Errores de credenciales y validación siguen igual — test «credenciales incorrectas tras el fallo» (mensaje «Email o contraseña incorrectos.»); `auth-login`, `auth-register`, `auth-recovery` de la suite completa en verde.
- [x] 4. Sin cambios fuera de autenticación; `redirect()` no queda capturado — el diff de `src/` solo toca `features/auth` (y en `actions.ts` solo los tipos de retorno, que ya eran `AuthActionResult` en la práctica); `callAction` aplica `unstable_rethrow` y las redirecciones de login y de `updatePassword` funcionan en E2E; 216 E2E y 10 `test:dev` en verde.

### Revisión del diff
- Tipos: `AuthActionResult` ya existía en `actions.ts`; la acción envuelta devuelve `AuthActionResult | ActionCallFailure`, asignable a `AuthFormState` (typecheck en verde).
- Bloqueo de doble envío: intacto (`submitting` + `isPending`); al resolver `callAction` `isPending` pasa a `false` y el botón vuelve a habilitarse (verificado en E2E).
- Accesibilidad: el mensaje se muestra con `FormAlert` (`role="alert"`, icono + texto), igual que el resto de errores del formulario.
- Documentación coherente con el código (`ARCHITECTURE.md`, `DESIGN_SYSTEM.md`).

### Hallazgos
- Ninguno bloqueante ni mayor.
- [H1][menor] `src/features/auth/components/use-auth-form.ts:37` — el comentario dice «el login, el registro y el cambio de contraseña correctos siguen redirigiendo»; `register` no redirige (muestra un mensaje de confirmación), solo `login` y `updatePassword`. `docs/ARCHITECTURE.md` dice «el `redirect()` del login o del registro correctos». Inexactitud de documentación sin efecto funcional.
  Sugerencia: «el login y el cambio de contraseña correctos siguen redirigiendo».

### Tests añadidos
- `tests/e2e/testing-auth-network-reset.spec.ts`: `/reset-password` con la Server Action abortada (sesión de recuperación real vía Mailpit con `takeAuthEmailLink`/`openEmailLink`): mensaje genérico en línea, sin error boundary, contraseñas conservadas, botón habilitado; el reintento redirige a `/login?notice=password-updated` y la nueva contraseña permite entrar. Falla sin `callAction` y pasa con él.

### Archivos modificados por Testing
- `tests/e2e/testing-auth-network-reset.spec.ts` (nuevo)
- `docs/test-reports/fix-auth-network-error-iter-1.md` (este informe)
- `src/features/auth/components/use-auth-form.ts`: modificado solo temporalmente para la prueba de regresión y restaurado byte a byte (sha256 idéntico); sin cambios netos de Testing.
