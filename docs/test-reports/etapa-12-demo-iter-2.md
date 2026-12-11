## Informe Testing
Veredicto: PASS
Tarea: Etapa 12 — Modo demo (portafolio), issue #45
Iteración: 2 (verificación de las correcciones de H1 y H2 de la iteración 1)
Rama revisada: feature/12-demo-mode
Commit base (HEAD): 9937b79 — Estado del árbol: cambios sin commit (entrega de la etapa 12 de la iteración 1 y, en esta iteración, `supabase/migrations/20261210120000_demo_mode.sql`, `README.md` y `docs/DEPLOYMENT.md`)

### Alcance de los cambios de la iteración 2
- `find` de archivos más recientes que el informe de la iteración 1 (sin contar `node_modules`, `.next`, `.git`, `test-logs`, informes ni `supabase/.temp`): solo `README.md`, `docs/DEPLOYMENT.md` y `supabase/migrations/20261210120000_demo_mode.sql`. No hay ningún otro archivo modificado; `git status` sigue mostrando el mismo conjunto que en la iteración 1 más el informe 1.
- Comparé esos archivos con las copias de la iteración 1 que guardé en el scratchpad (usadas para Gitleaks):
  - Migración: solo cambia el comentario de las líneas 31-33. Quitando los comentarios y las líneas en blanco, el SQL es **idéntico** (`diff` sin salida).
  - `README.md`: una viñeta nueva, «Riesgo conocido del modo demo».
  - `docs/DEPLOYMENT.md` §15: se reescribe la nota del límite de tasa («riesgo conocido, aceptado para el portafolio») y se sustituye la de CAPTCHA por «Decisión pendiente antes de activarlo en producción» con las alternativas (a) y (b).

### Comprobaciones ejecutadas (salida real)
| Comando | Resultado | Detalle |
|---|---|---|
| `git branch --show-current` / `git rev-parse --short HEAD` / `git status` | OK | `feature/12-demo-mode`, `9937b79`, sin cambios fuera de los tres archivos |
| `npm run format:check` | OK (exit 0) | «All matched files use Prettier code style!» |
| `npm run lint` | OK (exit 0) | — |
| `npm run typecheck` | OK (exit 0) | — |
| `npx supabase db reset` | OK (exit 0) | Migraciones y seed aplicados |
| `npm run test:db` | OK (exit 0) | 5 archivos, 173 tests, Result: PASS |
| Comprobador de enlaces (script Node en el scratchpad: enlaces relativos y anclas con el slug de GitHub) sobre `README.md`, `docs/DEPLOYMENT.md`, `docs/SECURITY_REVIEW.md` y `docs/TESTING_GUIDELINES.md` | OK (exit 0) | 107 enlaces internos, 0 rotos. Control: detecta un ancla inexistente en un archivo de prueba (exit 1) |
| Estado de la BD local tras `db reset` | OK | `auth.users` 2; categorías/suscripciones/pagos 20/13/13 |

No se repitieron `test`, `test:coverage`, `test:integration`, `build`, `test:e2e` ni `test:dev`: no cambió ningún código ejecutable. En la migración solo cambian comentarios, con el SQL idéntico comprobado por `diff`, y `db reset` + `test:db` la vuelven a aplicar y verificar. Los otros dos archivos son Markdown. Los resultados de la iteración 1 (1729 unitarias, 420 de integración, 207 E2E, 10 de `test:dev`, build 0) siguen siendo válidos para el mismo código.

### Verificación de las correcciones
- [x] **H2** (comentario de la migración): el texto nuevo es exacto.
  - Dice que la aplicación no distingue los códigos de error y que `startDemo` muestra cualquier error de la RPC con `DEMO_ERROR_MESSAGES.dataFailed`. Así lo hace `src/features/demo/actions.ts:50-53`, y la constante está en `src/features/demo/messages.ts`.
  - Ya no menciona el `errors.ts` inexistente.
- [x] **H1** (límite de tasa): el Orchestrator lo acepta como riesgo conocido. La documentación es correcta y coherente con SECURITY_REVIEW §12:
  - recoge el tope compartido por la IP de Vercel, la posible indisponibilidad de una hora y la protección del plan Free;
  - recoge las alternativas (a) cliente, sin cambios de CSP porque el origen de Supabase ya está en `connect-src`, y (b) CAPTCHA, con el aviso de §5.1;
  - deja la decisión pendiente antes de activar el modo demo en producción y no afirma nada como hecho en producción.

### Hallazgos
- Ninguno bloqueante ni mayor.
- [menor, no bloquea] Dos matices de mi §12 de `SECURITY_REVIEW.md` que la nueva documentación no recoge. No son contradicciones y no requieren cambios:
  - `README.md:27` y `docs/DEPLOYMENT.md:376` hablan de «tope global»; §12 matiza que puede no ser exactamente global si Vercel sale por varias IP.
  - La alternativa (a) de `DEPLOYMENT.md` no menciona que, a cambio, el volumen total deja de tener tope.
- H3 de la iteración 1 (`main` local desactualizado) sigue siendo solo de entorno: el Orchestrator debe ejecutar `git fetch origin main:main` antes de integrar.

### Tests añadidos
- Ninguno en esta iteración (no hay código ejecutable nuevo).

### Archivos modificados por Testing
- `docs/test-reports/etapa-12-demo-iter-2.md` (este informe)

Estado final del entorno: BD local en estado de seed (tras `db reset`); ningún servidor en marcha; el Supabase local sigue arrancado, como al empezar.
