## Informe Testing
Veredicto: PASS
Tarea: 10.1 «Preparación del despliegue de producción» (fase A), issue #33
Iteración: 2
Rama revisada: feature/10-production-deployment
Commit base (HEAD): 73db38a. Estado del árbol: cambios sin commit de Develop (los de la iteración 1 más las correcciones: `src/features/subscriptions/{actions,queries}.ts`, `components/use-subscription-dialogs.tsx`, `latest.ts` nuevo, `src/features/payments/actions.ts`, `src/lib/production-env.ts`, `next.config.ts`, `supabase/demo/seed-demo.sql` (comentarios), `docs/DEPLOYMENT.md`, `docs/PRODUCTION_CHECKLIST.md`, tests unitarios e integración nuevos) y los archivos de Testing listados al final.

Todo en local: Supabase local, E2E en `http://localhost:3201`, línea base en `:3203` (copia temporal del código confirmado, ya borrada), smoke en `:3202`. Sin servicios remotos, sin el puerto 3000 y sin leer `.env.local`/`.env.test.local` (las variables de prueba de la línea base y de la smoke salen de `npx supabase status -o env`, sin imprimirlas). Al terminar: ningún servidor en marcha y BD en estado de seed (2 usuarios; categorías/suscripciones/pagos 20/13/13).

### Comprobaciones ejecutadas (salida real)
| Comando | Resultado | Detalle |
|---|---|---|
| Git (§2.1): rama, `status`, `log develop..HEAD`, `rev-parse main`, `ls-files .env` | OK | Rama correcta; `develop..HEAD` vacío (todo sin commit); `main` = `04cda6f` sin cambios; solo `.env.example` y `.env.test.example` |
| `npm run lint` / `typecheck` / `format:check` | OK (0/0/0) | Al inicio y tras los cambios de Testing |
| `npm run test` | OK (0) | 1676 tests |
| `npm run test:coverage` | OK (0) | Líneas 100 %, sentencias 99,79 %, ramas 97,89 %; `latest.ts` medido |
| `npx supabase db reset` / `npm run test:db` | OK (0/0) | 133 tests pgTAP |
| `npm run test:integration` | OK (0) | 22 archivos, 404 tests |
| Repetición H1 con el diseño de carga de la iter. 1 (10 rondas = 30 GET por guardado): `:86` + `testing-stage10-stale-edit` `--repeat-each 5 --workers 2` | ERROR (1), explicado | 3 fallos/10; **los 3 con el botón «Guardando…» aún pendiente a los 10 s y 0 avisos de conflicto** (saturación, ver análisis) |
| Línea base (código confirmado, sin la corrección), carga ligera (1 ronda = 3 GET), 2 workers ×5 | Falla como se espera (1) | 6/10 fallos, **los 6 con el aviso de conflicto** y 0 pendientes |
| Corrección, misma carga ligera, 2 workers ×5 | OK | 10/10 |
| **Final**: `:86` + `testing-stage10-stale-edit` (2 tests, incl. el nuevo de dos pestañas) `--repeat-each 5 --workers 2` | OK (0) | 15/15 |
| Línea base con el spec final, 2 workers ×5 | Falla como se espera (1) | 7/15: la regresión 5/5 y `:86` 2/5, todos con aviso de conflicto; el test de dos pestañas pasa (también debe pasar sin la corrección) |
| `E2E_BASE_URL=http://localhost:3201 npm run test:e2e` (2 workers) | OK (0) | **188/188**; log del servidor: 0 errores |
| `npm run test:dev` (sin nada en paralelo) | OK (0) | 9/9; 0 errores e insights |
| `npm run build` | OK (0) | Sin la línea de validación (no es Vercel) |
| `VERCEL_ENV=production npx next build` (valores locales `http`) | Falla como se espera (1) | `ProductionEnvError` con nombres de variables; 0 URL/claves en el log |
| `VERCEL_ENV=production` con URL/clave/sitio https ficticios | OK (0) | Imprime 2 veces `[configuración] Variables de producción validadas (VERCEL_ENV=production): NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, NEXT_PUBLIC_SITE_URL.`; 0 apariciones de los valores en el log |
| `VERCEL_ENV=production` con `sb_secret_…` como clave pública | Falla como se espera (1) | «contiene una clave SECRETA»; el valor no aparece en el log |
| `npm audit` / `npm audit --omit=dev` | OK (0/0) | 0 vulnerabilidades |
| psql documentado (H3): `--single-transaction -c "set local subscriptionhub.demo_email = …" -f seed-demo.sql` | OK (0) | `creado` 9 suscripciones / 33 pagos; sin `set`: «demo: falta el email de la cuenta demo» |
| Smoke local `SMOKE_BASE_URL=http://localhost:3202 npm run test:smoke` | OK (0) | Sin demo: 5 pasan / 2 omitidos; con la cuenta demo local: 6 pasan / 1 omitido (HTTPS/HSTS); contraseña 0 veces en la salida; la cuenta conserva 9/33 (sin escrituras) |
| Gitleaks `git` / `dir` (imagen oficial, `--redact`, `MSYS_NO_PATHCONV=1`) | OK con falso positivo conocido (exit 1) | `git`: 1 (`tests/unit/secret-redaction.test.ts`); `dir`: 56, todas en archivos ignorados (`.env*.local`, `.next/`) salvo ese falso positivo |

