## Informe Testing
Veredicto: FAIL
Tarea: 10.2 «Documentación de producción y versión 1.0.0»
Iteración: 2
Rama revisada: feature/10-production-release
Commit base (HEAD): d0d04ac. Estado del árbol: cambios sin commit de Develop (`CHANGELOG.md`, `README.md`, `docs/ARCHITECTURE.md`, `docs/DEPLOYMENT.md`, `docs/PRODUCTION_CHECKLIST.md`, `package.json`, `package-lock.json`, `supabase/config.jsonc`), `docs/DEVELOPMENT_LOG.md` del Orchestrator (no revisado) y los archivos de Testing de la iteración 1 (`tests/smoke/testing-console.spec.ts`, `docs/test-reports/etapa-10-release-iter-1.md`).

No he ejecutado nada contra la aplicación de producción ni contra Supabase. Las únicas consultas remotas fueron de lectura a GitHub (`gh run view`, `gh run list`, `gh pr view`), porque la checklist hace afirmaciones nuevas sobre la CI, además de `git fetch` y `git merge-tree`, que no modifican nada.

### Comprobaciones ejecutadas (salida real)
| Comando | Resultado | Detalle |
|---|---|---|
| `git branch --show-current` / `status` / `diff --stat` / `ls-files .env` | OK | Rama correcta. Solo hay plantillas `.env*` rastreadas |
| `npm run format:check` | OK (0) | — |
| `npm run lint` | OK (0) | — |
| `npm run typecheck` | OK (0) | — |
| `npm run test` | OK (0) | 63 archivos y 1676 tests |
| Búsqueda de emails, JWT, claves `sb_*` y la ref del proyecto en el diff (sin `DEVELOPMENT_LOG`) | OK | Solo `ana@` y `bruno@example.test`: son del seed ficticio y se citan como ausentes |
| `gh run view 47572749730` | OK | Es un `push` a `develop` sobre `d0d04ac`, con resultado success y los 3 jobs en success. El log de E2E muestra «188 passed» y «9 passed» (`test:dev`). Coincide con la checklist §4 |
| `gh run view 47904672184` (iteración 1) | OK | Push a `main` sobre `d28a362`, success. Coincide con la checklist §4 |
| `git merge-tree --write-tree origin/main origin/develop` y los árboles de cada rama | OK | `dc715d8` en los tres casos. Coincide con la checklist §4 |
| `gh run list`, `gh pr view 36 --json statusCheckRollup` y `gh run view 47904352749` | Discrepancia | Ver H1 |

### Criterios de aceptación (corrección de R1 a R5)
- [x] **R1, checklist §4, CI del push a `main`:** OK, con el run 47904672184 y sus 3 jobs. Es correcto.
- [x] **R2, checklist §8, repositorio público sin secretos:** OK, con PUBLIC, plantillas, Gitleaks y el falso positivo. Coincide con mis evidencias.
- [x] **R3, checklist §5, consola:** «OK parcial» para las pantallas públicas y el tema, y las privadas quedan pendientes. Es correcto.
- [x] **R4, DEPLOYMENT §6.1 y §6.4:** el PATCH completo está citado con `resourceConfig.functionDefaultRegions`, y §6.4 dice «en el panel o con la API». Es correcto. La advertencia de no enviar `serverlessFunctionRegion` a la vez la he revisado solo como texto; no la he verificado contra la API porque habría que hacer un PATCH.
- [x] **R5, checklist §6 y §3:** se cita `config diff` con 0 actualizaciones, y el Security Advisor sigue pendiente con la evidencia equivalente. Es correcto.
- [x] **DEPLOYMENT §10 y checklist §10:** 8 tests, 7 sin sesión y 1 con la demo. Los resultados de la suite de 7 y de la de 8 coinciden con mis ejecuciones.
- [x] **README:** URL, limitación del correo y demo sin credenciales. Coherente.
- [x] **Sin secretos, credenciales demo ni emails personales en el diff.**
- [x] **`format:check`, `lint`, `typecheck` y `test` en verde.**
- [ ] **Exactitud de la checklist §4:** una afirmación nueva es falsa (H1).

### Hallazgos
- **[H1][mayor] `docs/PRODUCTION_CHECKLIST.md` §4, fila «Run `pull_request` propio del PR #36».**
  - **Problema:** la fila dice «no existe: GitHub no lanzó un run `pull_request` para el PR #36». Es falso. La checklist solo debe contener resultados observados, y esta fila contradice la evidencia.
  - **Reproducción:** `gh run list --limit 15` y `gh pr view 36 --json statusCheckRollup`.
  - **Esperado:** que la fila refleje lo que pasó con el run del PR #36.
  - **Obtenido:**
    - Sí existe el run 47904352749: `pull_request`, título «release: integrar develop en main…», rama `develop`, `d0d04ac`.
    - Se creó a las 19:51:32Z, después del merge del PR (19:49:31Z), y terminó cancelado (`cancelled`).
    - Sus jobs: «Lint, typecheck, formato, unitarios y build» en SUCCESS; «Integración» y «E2E» en CANCELLED.
    - Aparece en los checks del PR #36, junto a los del run 47572749730.
  - **Sugerencia:** sustituir la fila por algo como: «Run `pull_request` 47904352749 del PR #36: creado tras el merge y cancelado (`quality` success; `integration` y `e2e` cancelados). La validación del código es la del run `push` 47572749730 sobre el mismo commit `d0d04ac` (filas siguientes)». Lo demás de §4 es correcto: mismo commit y mismo árbol `dc715d8`.
- **[H2][menor] `docs/PRODUCTION_CHECKLIST.md` §11, «Incidencias abiertas».**
  - **Problema:** la lista «Comprobaciones pendientes (§2, §3, §4, §5, §7, §8, §9)» incluye §4, que ya no tiene ninguna fila pendiente.
  - **Sugerencia:** quitar §4, o mantenerlo solo si tras H1 se deja algo como pendiente.

### Tests añadidos
- Ninguno en esta iteración: los cambios son solo de documentación.

### Archivos modificados por Testing
- `docs/test-reports/etapa-10-release-iter-2.md` (este informe)
