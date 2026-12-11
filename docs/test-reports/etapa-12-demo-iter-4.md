## Informe Testing
Veredicto: PASS
Tarea: Etapa 12 — Modo demo (portafolio), issue #45. Corrección de H1 de la iteración 3 (`SubmitButton`)
Iteración: 4
Rama revisada: feature/12-demo-mode
Commit base (HEAD): fe802e4 — Estado del árbol: cambios sin commit:
- de Develop: `submit-button.tsx` (nuevo en esta iteración), `demo-button.tsx` y `docs/ARCHITECTURE.md` §4.8 y §15.1;
- de Testing: listados al final.

### Revisión del diff (`src/features/auth/components/submit-button.tsx`)
- **Garantía de no enviar antes de hidratar:** se mantiene.
  - `disabled={pending || !ready}` no cambia; solo se añade `disabled:opacity-100` cuando `!ready && !pending`.
  - Envío implícito con Intro: si el botón de envío por defecto está desactivado, el navegador no envía el formulario.
  - Verificado sin JS en `/register` con un test nuevo: botón desactivado con opacidad 1; Intro en el campo de correo no navega y conserva lo escrito.
- **Con `pending`:** sigue atenuado. La clase solo se añade si `!pending`. Verificado: durante un envío retenido, el botón está desactivado, muestra «Iniciando sesión…» y tiene opacidad 0,5. Al soltar la petición vuelve a activarse.
- **Conflicto de clases:** `Button` aplica `cn(buttonVariants({ …, className }))`, de modo que `disabled:opacity-100` sustituye a `disabled:opacity-50`. Confirmado por el `toHaveCSS("opacity", "1")` sin JS.
- **Accesibilidad de un botón desactivado con aspecto normal:** es aceptable.
  - Los lectores de pantalla lo anuncian como no disponible por el atributo `disabled`.
  - Un control desactivado está exento del criterio de contraste.
  - Visualmente solo se nota en el instante previo a la hidratación de `/register` y `/reset-password`, los formularios que renderiza el servidor. `/login` y `/forgot-password` leen `useSearchParams` y se montan ya en el cliente. En la sonda, axe no encontró ningún botón en el 66 % de los análisis y uno ya activo en otro.
  - En ese instante un clic no hace nada, igual que antes, cuando el botón salía atenuado.
  - Sin JS, el botón de `/register` parece activo pero no envía. La aplicación necesita JS en todo caso; hallazgo H1, menor.
- **Documentación:** `ARCHITECTURE.md` §4.8 coincide con el código.

### Reproducción con CPU ×8 (después de la corrección)
- Sonda temporal (`tests/e2e/tmp-hydration-probe.spec.ts`, ya borrada):
  - `Emulation.setCPUThrottlingRate` 8 y `reducedMotion: reduce`;
  - axe solo con `color-contrast`, nada más ver el `h1`, registrando además el estado del botón de envío en ese instante;
  - `/login`, `/register` y `/forgot-password` en claro y oscuro, con `--repeat-each=25` y 4 workers.
- Resultado: 150 análisis, **0 infracciones** (en la iteración 3 fueron 2 de 90 en `.bg-primary`).
- Estado del botón al analizar:
  - 50 veces desactivado con opacidad 1 (el caso que antes fallaba);
  - 99 veces sin botón (formulario aún no montado);
  - 1 vez activo con opacidad 1.

