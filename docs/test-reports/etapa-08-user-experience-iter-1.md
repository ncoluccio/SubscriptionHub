## Informe Testing

Veredicto: FAIL
Tarea: 8.1 — Experiencia de usuario y diseño visual (issue #29)
Iteración: 1
Rama revisada: feature/08-user-experience
Commit base (HEAD): 9c1e45e — Estado del árbol: cambios sin commit de Develop (48 archivos modificados, incluido `src/app/favicon.ico` eliminado, y nuevos: `docs/DESIGN_SYSTEM.md`, `docs/UX_AUDIT.md`, `docs/screenshots/`, `src/app/{icon.svg,not-found.tsx,global-error.tsx,(app)/error.tsx}`, `src/components/{layout/brand.tsx,layout/theme-toggle.tsx,shared/action-feedback.tsx,ui/sonner.tsx}`, `src/features/subscriptions/components/subscription-avatar.tsx`, `src/lib/feedback.ts`, `tests/unit/{feedback,subscription-initials}.test.ts`, `tests/e2e/ux.spec.ts`, `tests/visual/`) más los archivos de Testing

### Comprobaciones ejecutadas (salida real)

| Comando | Resultado | Detalle |
|---|---|---|
| `git branch --show-current` | OK | `feature/08-user-experience` |
| `git status` | OK | Solo cambios coherentes con el handoff (código de UI, docs del alcance, tests) y los de Testing. `docs/DEVELOPMENT_LOG.md` tiene entradas del Orchestrator (integración PR #28 y preparación de la etapa 8) |
| `git log --oneline develop..HEAD` | OK | Vacío (sin commits en la rama; todo en el árbol de trabajo) |
| `git rev-parse main` / `git diff develop main --stat` | OK | `04cda6f` (último commit de `main`: 2026-12-01, «integrar develop en main (etapa 1)», el mismo que registra el log). El diff `develop`↔`main` es el desarrollo de las etapas 2–7 aún no integrado en `main` (esperado); `main` no ha cambiado |
| `git diff develop...HEAD --stat` / `git diff --stat` | OK | Vacío / 48 archivos, +643 −380 |
| `git ls-files \| grep -E '(^\|/)\.env'` | OK | Solo `.env.example` y `.env.test.example`; `.env.local` y `.env.test.local` ignorados |
| `git diff --stat` sobre `src/lib`, `src/features/*/{actions,queries,schemas,errors}.ts`, `supabase/`, `src/proxy.ts` | OK | Vacío: sin cambios en dominio, Server Actions, consultas, esquemas, migraciones ni proxy |
| Búsqueda de secretos en `git diff` + archivos nuevos (`service_role`, `sb_secret`, JWT, claves, URLs `*.supabase.co`) | OK | Sin coincidencias reales. Solo la contraseña ficticia del seed (`subscriptionhub-demo`, ya publicada en `README.md` de `develop`) en `tests/visual/capture.mts` |
| Revisión de PNG de `docs/screenshots/` | OK | Revisadas `before/dashboard-1440-light`, `after/dashboard-1440-dark`, `after/subscriptions-375-light`, `after/payments-1440-light`: solo el email del seed `ana@example.test` y datos ficticios. El «antes» corresponde al código de `develop` (sin selector de tema, marca `WalletCards`, primario negro, columna «%» recortada en la tabla por categoría — hallazgo D1 de la auditoría) |
| `npm run lint` | OK | `eslint .` sin errores (repetido al final con los tests de Testing: OK) |
| `npm run typecheck` | OK | `next typegen && tsc --noEmit` sin errores (repetido al final: OK) |
| `npm run format:check` | OK | «All matched files use Prettier code style!» (repetido al final: OK) |
| `npm run test` | OK | 53 archivos, 1556 tests passed |
| `npm run test:coverage` | OK | 1556 passed; total líneas 100 %, `lib/domain` 100 % líneas (99,14 % sentencias); umbrales cumplidos |
| `npx supabase db reset` | OK | «Finished supabase db reset» |
| `npm run test:db` | OK | Files=3, Tests=111, Result: PASS |
| `npm run test:integration` | OK | 17 archivos, 364 tests passed; limpieza inicio 0 / fin 46 cuentas |
| `E2E_BASE_URL=http://localhost:3201 npm run test:e2e` | OK | 162 passed (3,7 min) = 154 de Develop + 8 de Testing; log del servidor: 0 errores, 14 avisos esperados. Ejecutado **antes** de añadir la regresión de H1 |
| `npx playwright test tests/e2e/testing-ux.spec.ts -g "sin red"` (regresión H1) | ERROR (esperado) | 1 failed: no aparece «No se pudo completar la operación. Inténtalo nuevamente.»; la página se sustituye por «Algo no ha ido bien» |
| `npm run test:dev` | OK | 9 passed (3,6 min); log de `next dev`: 0 errores e insights |
| `npm run build` | OK | «Compiled successfully»; 16/16 páginas generadas |
| Servidores al terminar | OK | Nada escuchando en 3201 ni 3100; el `npm run dev` del puerto 3000 no se ha tocado |

### Criterios de aceptación (§31)

- [x] Identidad visual consistente — tokens índigo/slate centralizados en `globals.css`; capturas `after/` revisadas en ambos temas y anchos.
- [x] Claro / oscuro / sistema funcionan y persisten — `ux.spec.ts` (tema) y `testing-ux.spec.ts`: con «Oscuro» guardado, `<html>` ya tiene la clase `dark` cuando el analizador inserta `<main>` (sin parpadeo, antes de hidratar) en `/login` y `/dashboard`.
- [x] Responsive — 320–1920 px sin desplazamiento horizontal (`ux.spec.ts`); diálogo dentro de la pantalla a 375 px; menú móvil dentro de la pantalla a 320 px (Testing).
- [x] Navegación móvil — abre, navega, se cierra, Escape devuelve el foco (`ux.spec.ts`); Tab/Mayús+Tab no sacan el foco del panel (Testing; ver H4).
- [x] Formularios consistentes — alturas 36 px, `aria-invalid`, errores por campo (E2E de etapas 3–7 sin cambios, todos en verde).
- [ ] Toasts de éxito **y error** — éxito: OK (tras `ok:true`, sin duplicados). Error: los errores previstos se muestran en línea con `role="alert"` (comprobado: nombre duplicado y conflicto de pago, sin toast y con 0 infracciones axe), lo que considero correcto; pero el error genérico de §15 nunca se muestra y un fallo de red pierde el diálogo (**H1**).
- [x] Diálogos claros y accesibles — `alertdialog` de eliminar con el elemento y la consecuencia, foco en «Cancelar», Escape sin efectos; axe 0 infracciones con el diálogo abierto en ambos temas (Testing).
- [ ] Carga, vacíos y error funcionan — carga y vacíos OK; el error recuperable de una operación no (**H1**). 404 y `error.tsx` sin detalles internos (revisión de código y E2E del 404).
- [x] Favicon e identidad propia — `src/app/icon.svg` propio; `favicon.ico` eliminado sin referencias en `src/`, `tests/` ni docs.
- [x] Gráficos en ambos temas — barras de la evolución con `--chart-highlight` resuelto a `rgb(49,46,129)` en claro y `rgb(199,210,254)` en oscuro tras cambiar el tema (Testing); ≥ 3:1 frente a la tarjeta (cálculo manual).
- [x] Sin scroll horizontal global — ver responsive.
- [x] Sin errores de hidratación — `ux.spec.ts` y `testing-ux.spec.ts` registran consola y `pageerror`: 0; `test:dev` 0 errores.
- [x] Accesibilidad revisada — axe (WCAG 2.0/2.1/2.2 A/AA) 0 infracciones en las pantallas de Develop y, además (Testing), en `/reset-password`, 404 con y sin sesión, dashboard con vencidas/hoy/próximas, listado con insignias, detalle de suscripción, detalle de pago, `alertdialog`, diálogo con error y toast en oscuro. Contraste manual: todos los pares de texto ≥ 4,5:1 en ambos temas (insignias 5,6–10,0:1; chips «Estimado» 8,77/9,73:1 y «Registrado» 6,03/8,59:1). Ver H3 (anillo de foco).
- [x] Sin regresiones funcionales — unitarios, pgTAP, integración, E2E (154 previos + nuevos) y `test:dev` en verde; sin cambios en dominio, acciones, consultas, BD ni proxy.
- [x] Reglas financieras y seguridad intactas — `git diff` vacío en esas rutas.
- [x] Unit / integración / E2E OK — ver tabla.
- [ ] Quality Gates — todos los comandos en verde, pero el veredicto es FAIL por H1 (mayor).
- [x] Sin secretos — ver tabla.
- [x] Documentación — `DESIGN_SYSTEM.md`, `UX_AUDIT.md`, README, REQUIREMENTS, ARCHITECTURE y TESTING_GUIDELINES actualizados; mediciones de rendimiento reales y Lighthouse declarado «no medido».
- [x] `main` intacta — `04cda6f`.
- [ ] Testing PASS / integrada en `develop` — no (este informe).

### Hallazgos

- [H1][mayor] `src/features/categories/components/category-form-dialog.tsx`, `delete-category-dialog.tsx:43-47`, `src/features/subscriptions/components/{subscription-form-dialog,status-change-dialog,delete-subscription-dialog}.tsx`, `src/features/payments/components/register-payment-dialog.tsx` — Si la llamada a la Server Action de un diálogo se rechaza (red caída, servidor que no responde, excepción no traducida), la promesa rechazada dentro de `startTransition` llega al nuevo `src/app/(app)/error.tsx`: la página entera se sustituye por «Algo no ha ido bien», el diálogo se cierra y se pierde lo escrito. El mensaje genérico `GENERIC_ERROR_MESSAGE` («No se pudo completar la operación. Inténtalo nuevamente.», ejemplo literal de §15) existe en `src/lib/feedback.ts` pero ningún componente lo usa. Incumple §14 («conservar valores tras error recuperable») y §15/§31 (notificaciones de error).
  Reproducción: con sesión, `/categories` → «Nueva categoría» → escribir «Sin red» → cortar la red del POST (Playwright `route.abort("internetdisconnected")`) → «Crear categoría». Evidencia: `docs/test-reports/etapa-08-screenshots/fallo-red-server-action.png`.
  Esperado: el diálogo sigue abierto con «Sin red», se muestra el mensaje genérico (en línea con `role="alert"` o como toast de error) y, al volver la red, se puede reintentar. / Obtenido: `h1` «Algo no ha ido bien», diálogo cerrado, sin mensaje ni toast.
  Sugerencia: en cada diálogo, envolver `await action(...)` en `try/catch` dentro de la transición y, en el `catch`, `setError(GENERIC_ERROR_MESSAGE)` (en línea, como el resto de errores del diálogo, conservando los valores). Mantener `error.tsx` solo para errores de renderizado. La regresión `tests/e2e/testing-ux.spec.ts` («sin red al crear una categoría…») debe pasar; conviene un caso equivalente en el registro de pagos.

- [H2][menor] `src/components/shared/action-feedback.tsx:44-53` — `ActionStatus` es `role="status"` (región viva implícita `polite`) con `aria-live="off"` y `sr-only`: la combinación es contradictoria (una región de estado que no anuncia) y su única función práctica es que sigan pasando los 16 selectores `getByRole("main").getByRole("status")` de los E2E previos (p. ej. `testing-payments.spec.ts:96`). No rompe WCAG y no se anuncia dos veces en Chromium/NVDA con el `aria-live` explícito, pero deja a los usuarios de lector de pantalla un texto que los demás no ven y depende de que cada AT respete el `off`.
  Esperado: un único anuncio (la región «Notificaciones» de Sonner, `aria-live="polite"`) y semántica coherente. / Obtenido: región `status` silenciada y oculta.
  Sugerencia (para que decida el Orchestrator): eliminar `ActionStatus` y cambiar los selectores de los E2E a `page.getByRole("region", { name: /Notificaciones/ }).getByText("…")`, lo que conserva la intención (el mensaje aparece solo tras la respuesta real). Si se quiere un registro persistente, que sea visible para todos y sin `role="status"` (p. ej. un `<p>` normal), no `sr-only`. Por mi parte, los tests de Testing pueden actualizarse en la iteración siguiente.

- [H3][menor] `src/app/globals.css` (`--ring`) y componentes con `focus-visible:ring-3 focus-visible:ring-ring/50` — El anillo de foco al 50 % de opacidad da 1,97:1 sobre la tarjeta blanca y 1,92:1 sobre `#f5f6fa` en claro, y 2,40:1 / 2,47:1 en oscuro. Cumple 2.4.7 (visible), pero no llega a 3:1 frente a los colores adyacentes (1.4.11; 2.4.13 es AAA). `DESIGN_SYSTEM.md` §2 no indica su contraste, a diferencia del resto de tokens.
  Reproducción: cálculo con la fórmula WCAG (mezcla de `#6366f1`/`#818cf8` al 50 % sobre la superficie).
  Sugerencia: `focus-visible:ring-ring` sin opacidad (`#6366f1` 4,47:1 sobre blanco; `#818cf8` 5,59:1 sobre `#151e2f`) o al menos `/80`, y documentar el ratio.

- [H4][menor, preexistente] `src/components/ui/sheet.tsx` / `src/components/layout/mobile-nav.tsx` — Al tabular en el menú móvil, tras «Cerrar» el foco pasa un instante a un guardia de foco de Base UI (`span[data-base-ui-focus-guard]`, `aria-hidden`, fuera del panel) antes de volver a «Dashboard». Los diálogos ya evitan esto con `src/lib/focus-wrap.ts` (etapa 4); el panel lateral no. Existía antes de la etapa 8.
  Sugerencia: aplicar el mismo `focus-wrap` al `SheetContent`. La prueba de Testing tolera el instante (`expect.poll`) para no bloquear por algo preexistente.

- [H5][menor] `src/lib/feedback.ts:57-59` — `notificationForOutcome` (y la rama de toasts de error) solo se usa en tests: código muerto en producción. Ligado a H1: usarlo al corregir H1 o eliminarlo.

Valoración de los puntos pedidos que **no** son hallazgos:

- Errores previstos sin toast (punto 2): correcto. «Esta renovación ya se registró o cambió…» (conflicto de pago) y el nombre duplicado aparecen en línea en el diálogo con `role="alert"`, el diálogo sigue abierto, sin toast y con 0 infracciones axe; la categoría en uso no ofrece «Eliminar» y explica el motivo en la confirmación (E2E de la etapa 4 en verde). No hay operaciones con Server Action fuera de diálogos (el cierre de sesión es un formulario HTML con navegación completa).
- `global-error.tsx` solo en claro (punto 3): aceptable. Es el último recurso cuando falla el layout raíz (no hay proveedor de tema); usa los tokens de `:root` con contraste AA, sin trazas ni texto del error.
- Metadata (punto 8): genérica (título, descripción, Open Graph, Twitter); test de Testing: sin email ni importes en `<title>`/`<meta>` del dashboard, detalle de suscripción y detalle de pago. 404 y `error.tsx` sin ruta pedida, trazas ni mensajes de Supabase.
- Dependencias (punto 9): solo `sonner` (usada en `ui/sonner.tsx` y `action-feedback.tsx`) y `@axe-core/playwright` (dev, usada en los E2E); `package-lock.json` añade solo esas dos entradas.
- Objetivos táctiles (punto 6): a 375 px, todos los botones, selects y campos visibles de la cabecera y del contenido de las 4 pantallas privadas miden ≥ 24 × 24 px (WCAG 2.5.8).
- Colores de categoría: algunos de la paleta (`#eab308`, `#22c55e`, `#14b8a6`, `#f97316`, gris de «Sin categoría») quedan por debajo de 3:1 sobre la tarjeta blanca, pero son decorativos (`aria-hidden`, con anillo `ring-foreground/15`) y siempre van con el nombre en texto: no se exige 1.4.11.
- Borde de campos: 3,02:1 contra el interior blanco del campo (que es lo que delimita el control); 2,80:1 contra `#f5f6fa`. Aceptable.

### Tests añadidos

- `tests/e2e/testing-ux.spec.ts` (9 tests):
  - Tema sin parpadeo: con «Oscuro» guardado y el SO en claro, `<html>` tiene `dark` en el instante en que se analiza `<main>` (`/login` y `/dashboard`).
  - Toast y barras de la evolución siguen el tema (colores resueltos desde los tokens), sin errores de consola, y axe con el toast visible en oscuro.
  - axe en claro y oscuro (con `reduced-motion`) en `/reset-password`, 404 con y sin sesión, dashboard con vencidas/hoy/próximas, listado con insignias, detalle de suscripción, `alertdialog` de eliminar y detalle de pago.
  - Metadata de páginas privadas sin email ni importes.
  - Conflicto de pago: error con `role="alert"` en el diálogo, sin toast, axe sin infracciones.
  - 375 px: objetivos táctiles ≥ 24 × 24 px en cabecera y contenido de las 4 pantallas privadas.
  - 320 px: el menú móvil cabe en la pantalla y Tab/Mayús+Tab devuelven siempre el foco al panel.
  - **Regresión H1** (falla ahora): sin red al crear una categoría, el diálogo conserva lo escrito y muestra el mensaje genérico; al volver la red se completa.

### Archivos modificados por Testing

- `tests/e2e/testing-ux.spec.ts` (nuevo)
- `docs/test-reports/etapa-08-user-experience-iter-1.md` (nuevo, este informe)
- `docs/test-reports/etapa-08-screenshots/fallo-red-server-action.png` (nuevo, evidencia de H1)
