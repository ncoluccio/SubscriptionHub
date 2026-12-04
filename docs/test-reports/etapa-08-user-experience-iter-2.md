## Informe Testing

Veredicto: PASS
Tarea: 8.1 — Experiencia de usuario y diseño visual (issue #29)
Iteración: 2
Rama revisada: feature/08-user-experience
Commit base (HEAD): 9c1e45e — Estado del árbol: cambios sin commit de Develop (61 archivos modificados, +676 −423, `src/app/favicon.ico` eliminado; nuevos de la iteración 2: `src/lib/call-action.ts`, `tests/unit/call-action.test.ts`) y archivos de Testing

### Comprobaciones ejecutadas (salida real)

| Comando | Resultado | Detalle |
|---|---|---|
| `git branch --show-current` | OK | `feature/08-user-experience` |
| `git status` / `git diff --stat` | OK | Solo cambios del alcance (UI, docs de la etapa, tests); 61 archivos |
| `git log --oneline develop..HEAD` / `git diff develop...HEAD --stat` | OK | Vacíos (sin commits en la rama) |
| `git rev-parse main` / `git diff develop main --stat` | OK | `04cda6f`, sin cambios; el diff son las etapas 2–7 aún no integradas en `main` (esperado) |
| `git ls-files \| grep -E '(^\|/)\.env'` | OK | Solo `.env.example` y `.env.test.example` |
| Búsqueda de secretos en `git diff` y archivos nuevos | OK | Sin coincidencias reales (solo la contraseña demo del seed, pública en el README, en `tests/visual/capture.mts`) |
| `npm run lint` | OK | exit 0 |
| `npm run typecheck` | OK | exit 0 |
| `npm run format:check` | OK | exit 0 |
| `npm run test` | OK | 54 archivos, 1559 passed |
| `npm run test:coverage` | OK | 1559 passed; líneas 100 % (total y `lib/domain`) |
| `npx supabase db reset` | OK | «Finished supabase db reset» |
| `npm run test:db` | OK | Files=3, Tests=111, Result: PASS |
| `npm run test:integration` | OK | 17 archivos, 364 passed; limpieza fin 46 cuentas |
| `E2E_BASE_URL=http://localhost:3201 npm run test:e2e` | OK | 168 passed (3,9 min), 0 fallos; log del servidor: 0 errores, 14 avisos esperados |
| `npm run test:dev` | OK | 9 passed; 0 errores e insights |
| `npm run build` | OK | «Compiled successfully»; 16/16 páginas |
| Servidores al terminar | OK | Nada escuchando en 3201 ni 3100; el `npm run dev` del puerto 3000 no se ha tocado |

### Verificación de las correcciones

- **H1 (mayor) — corregido.** `callAction` (`src/lib/call-action.ts`) se usa en los 6 diálogos (crear/editar categoría, eliminar categoría, crear/editar suscripción, cambio de estado, eliminar suscripción, registrar pago). Comprobado con E2E propios abortando el POST de la Server Action (`next-action`) y, en el cambio de estado, también con una respuesta HTTP 500: en todos aparece «No se pudo completar la operación. Inténtalo nuevamente.» en el propio diálogo con `role="alert"`, el diálogo sigue abierto, se conservan los valores (crear categoría, editar suscripción), no hay error global ni ningún toast, la BD no cambia (categoría y suscripción siguen existiendo, estado `active`, 0 pagos) y el reintento con red completa la operación con su toast (y un solo pago). `callAction` no se traga errores de control: `unstable_rethrow` relanza `redirect()`/`notFound()` (tests unitarios de Develop y el E2E existente «eliminar desde el detalle vuelve al listado», en verde); las respuestas `ok:false` de la acción pasan tal cual (conflicto de pago, nombre duplicado: E2E en verde).
- **Línea 311 de mi regresión de H1 — explicación de Develop correcta.** Con el diálogo modal abierto, el `h1` «Categorías» sigue visible en pantalla pero un ancestro tiene `aria-hidden="true"`/`inert` (comprobado con `closest('[aria-hidden="true"], [inert]')` → `true`), así que `getByRole` sin `includeHidden` no lo encuentra; es el comportamiento accesible esperado. El test ahora busca el `h1` con `includeHidden: true`, verifica que está oculto por el modal y no por un error (además: 0 encabezados «Algo no ha ido bien»), y tras el reintento comprueba el `h1` accesible con el diálogo cerrado. No se debilita lo que verifica sobre H1.
- **H2 (menor) — resuelto.** `ActionStatus` eliminado (sin `role="status"` con `aria-live="off"` en `src/`). Los E2E de Develop usan la región «Notificaciones». Actualicé `testing-payments.spec.ts` (antes línea 96) conservando su intención: mientras el servidor lento no responde no hay toast de éxito; tras la respuesta, exactamente uno. Los `getByRole("main").getByRole("status")` que quedan son de las pantallas de acceso (mensajes en línea, sin cambios).
- **H3 (menor) — resuelto.** Sin `ring-ring/…` ni `outline-ring/…` en `src/`. Cálculo propio (fórmula WCAG) del anillo opaco: claro `#6366f1` 4,47 (blanco), 4,14 (`#f5f6fa`), 3,92 (`#eef0f5`), 3,94 (`#eef0ff`), 3,75 (`#e8eaff`); oscuro `#818cf8` 6,31 (`#0b1120`), 5,59 (`#151e2f`), 5,99 (`#0f1729`), 5,20 (`#1a2438`), 4,87 (`#1e2940`), 4,46 (`#232f4a`). Todos ≥ 3:1 y coinciden con DESIGN_SYSTEM §2.
- **H4 (menor) — resuelto.** `SheetContent` usa `keepTabFocusInside`. Quité la tolerancia (`expect.poll`) de mi test: el foco está dentro del panel inmediatamente después de cada una de 12 Tab y 12 Mayús+Tab a 320 px.
- **H5 (menor) — resuelto.** `notificationForOutcome` eliminado.
- **Regresiones**: suites completas en verde (unitarios, pgTAP, integración, 168 E2E, `test:dev`); sin cambios en `src/lib/domain`, Server Actions, consultas, esquemas, migraciones ni proxy (comprobado en la iteración 1; los cambios de esta iteración solo tocan diálogos, `sheet.tsx`, `globals.css`, `feedback.ts`, `action-feedback.tsx` y vistas).

### Criterios de aceptación

- [x] Identidad consistente; claro/oscuro/sistema persistentes y sin parpadeo — `ux.spec.ts` y `testing-ux.spec.ts`.
- [x] Responsive 320–1920 px y navegación móvil (foco atrapado sin fugas) — E2E.
- [x] Formularios consistentes; toasts de éxito tras la respuesta real; errores claros en línea (`role="alert"`), incluido el genérico ante fallos de red o 500 — E2E de H1.
- [x] Diálogos accesibles; carga, vacíos, 404 y errores recuperables — E2E y axe.
- [x] Favicon e identidad propia; gráficos en ambos temas; sin scroll horizontal; sin hidratación — E2E.
- [x] Accesibilidad revisada (axe 0 infracciones en ambos temas en todas las pantallas recorridas; contraste de texto y foco calculado).
- [x] Sin regresiones; reglas financieras y seguridad intactas; unit/integración/E2E/`test:dev`/build en verde.
- [x] Sin secretos; documentación actualizada; `main` intacta (`04cda6f`).

### Hallazgos

Ninguno bloqueante, mayor ni menor nuevo.

### Tests añadidos o modificados

- `tests/e2e/testing-ux.spec.ts`: la regresión de H1 pasa a cubrir los 6 diálogos (crear categoría con valores conservados y `h1` oculto por el modal; eliminar categoría; editar suscripción con valores conservados; pausar con fallo de red y con 500; eliminar suscripción; registrar pago sin pagos creados y reintento con uno solo), con comprobación de BD, ausencia de toasts y de error global, y reintento. El test del menú móvil ya no tolera fugas momentáneas de foco (regresión H4).
- `tests/e2e/testing-payments.spec.ts`: el éxito del servidor lento se comprueba en la región «Notificaciones» (ninguno antes de la respuesta, exactamente uno después), por la eliminación de `ActionStatus` (H2).

### Archivos modificados por Testing

- `tests/e2e/testing-ux.spec.ts`
- `tests/e2e/testing-payments.spec.ts`
- `docs/test-reports/etapa-08-user-experience-iter-2.md` (nuevo)