### Comprobaciones ejecutadas (salida real, código de salida del propio comando)
| Comando | Resultado | Detalle |
|---|---|---|
| `git branch --show-current` / `git log -3` / `git status` | OK | `feature/12-demo-mode`, HEAD `fe802e4`; sin commit solo los archivos citados |
| `npm run lint` | OK (exit 0) | — |
| `npm run typecheck` | OK (exit 0) | — |
| `npm run format:check` | OK (exit 0) | Incluidos los archivos de Testing |
| `npm run test` | OK (exit 0) | 1729 passed |
| `npm run test:coverage` | OK (exit 0) | Líneas 100 %, sentencias 99,7 % |
| `npm run build` | OK (exit 0) | — |
| `E2E_BASE_URL=http://localhost:3201 npm run test:e2e` | OK (exit 0) | 211 passed, 0 flaky (209 + 2 tests nuevos de Testing). Log del servidor: 0 errores |
| `npx playwright test tests/e2e/demo.spec.ts:127 tests/e2e/ux.spec.ts:354 tests/e2e/testing-ux.spec.ts:146 --repeat-each=25 --workers=4` (1.ª) | NO VÁLIDA (exit 1) | 146 passed, 4 failed: entorno, no producto (ver abajo) |
| Mismo comando (2.ª) | OK (exit 0) | 150 passed (9,8 min) |
| `npm run test:dev` | OK (exit 0) | 10 passed; log de `next dev`: 0 errores e insights |

**1.ª repetición, invalidada:**
- Los 4 fallos son timeouts de 30 s, todos en la repetición 21, uno por worker y a la vez: `page.goto net::ERR_ABORTED` y `page.evaluate` de axe sin terminar. Ninguno informa una infracción de axe.
- Cada uno registra **33,9 min** de duración real con un límite de 30 s, y la ejecución entera tardó 58,2 min, frente a los 9,8 min de la segunda. El proceso estuvo suspendido unos 34 min: suspensión o bloqueo del equipo.
- Por eso la repetí entera y la segunda pasó: 150 de 150.

### Hallazgos
- [H1][menor] `src/features/auth/components/submit-button.tsx:33`. Sin JS, el botón de envío de `/register` (y de `/reset-password` con sesión) parece activo pero está desactivado, así que un clic no hace nada y no hay ninguna señal visual. Antes de la corrección salía atenuado.
  - Reproducción: `tests/e2e/testing-demo-hydration.spec.ts`, describe «sin JS», en `/register`.
  - Esperado / Obtenido: es el comportamiento buscado por la corrección. La aplicación necesita JS en todos los formularios, así que no bloquea; queda anotado para la decisión del Orchestrator.
  - Sugerencia, opcional: un `<noscript>` en las pantallas de acceso que explique que hace falta JavaScript.
- [observación, previa a la etapa 12, fuera de alcance] `src/features/auth/components/use-auth-form.ts:74`: `dispatch(formData)` sin `callAction`.
  - Con una sonda temporal, un fallo de red en la Server Action del login (`route.abort("failed")`) deja la página sin `<main>` ni formulario, es decir, el error boundary. No muestra un error en línea, a diferencia de los diálogos de la etapa 8 y de «Probar demo».
  - Sugerencia: issue `fix/` aparte, envolviendo la acción con `callAction` como en el resto.

### Tests añadidos (`tests/e2e/testing-demo-hydration.spec.ts`)
- **Sin JS, `/register`:** el botón de envío está desactivado con opacidad 1, y ni un clic ni Intro envían el formulario. Es la regresión de H1 de la iteración 3: con el código anterior la opacidad sería 0,5.
- **Con JS, `/login` y la Server Action retenida con `page.route`:** el botón está desactivado, muestra «Iniciando sesión…» y tiene opacidad 0,5. Al continuar la petición vuelve a estar activo.
- `/login` y `/forgot-password` no se cubren sin JS porque, al usar `useSearchParams`, el servidor solo envía su esqueleto (está explicado en el archivo).

### Archivos modificados por Testing
- `tests/e2e/testing-demo-hydration.spec.ts`: 2 tests nuevos y comentario.
- `tests/e2e/tmp-hydration-probe.spec.ts` y `tests/e2e/tmp-abort-probe.spec.ts`: sondas temporales, creadas y borradas.
- `docs/TESTING_GUIDELINES.md` §3 «Modo demo»: tests del `SubmitButton` y regla de no pasar de atenuado a normal al hidratar.
- `docs/test-reports/etapa-12-demo-iter-4.md` (este informe).

### Estado final del entorno
- BD local en estado de seed: `auth.users` 2, 0 anónimos; categorías/suscripciones/pagos 20/13/13.
- Ningún servidor en los puertos 3201 ni 3100.
- Supabase local arrancado, como al empezar.
- Nada contra producción.
