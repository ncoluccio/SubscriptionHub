## Informe Testing
Veredicto: PASS
Tarea: Etapa 12 — Modo demo (portafolio), issue #45. Corrección del FAIL de CI del PR #46 (run 48626097319: «204 passed, 3 flaky», `color-contrast` en `.border-border`)
Iteración: 3
Rama revisada: feature/12-demo-mode
Commit base (HEAD): fe802e4 — Estado del árbol: cambios sin commit de Develop (`src/features/demo/components/demo-button.tsx` y `docs/ARCHITECTURE.md` §15.1) y de Testing (listados al final)

### Revisión del diff
- `demo-button.tsx`:
  - se elimina el `useSyncExternalStore` de «hidratado»;
  - el botón queda `disabled={isPending}` y ya no `isPending || !hydrated`;
  - se mantiene el bloqueo síncrono `useRef` contra el doble clic;
  - sigue siendo `type="button"`.
- **Doble clic:** no se degrada. El manejador sale si `isPending || starting.current` y marca el `ref` antes de `startTransition`. Antes de hidratar no hay manejador, así que un clic no puede lanzar dos acciones.
- **Sin JS:** el botón se ve activo, pero un clic no envía ni navega y no crea sesión. Lo verifica el test nuevo. Antes estaba desactivado para siempre. En ningún caso funciona sin JS, igual que el resto del login.
- **Accesibilidad:**
  - mismo nombre accesible y mismo anuncio de carga («Preparando la demo…» con el botón desactivado);
  - el error sigue en `role="alert"`;
  - axe pasa en claro y oscuro (ver abajo).
- **Documentación:** `ARCHITECTURE.md` §15.1 coincide con el código.
- **Alcance:** `git status` solo muestra esos dos archivos de Develop sobre `fe802e4`.

### Reproducción de la carrera
- **Sonda temporal** (`tests/e2e/tmp-hydration-probe.spec.ts`, ya borrada):
  - CPU ×8 por CDP (`Emulation.setCPUThrottlingRate`) y `reducedMotion: reduce`;
  - en cada página, `goto`, espera al `h1` y, sin más espera, axe solo con `color-contrast`;
  - `/login`, `/register` y `/forgot-password` en claro y oscuro, `--repeat-each=15` y 4 workers: 90 análisis.
- **Después de la corrección («Probar demo», `.border-border`):** 0 infracciones en 60 análisis de `/login` y `/register`, que son las páginas con el botón.
- **Mismo mecanismo en el `SubmitButton`:** 2 infracciones de 90, ambas en `/register`, tema claro, en `.bg-primary`. Contraste 2,29, texto `#ffffff` sobre fondo `#a7a3f2`, que es el primario al 50 % de opacidad sobre blanco: axe mide el botón ya activo con la opacidad de desactivado. Ver H1.
- **«Antes» de la corrección de Develop:** no lo reproduje yo. Habría que modificar `src/` o montar una segunda copia de la app, cosa que no puedo hacer. Lo cubren:
  - la reproducción de Develop (2 de 10);
  - el mismo mecanismo, reproducido arriba en el `SubmitButton`;
  - el test determinista nuevo, que con el código de `fe802e4` falla: allí `getServerSnapshot` devuelve `false`, así que el HTML del servidor trae `disabled`.

### Comprobaciones ejecutadas (salida real, código de salida del propio comando)
| Comando | Resultado | Detalle |
|---|---|---|
| `git branch --show-current` / `git log -3` / `git status` | OK | `feature/12-demo-mode`, HEAD `fe802e4`; sin commit solo los 2 archivos de Develop y los de Testing |
| `npm run lint` | OK (exit 0) | — |
| `npm run typecheck` | OK (exit 0) | — |
| `npm run format:check` | OK (exit 0) | Incluidos los archivos de Testing |
| `npm run test` | OK (exit 0) | 1729 passed |
| `npm run test:coverage` | OK (exit 0) | Líneas 100 %, sentencias 99,7 % |
| `npm run build` | OK (exit 0) | — |
| `E2E_BASE_URL=http://localhost:3201 npm run test:e2e` | OK (exit 0) | 209 passed, 0 flaky, 0 failed (207 + 2 del test nuevo). Log del servidor: 0 errores |
| `E2E_BASE_URL=http://localhost:3201 npx playwright test tests/e2e/demo.spec.ts:127 tests/e2e/ux.spec.ts:354 --repeat-each=25 --workers=4` | OK (exit 0) | 100 passed (4 tests × 25) |
| `npm run test:dev` | OK (exit 0) | 10 passed; log de `next dev`: 0 errores e insights |

