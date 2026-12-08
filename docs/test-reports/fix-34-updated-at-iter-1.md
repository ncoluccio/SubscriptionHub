## Informe Testing
Veredicto: FAIL
Tarea: Issue #34 — precisión de microsegundos en `updated_at` (`isNewer` / `timestampMicros`)
Iteración: 1
Rama revisada: fix/updated-at-microseconds
Commit base (HEAD): 3c5bbe9 — Estado del árbol: cambios sin commit: `src/features/subscriptions/latest.ts` (Develop), `tests/unit/subscription-latest.test.ts` (Develop + Testing), `docs/test-reports/fix-34-updated-at-iter-1.md` (Testing)

### Comprobaciones ejecutadas (salida real)
| Comando | Resultado | Detalle |
|---|---|---|
| git branch --show-current | OK | `fix/updated-at-microseconds` (no es `main` ni `develop`) |
| git status / git diff --stat | OK | Solo `latest.ts` y el test unitario modificados por Develop |
| git log --oneline develop..HEAD | OK | Vacío: la rama no tiene commits propios; el trabajo está sin commit |
| git rev-parse main / git diff develop main --stat | Informativo | `main` = 12a8f43. El diff develop↔main no está vacío (38 archivos, docs y etapa 11): `develop` va por delante de `main` porque la etapa 11 no se ha integrado en `main`. El brief no fija el commit de `main`; nada de ese diff pertenece a esta rama |
| git diff develop...HEAD --stat | OK | Vacío (sin commits) |
| git ls-files \| grep .env | OK | Solo `.env.example` y `.env.test.example` |
| npm run lint | OK | Sin errores |
| npm run typecheck | OK | `next typegen` + `tsc --noEmit` sin errores |
| npm run format:check | OK | «All matched files use Prettier code style!» |
| npm run test | ERROR | 62/63 archivos; 1686 passed, **2 failed** (los 2 tests de regresión añadidos por Testing, ver H1) |
| npm run test:coverage | ERROR / parcial | Con la suite completa falla por los mismos 2 tests. Excluyendo esos 2 (`-t '^(?!.*revisión Testing)'`): 1686 passed, 2 skipped; All files 99,79 / 97,91 / 100 / 100; `lib/domain` 99,16 / 94,28 / 100 / 100 |
| npx supabase db reset | OK | Migraciones + seed aplicados |
| npm run test:integration | OK | 22 archivos, 404 passed |
| npm run build | OK | «Compiled successfully» |
| E2E_BASE_URL=http://localhost:3201 npm run test:e2e | OK | 140 passed (16,3 min), exit 0. Nota: durante la ejecución se lanzó por error un segundo `npm run build`; la suite pasó igualmente. Puerto 3201 libre al terminar |
| npx supabase db reset (final) | OK | BD local devuelta al estado de seed |
| npm audit --omit=dev | OK | found 0 vulnerabilities |
| Formato real de `updated_at` (PostgREST local, usuario de seed) | OK | `"2026-12-08T21:42:14.997459+00:00"`: 6 decimales (Postgres omite ceros finales) y offset `+00:00`; `timestampMicros` lo maneja (test añadido) |

### Criterios de aceptación
- [x] 1. Ordena diferencias de microsegundos (`.123456` < `.123457`; `.1234` < `.12345`) — tests de Develop pasan.
- [x] 2. Sin cambios con ms, segundos, offsets `Z`, `+00:00`, `+02:00`, `-05:30` y 0–6 decimales — tests de Develop pasan; sondeo manual con `-03:30`, sin zona (hora local, igual que antes) y formato Postgres `2026-12-07 19:55:21.123456+00` correctos.
- [ ] 3. Valores inválidos — **no se cumple** para entradas con doble fracción: ver H1.
- [x] 4. Hay tests de regresión que fallan con la implementación anterior — los de Develop (2 según el handoff).
- [ ] 5. Pasan las comprobaciones — `test` y `test:coverage` fallan por los tests de regresión de H1.

### Hallazgos
- [H1][mayor] src/features/subscriptions/latest.ts:16 y 30-36 — `timestampMicros` vuelve válidas cadenas que `Date.parse` rechaza, contradiciendo su contrato («`null` si no es válido») y el criterio 3. `FRACTION_PATTERN` acepta cualquier resto en `(.*)$` tras la fracción; si ese resto contiene otra fracción, se reinyecta en `Date.parse`.
  Reproducción: `timestampMicros("2026-12-07T19:55:21.123.456Z")` → `1796673321579000` (usa `.456` como milisegundos y suma `.123` como fracción); `"2026-12-07T19:55:21.5.5"` → `1796684122000000`; `"2026-12-07T19:55:21.123456.789+00:00"` → `1796673321912456`. `Date.parse` devuelve `NaN` en los tres.
  Esperado: `null` (y un candidato así no es «más nuevo», como con la implementación anterior). Obtenido: un instante válido; `resolveLatest(rememberLatest(empty, broken), shown)` devuelve `broken`.
  Impacto: regresión de comportamiento respecto a la versión anterior para entradas inválidas; poco probable con datos reales de PostgREST, pero rompe la garantía explícita del criterio 3.
  Sugerencia: validar la cadena completa antes de separar la fracción (p. ej. `if (Number.isNaN(Date.parse(value))) return null;` al principio, que mantiene exactamente el criterio anterior de validez), o restringir el resto a una zona: `/^(.*\d{2}:\d{2}:\d{2})\.(\d+)(Z|[+-]\d{2}(?::?\d{2})?)?$/i`.
- [H2][menor] src/features/subscriptions/latest.ts:23-27 — El resultado deja de ser entero seguro a partir de 2^53 µs (≈ año 2255): p. ej. `9999-12-31T23:59:59.999999Z` da `253402300800000000` (redondeado). Irrelevante para `updated_at = now()`; el comentario («cabe holgadamente») es correcto para fechas actuales. Sin acción necesaria; como mucho precisar el límite en el comentario.

### Tests añadidos
- tests/unit/subscription-latest.test.ts:
  - «timestampMicros: formato real de PostgREST (Supabase local)» — `.997459+00:00` y `.99745+00:00` (pasa).
  - «timestampMicros: null si la entrada completa no es válida aunque contenga hh:mm:ss.ffffff (revisión Testing)» — H1 (falla ahora; pasaría con la implementación anterior basada en `Date.parse`).
  - «un candidato mal formado con doble fracción no se considera más nuevo (revisión Testing)» — H1 a nivel de `resolveLatest` (falla ahora).

### Archivos modificados por Testing
- tests/unit/subscription-latest.test.ts
- docs/test-reports/fix-34-updated-at-iter-1.md
