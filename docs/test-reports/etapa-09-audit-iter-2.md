## Informe Testing

Veredicto: FAIL
Tarea: Etapa 9, tarea 9.1: correcciones de la auditoría integral (issue #31)
Iteración: 2
Rama revisada: feature/09-quality-security-audit
Commit base (HEAD): 2a18313. Estado del árbol: cambios sin commit de Develop (código: `src/features/subscriptions/{actions,errors,schemas}.ts`, `subscription-form-dialog.tsx`, `src/lib/domain/payments.ts`, `src/lib/security-headers.ts`, `next.config.ts`, `vitest.config.mts`; migración `20261206120000_subscriptions_paid_periods_guard.sql`; pruebas y documentación), más los documentos y pruebas de Testing.

### Comprobaciones ejecutadas (salida real)

| Comando | Resultado | Detalle |
|---|---|---|
| `git branch --show-current` / `git status` / `git log --oneline develop..HEAD` / `git rev-parse main` / `git ls-files \| grep -E '(^\|/)\.env'` | OK | `feature/09-quality-security-audit`; sin commits sobre `develop`; `main` = `04cda6f` (sin cambios); solo `.env.example` y `.env.test.example` |
| `npm ci` | OK (0) | 0 vulnerabilidades |
| `npm run lint` | OK (0) | — |
| `npm run typecheck` | OK (0) | La 1.ª ejecución (código 2) se invalidó: un archivo temporal de Testing para comprobar QA-010 estaba en `tests/`. Borrado y repetido |
| `npm run format:check` | OK (0) | Ídem (1.ª: 1, por el mismo archivo temporal) |
| `npm run test` | OK (0) | 57 archivos / 1610 pruebas |
| `npm run test:coverage` | OK (0) | 99,78 / 97,61 / 100 / 100; umbral global y del dominio |
| Umbral por módulo forzado al 99,99 % (configuración en `%TEMP%`) | Falla como se esperaba (1) | «does not meet "src/lib/domain/**" threshold»: el umbral por patrón se aplica |
| `npx supabase db reset` | OK (0) | 7 migraciones + seed |
| `npx supabase db lint --schema public --fail-on warning` | OK (0) | Sin errores |
| `npm run test:db` | OK (0) | 4 archivos, 133 pruebas, PASS |
| `npm run test:integration` ×3 | OK (0 ×3) | 20 archivos / 388 pruebas en cada ejecución |
| Tipos generados en `%TEMP%` frente a `src/types/database.ts` | OK (0) | Idénticos |
| `npm run build` | OK (0) | La 1.ª ejecución (código 1) se invalidó por el mismo archivo temporal |
| `E2E_BASE_URL=http://localhost:3201 npm run test:e2e` | **ERROR (1)** | 185/186; falla `testing-iter2-edit-and-csp.spec.ts` «ninguna pantalla … viola la CSP» (QA-014) |
| `npm run test:dev` (en solitario) | OK (0) | 9/9 |
| Estabilidad ×2 (6 specs críticas, 33 pruebas) | ERROR (1 ×2) | 32/33 en ambas; el mismo fallo de QA-014; ningún *flaky* |
| `npm audit` / `npm audit --omit=dev` | OK (0 / 0) | 0 vulnerabilidades |
| Gitleaks (Docker, `git` y `dir`, `--redact`) | OK con falso positivo (1 / 1) | Solo `tests/unit/secret-redaction.test.ts` (contraseña ficticia de test, ya conocida); el resto de hallazgos de `dir` están en archivos ignorados por Git |
| `curl -I` del build de producción (puerto 3301) | OK | Las cinco cabeceras; sin `X-Powered-By` |
| Lighthouse 13.7.0 `/login` (buenas prácticas, accesibilidad) | 96 / 100 | `inspector-issues`: «Content security policy» (QA-014) |

### Criterios de aceptación

- [x] Las regresiones de QA-001, 002, 003, 004 y 005 pasan sin haberlas modificado. Evidencia: `testing-audit-integrity.spec.ts` (3/3) y `testing-audit-security-headers.spec.ts` (2/2), con el contenido de la iteración 1, en la suite completa y en 2 ejecuciones de estabilidad.
- [x] QA-001 y la carrera pago/edición con clientes independientes; sin falsos conflictos. Evidencia: `testing-paid-periods-guard.test.ts` (20 rondas con dos sesiones), E2E «listado», «detalle» y «dos pestañas» de `testing-iter2-edit-and-csp.spec.ts`.
- [x] El trigger no se puede saltar ni bloquea operaciones legítimas; SECURITY INVOKER y permisos correctos. Evidencia: `testing-paid-periods-guard.test.ts` (11/11 ×3), pgTAP 133/133, revisión de la migración.
- [ ] CSP sin violaciones de consola en ninguna pantalla, en producción y en dev. **No se cumple en producción**: violación `script-src eval` en todas las pantallas (QA-014). En dev (`test:dev` 9/9) no se reproduce porque se permite `'unsafe-eval'`. `connect-src` con Supabase: OK. Anti-iframe efectivo: OK. `'unsafe-inline'`: justificado (QA_REPORT §8.4).
- [x] La cobertura por módulo funciona. Evidencia: ejecución forzada que falla por `src/lib/domain/**`.
- [ ] Regresión completa y Quality Gates de §25 en verde. `test:e2e` sale con código 1 (QA-014); el resto, en verde.
- [x] QA_REPORT, SECURITY_REVIEW y REQUIREMENTS_TRACEABILITY actualizados.

### Hallazgos

- [H1][mayor] `src/lib/security-headers.ts` (CSP de producción) + Zod 4.6.7 en el chunk cliente compartido. **QA-014**: la detección de JIT de Zod (`try { Function("") } catch {}`) provoca una violación de CSP `script-src eval` en cada carga de página del build de producción.
  Reproducción: `npm run build`; `NODE_ENV=test npx next start -p 3301`; abrir `/login` con DevTools («Refused to evaluate a string as JavaScript…»), o `E2E_BASE_URL=http://localhost:3201 npx playwright test tests/e2e/testing-iter2-edit-and-csp.spec.ts -g "viola la CSP"`.
  Esperado: 0 violaciones en todas las pantallas; Lighthouse, buenas prácticas 100. / Obtenido: 11 violaciones (una por página: `/login`, `/register`, `/forgot-password`, `/dashboard`, `/subscriptions`, `/payments`, `/categories`, detalle); buenas prácticas 96.
  Sugerencia: `z.config({ jitless: true })` en un módulo que se cargue en el cliente antes que cualquier esquema (en el chunk, `jitless` corta la comprobación antes de llamar a `Function`). No añadir `'unsafe-eval'`. Corregir además las afirmaciones de `docs/ARCHITECTURE.md` §14.1 («sin errores de consola por CSP») y `docs/DESIGN_SYSTEM.md` §10.1 («buenas prácticas sin cambios (Testing: 100)»), que no se midieron: Playwright no emite como `console` los mensajes de CSP del navegador.

### Tests añadidos

- `tests/integration/testing-paid-periods-guard.test.ts`: carreras pago/edición con dos sesiones independientes (edición optimista y `UPDATE` directo, 10 rondas cada una); vías alternativas (`UPDATE` masivo, *upsert*, fechas cambiadas a la vez, función del trigger por `rpc`, anónimo, otro usuario); operaciones legítimas con pagos (periodicidad + categoría, pausar/cancelar/reactivar, inicio anterior + renovación posterior, varios pagos por la RPC).
- `tests/e2e/testing-iter2-edit-and-csp.spec.ts`: sin falsos conflictos en el listado y en el detalle (tras editar, pagar desde la UI y pausar), conflicto real con dos pestañas, CSP sin violaciones ni errores de consola en 8 pantallas (falla: QA-014), `connect-src` con Supabase y sin comodines ni `'unsafe-eval'`, anti-iframe desde otro origen con control positivo.

### Archivos modificados por Testing

- `tests/integration/testing-paid-periods-guard.test.ts` (nuevo)
- `tests/e2e/testing-iter2-edit-and-csp.spec.ts` (nuevo)
- `docs/QA_REPORT.md`
- `docs/SECURITY_REVIEW.md`
- `docs/REQUIREMENTS_TRACEABILITY.md`
- `docs/test-reports/etapa-09-audit-iter-2.md` (nuevo)