### Análisis del bloqueo declarado por Develop
Confirmado: los fallos restantes eran **saturación del servidor local provocada por el diseño de carga de mi propia regresión**, no un defecto de H1.
- Con 10 rondas (30 GET simultáneos por guardado y, con 2 workers, también contra la spec `:86` que corre en paralelo), los 3 fallos medidos tienen la acción **pendiente** («Guardando…» deshabilitado a los 10 s) y **ningún** aviso de conflicto. El fallo de `:86` en esa misma ejecución también es «Guardando…»: la carga de mi spec afectaba a otras specs.
- Medición propia (diagnóstico temporal ya borrado, 1 worker, cuenta vacía): ráfagas de 1/3/6/15/30/60 GET autenticados simultáneos → máximo 499/203/156/477/1341/1856 ms. Una ráfaga aislada no es problemática; lo que satura es la carga sostenida (una ráfaga de 30 por cada guardado, en 7 rondas, × 2 workers, junto con las Server Actions y su revalidación). No lo considero un defecto de la app: es una carga muy por encima de la de una app personal en un único `next start` local con Supabase en Docker.
- Ajuste (mi spec): 1 ronda = 3 GET por guardado. Con él la línea base **sigue reproduciendo el falso conflicto** (6/10 y 7/15, siempre con el aviso de conflicto, 0 timeouts) y la corrección pasa 10/10 y 15/15 con 2 workers. La aserción «sin aviso de conflicto» no se ha relajado; sin reintentos ni esperas fijas.

### Criterios de aceptación
- [x] H1 corregido sin falsos conflictos: 15/15 con 2 workers ×5 (`:86` + regresión) y 188/188 en la suite completa; la misma regresión falla en la línea base con el aviso de conflicto (prueba de que reproduce el defecto).
- [x] Conflicto real entre pestañas sigue avisando: `testing-iter2-edit-and-csp.spec.ts:119` (en la suite) y el nuevo test de dos pestañas, que comprueba que la versión **recordada** por la primera pestaña no oculta un cambio posterior de otra: la edición obsoleta avisa y no guarda nada (5/5).
- [x] Casos límite (revisión de código y unitarios de Develop, `tests/unit/subscription-latest.test.ts`): si la relectura posterior al pago falla, `subscription` es `undefined` y se usa la versión de la página (sin errores; solo vuelve el comportamiento previo en ese caso raro, el pago ya está registrado). `resolveLatest` solo prefiere la versión recordada si su `updated_at` es estrictamente posterior; versiones iguales u otra pestaña posterior → la de la página; fechas ilegibles nunca se prefieren. Ver observación H4 sobre el mismo milisegundo.
- [x] H2: `assertProductionEnv` devuelve `validated|skipped`; la línea del log solo contiene nombres (comprobado con valores ficticios: 0 apariciones); checklist §2 y DEPLOYMENT §6.3 explican qué hacer si la línea no aparece (casilla de variables de sistema).
- [x] H3: el uso documentado (`set local` + `--single-transaction`; SQL Editor como una transacción implícita) funciona y, sin email, falla con el mensaje claro; test de integración del alcance incluido en los 404 que pasan.
- [x] Regresión completa en verde (tabla anterior).

### Hallazgos
- [H4][menor] `src/features/subscriptions/latest.ts:16-22` — `isNewer` compara con `Date.parse`, que trunca los microsegundos de `updated_at`. Si la versión de la página y la recordada difirieran en menos de 1 ms, se usaría la de la página (anterior) y volvería el falso conflicto. No es alcanzable desde la interfaz (la versión recordada sale de una petición posterior que tarda bastante más de 1 ms) y no afecta a la integridad (el servidor sigue detectando el conflicto). No bloquea; opcional: comparar con precisión de microsegundos o un contador de versión.
- (Observación, sin severidad) La relectura de `registerPayment` añade una consulta por pago; si falla, el pago ya está guardado y solo se pierde la mejora de H1 en ese caso. Aceptable.

### Tests añadidos o modificados
- `tests/e2e/testing-stage10-stale-edit.spec.ts`:
  - Carga reducida a 1 ronda (3 GET por guardado), con el motivo documentado; la aserción de «sin aviso de conflicto» no cambia.
  - Nuevo test «dos pestañas: la versión recordada no oculta un cambio posterior de otra pestaña».

### Archivos modificados por Testing
- `tests/e2e/testing-stage10-stale-edit.spec.ts`
- `docs/test-reports/etapa-10-deployment-iter-2.md` (este informe)

No se dejaron archivos temporales en el repositorio (el diagnóstico `tests/e2e/testing-diag-tmp.spec.ts` se borró; la copia de línea base estaba en el scratchpad y se eliminó).
