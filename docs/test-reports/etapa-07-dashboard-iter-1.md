## Informe Testing
Veredicto: FAIL
Tarea: 7.1 «Dashboard y estadísticas» (issue #27)
Iteración: 1
Rama revisada: feature/07-dashboard
Commit base (HEAD): 8a1c422 — Estado del árbol: cambios sin commit (entrega de Develop: `src/lib/domain/dashboard.ts`, `formatLongDate` en `dates.ts`, `src/features/dashboard/**`, la página `/dashboard`, `revalidatePath("/dashboard")` en las acciones de suscripciones y categorías, `paymentDetailLabel` movido a `payments/filters.ts`, `vitest.config.mts`, sus tests y los documentos README, ARCHITECTURE, REQUIREMENTS y TESTING_GUIDELINES; más los 2 archivos de test y este informe de Testing)

### Comprobaciones ejecutadas (salida real)
| Comando | Resultado | Detalle |
|---|---|---|
| `git branch --show-current` | OK | `feature/07-dashboard` |
| `git status` | OK | Solo la entrega de Develop y los archivos de Testing |
| `git log --oneline develop..HEAD` | OK | `8a1c422 docs: registrar la integración de #23 y #24 y la preparación de la etapa 7` |
| `git rev-parse main` | OK | `04cda6f01e31b22c183eb85e3d8ccd4928b96a97`, el mismo que en las revisiones anteriores (el brief no indica commit) |
| `git diff develop main --stat` | Informativo | No está vacío: `main` todavía no tiene las etapas 2 a 6 (274 archivos). No hay cambios en `main` durante la tarea. |
| `git diff develop...HEAD --stat` / `git diff --stat` | OK | Solo `docs/DEVELOPMENT_LOG.md` (+7) / 13 archivos modificados más los nuevos, coherentes con el handoff |
| `git ls-files \| grep -E '(^\|/)\.env'` | OK | Solo `.env.example` y `.env.test.example` |
| Búsqueda de secretos en el diff y en los archivos nuevos | OK | Sin claves ni tokens; `service_role` solo aparece en comentarios («sin service_role»). No se tocan migraciones ni RLS. |
| `npm run lint` | OK | exit 0 (también con los tests de Testing) |
| `npm run typecheck` | OK | exit 0 (también con los tests de Testing) |
| `npm run format:check` | OK | «All matched files use Prettier code style!» |
| `npm run test` (entrega de Develop) | OK | 50 archivos, 1325/1325 |
| `npm run test` (con las regresiones de Testing) | ERROR | 51 archivos, 1536/1537: falla la regresión H1 (`testing-dashboard-domain.test.ts`) |
| `npm run test:coverage` | OK | 1325/1325; líneas: total 100 %, `features/dashboard` 100 %, `lib/domain/dashboard.ts` 100 % (ramas 81,13 %) |
| `npx supabase db reset` | OK | exit 0 |
| `npm run test:db` | OK | Files=3, Tests=111, Result: PASS |
| `npm run test:integration` | OK | 17 archivos, 364/364 |
| `E2E_BASE_URL=http://localhost:3201 npm run test:e2e` | OK | 131 passed (123 de Develop + 8 de Testing); log del servidor: 0 errores |
| `npm run test:dev` (puerto 3100) | OK | 9 passed; log de `next dev`: 0 errores e insights |
| `npm run build` | OK | exit 0; `/dashboard` dinámica (ƒ) |
| Spec E2E de Testing, ampliado tras la suite | OK | `testing-dashboard.spec.ts`: 8 passed |

### Criterios de aceptación
- [x] Gasto mensual y anual según RN-01 a RN-04. Evidencia: E2E de 3 × 10,00 € trimestral (10,00 €/mes y 120,00 €/año). Mi referencia independiente coincide en 200 escenarios aleatorios (5 «hoy» × 40 semillas), con importes extremos (9.999.999 céntimos mensual) y con el seed de Ana: 795,76 €/año, 66,31 €/mes, 297,95 € este año, 0,00 € este mes y 25,98 € de próximas.
- [x] Cobertura del dominio ≥ 90 %: 100 % de líneas en `src/lib/domain/` y en `src/features/dashboard/{labels,model}.ts`.
- [x] Contadores por estado y total pagado del mes. Evidencia: E2E (distribución 3/1/1 al 60/20/20 %) e integración (pagos de canceladas). La referencia confirma los límites de mes y año en Madrid: en verano, 22:30 UTC del 30/06 ya es julio; en invierno, 23:30 UTC del 31/12 ya es el año siguiente.
- [x] Próximas renovaciones de 0 a 30 días, solo activas y ordenadas. Evidencia: E2E con hoy, 7, 30 y 31 días, pausadas y canceladas. Mis unitarios cubren 30 y 31 días en bisiesto, en año no bisiesto, en el cambio de año y en los cambios de hora de 2026, y los empates por nombre e id.
- [x] Gráfico por categoría con sus colores y «Sin categoría». Evidencia: E2E de la tabla y, en mi regresión, el `fill` de los sectores (color de Música y `#94a3b8`).
- [x] Estado vacío con llamada a la acción. Evidencia: E2E de cuenta vacía («Crear mi primera suscripción» e indicadores a 0).
- [x] Error distinto de vacío. Evidencia: integración (cliente anónimo → `ok:false`). El componente muestra un mensaje fijo y «Reintentar» (`router.refresh()`). No hay E2E del error porque no se puede provocar sin tocar código.
- [x] Revalidación. Evidencia:
  - E2E de Develop: crear, editar el importe, pausar, cancelar y registrar un pago.
  - Mis regresiones, sin recargar: cambiar la periodicidad, reactivar, eliminar, editar una categoría (dashboard y `/subscriptions`) y el conflicto al registrar desde el dashboard.
- [x] Seguridad. Evidencia: integración y E2E (sin datos ajenos, id ajeno → vacío, anónimo → `/login`). El `user_id` sale de `requireUser`, la página es dinámica por petición y no hay `service_role`.
- [x] Responsive y tema. Evidencia: 375 px y 768 px (Develop); 1440 px con 4 tarjetas en una fila y tema oscuro a 375 px sin desbordamiento (Testing).
- [ ] Últimos 5 pagos con «desempate determinista» y el mismo orden que la BD: falla en un caso límite (H1).

### Hallazgos
- [H1][mayor] `src/lib/domain/dashboard.ts:382` y `:388-390` (`compareTimestamps`) — `latestPayments` vuelve a ordenar los pagos comparando `created_at` con `Date.parse`, que trunca a milisegundos. La BD (`created_at desc`) y el historial `/payments` (`compareText` en `payments/filters.ts`) comparan con microsegundos. Dos pagos con la misma fecha de pago registrados en el mismo milisegundo se desempatan por `id` y no por `created_at`: el dashboard los muestra en otro orden que la BD y `/payments`, aunque el comentario de la función promete «mismo orden total que la BD». El impacto práctico es bajo, pero es un caso límite roto del contrato documentado (§7).
  Reproducción: `tests/unit/testing-dashboard-domain.test.ts` › «latestPayments: desempate con la precisión de la BD».
  Esperado: `[b, a]` (b `…10:00:00.123456`, a `…10:00:00.123123`). Obtenido: `[a, b]`.
  Acción: comparar `created_at` como texto, igual que `payments/filters.ts` (el formato de PostgREST se ordena bien lexicográficamente), o no reordenar la consulta, que ya viene ordenada de la BD. La regresión debe pasar sin modificarla.
- [H2][menor] `src/features/dashboard/components/category-chart.tsx` — la tabla de categorías no tiene columna «Anual». La exigen REQUIREMENTS RF-05.5 («tabla visible (categoría, mensual, anual, porcentaje y total)») y ARCHITECTURE §13.6. El anual solo aparece como total en la nota inferior.
  Acción: añadir la columna «Anual» (el modelo ya trae `annual`) o corregir los documentos. Lo decide el Orchestrator.
- [H3][menor] `docs/TESTING_GUIDELINES.md` — Develop ha añadido la sección «Dashboard (etapa 7)» y la línea de cobertura de `features/dashboard`, aunque el documento lo mantiene Testing. He revisado el contenido y es correcto y coherente con los tests. Ya hay un precedente aceptado (H4 de las etapas 6 y #23/#24).
  Acción: ninguna, salvo que el Orchestrator la confirme.
- Evaluación de las notas de Develop (no son hallazgos):
  - `<Activity>`: tras navegar en cliente a Suscripciones, Categorías e Historial de pagos, el dashboard oculto no aparece en el árbol de accesibilidad (un solo `h1`, ninguna región ni tarjeta accesible) y no hay ids duplicados en el documento. Solo afecta a los selectores de Playwright que no filtran por visibilidad (`getByLabel`). No hay riesgo de UX ni de accesibilidad.
  - Gráficos `aria-hidden` con tablas: correcto. El selector 6/12 funciona con teclado (Enter y Espacio, `aria-pressed`) y no cambia los indicadores.
  - Categorías sin `revalidatePath("/subscriptions")`: tras editar una categoría y navegar en cliente, `/subscriptions` ya muestra el nombre nuevo (cualquier `revalidatePath` invalida la caché del router y la página es dinámica). No tiene impacto observable.
  - Conflicto en «Registrar pago»: `registerPayment` no revalida `/dashboard` en el camino de error. Aun así, el dashboard se actualiza sin recargar porque la acción revalida otras rutas y Next devuelve la página actual. Lo cubre mi regresión E2E; no es un hallazgo.

### Tests añadidos
- `tests/unit/testing-dashboard-domain.test.ts` (212 tests):
  - Referencia independiente: 200 escenarios aleatorios con semilla que contrastan estimados, registrados, próximas, vencidas, categorías, evolución de 6 y 12 meses y estados.
  - Límites de Madrid en verano e invierno.
  - Ventanas de 30 y 31 días en bisiesto, cambio de año y cambios de hora.
  - Precisión con importes máximos y 1000 pagos de 0,01 €.
  - Cifras del seed de Ana con `buildDashboardModel`.
  - Regresión H1 (falla ahora).
- `tests/e2e/testing-dashboard.spec.ts` (8 tests):
  - Revalidación sin recargar tras cambiar la periodicidad, reactivar y eliminar.
  - Edición de una categoría (dashboard y `/subscriptions`).
  - Conflicto al registrar un pago desde una vencida.
  - Dashboard oculto por `<Activity>`: no accesible y sin ids duplicados.
  - 4 tarjetas en una fila a 1440 px.
  - Tema oscuro a 375 px.
  - Selector 6/12 por teclado.
  - Colores de la dona y consola sin errores ni avisos.

### Archivos modificados por Testing
- `tests/unit/testing-dashboard-domain.test.ts` (nuevo)
- `tests/e2e/testing-dashboard.spec.ts` (nuevo)
- `docs/test-reports/etapa-07-dashboard-iter-1.md` (nuevo)