Sin `test:integration` ni `test:db`: ni la BD ni las migraciones han cambiado (fuera del alcance del brief). La BD local queda en el estado del seed tras las limpiezas de las suites (ver final).

### Hallazgos
- [H1][menor] `src/features/auth/components/submit-button.tsx:19` (`disabled={pending || !ready}`), usado con `ready={hydrated}` en `login-form.tsx:68`, `register-form.tsx:71`, `forgot-password-form.tsx:46` y `reset-password-form.tsx:45`. Tiene el mismo riesgo de test intermitente en la CI que causó este FAIL.
  - Reproducción: la sonda descrita arriba (CPU ×8, axe `color-contrast` nada más ver el `h1`) da 2 infracciones de 90, en `/register` claro: `.bg-primary`, contraste 2,29 (`#ffffff` sobre `#a7a3f2`).
  - Esperado: ninguna infracción, sea cual sea el momento de la hidratación. / Obtenido: es intermitente con la CPU lenta. En la máquina local sin ralentizar no ha aparecido, y en este PR la CI no lo ha marcado (los 3 flaky eran `.border-border` de «Probar demo»).
  - Por qué es menor: el patrón existe desde la etapa 3 y no se había visto en la CI, y la frecuencia reproducida es mucho menor que la de «Probar demo» (2 de 90 con CPU ×8, frente a 2 de 10 de Develop). Pero `failOnFlakyTests` hace fallar la CI ante un solo flaky. Afecta a `ux.spec.ts:354`, `demo.spec.ts:127` (en `/login`) y a los axe de autenticación.
  - Sugerencia: no basta con quitar `ready`, porque los formularios validan en el cliente antes de enviar. Hay que evitar que el cambio de estado visual al hidratar sea medible:
    - (a) aplicar la opacidad de desactivado sin `transition` cuando la causa es `!ready`;
    - o (b) usar `aria-disabled` con estilo normal hasta hidratar e ignorar el envío en el manejador.
  - Que el Orchestrator decida si se corrige en esta rama o en un `fix/` con su issue. Si se corrige, el test determinista equivalente a `testing-demo-hydration.spec.ts` sería: sin JS, el botón de envío no se renderiza con la opacidad de desactivado.

### Tests añadidos
- `tests/e2e/testing-demo-hydration.spec.ts` (2 tests, con `javaScriptEnabled: false`):
  - en `/login` y `/register`, «Probar demo» llega activo en el HTML del servidor y es `type="button"`;
  - sin JS, un clic no navega ni crea cookie de sesión.
  - Es la regresión determinista de la carrera: falla con el código de `fe802e4` y pasa con la corrección.

### Archivos modificados por Testing
- `tests/e2e/testing-demo-hydration.spec.ts` (nuevo)
- `tests/e2e/tmp-hydration-probe.spec.ts`: creado y borrado (sonda temporal; no queda en el árbol)
- `docs/TESTING_GUIDELINES.md` §3 «Modo demo»: línea del test nuevo y aviso del patrón
- `docs/test-reports/etapa-12-demo-iter-3.md` (este informe)

Estado final del entorno: BD local en estado de seed (`auth.users` 2, 0 anónimos; categorías/suscripciones/pagos 20/13/13); ningún servidor en los puertos 3201 ni 3100; Supabase local arrancado, como al empezar.
