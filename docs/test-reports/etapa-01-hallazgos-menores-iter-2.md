## Informe Testing
Veredicto: PASS
Tarea: 1.3 — Corrección de los hallazgos menores nuevos de la revisión de la tarea 1.2 (H-N1, H-N2, H-N3 y nota)
Iteración: 1/5 (segunda revisión de la rama)
Rama revisada: fix/etapa-01-hallazgos-menores
Commit base (HEAD): 3846ba3 — Estado del árbol: cambios sin commit: .env.test.example, .github/workflows/ci.yml, docs/ARCHITECTURE.md, docs/TESTING_GUIDELINES.md, package-lock.json, package.json, tests/helpers/test-env.ts (+13/−5)

### Comprobaciones ejecutadas (salida real)
| Comando | Resultado | Detalle |
|---|---|---|
| git branch --show-current | OK | fix/etapa-01-hallazgos-menores (no es main ni develop) |
| git status | OK | 7 archivos modificados sin commit; sin archivos sin rastrear |
| git log --oneline develop..HEAD | OK | 3846ba3 (tarea 1.2) |
| git log --oneline develop..main | OK | vacío |
| git diff develop...HEAD --stat | OK | 15 archivos, +597/−21 (tarea 1.2 ya revisada) |
| git diff --stat | OK | 7 archivos, +13/−5 |
| git ls-files \| grep -E '(^\|/)\.env' | OK | solo .env.example y .env.test.example |
| npm ci | OK | exit 0, 0 vulnerabilities |
| npm ls --depth=0 | OK | exit 0; @next/env@16.4.6 y next@16.4.6; siguen los 2 extraneous de sharp (@emnapi/runtime, @img/sharp-wasm32) ya analizados |
| Comparación lockfile vs HEAD (node, por entrada de `packages`) | OK | 1 sola entrada distinta: la raíz (`"@next/env": "16.4.6"` en devDependencies); `git diff --numstat` 1/0; node_modules/@next/env sigue en 16.4.6 |
| npm run lint | OK | exit 0 |
| npm run format:check | OK | exit 0, "All matched files use Prettier code style!" |
| npm run typecheck | OK | exit 0 |
| npm run test | OK | 5 archivos, 58 passed |
| npm run test:coverage | OK | exit 0 (0/0, sin código de aplicación instrumentado aún) |
| npm run build | OK | exit 0, rutas / y /_not-found estáticas |
| npm run test:e2e | OK | 2 passed (chromium) |
| npm run test:integration (sin config) | OK (falla esperada) | exit 1, UnsafeTestEnvironmentError: "faltan variables obligatorias: SUPABASE_ENV, NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY" + instrucciones |
| Validación YAML (js-yaml) | OK | jobs: quality, check-secrets, integration, e2e |
| Simulación check-secrets (script extraído del YAML, `bash -e`, `env -i`) | OK | ver tabla abajo |
| Búsqueda de secretos (git diff y git grep de JWT, sb_secret, sb_publishable, URLs de 20 caracteres de supabase.co) | OK | solo la ref ficticia `abcdefghijklmnopqrst` en tests; ningún secreto |
| Servidores / .env locales residuales | OK | nada escuchando en :3000; ningún .env local |

Simulación de check-secrets:

| Caso | exit | output |
|---|---|---|
| sin secretos ni ref | 0 | has-supabase=false |
| sin secretos, con ref | 0 | has-supabase=false |
| solo URL | 1 | — |
| solo clave | 1 | — |
| ambos sin ref | 1 | — |
| ambos con ref | 0 | has-supabase=true |
| ambos, ref "   " | 1 | — |
| ambos, ref " \t\n " | 1 | — |
| ambos, ref "\r\n" | 1 | — |
| ambos, ref con espacios alrededor | 0 | has-supabase=true |
| URL "   " + clave | 1 | — |
| URL + clave "\t\n" | 1 | — |
| ambos secretos de solo espacios/tab | 0 | has-supabase=false |
| ambos secretos "\n", sin ref | 0 | has-supabase=false |

### Criterios de aceptación
- [x] H-N1: `@next/env` en devDependencies con `16.4.6` = versión exacta de `next`; el lockfile solo cambia la entrada raíz (comparación por entrada de `packages`).
- [x] H-N2: TESTING_GUIDELINES §1.1 (línea 20) y ARCHITECTURE §7 atribuyen a `playwright-config.test.ts` la comprobación de `NODE_ENV=test` y variables de Supabase en el `webServer` (líneas 22-24 del test) y a `next-env-loading.test.ts` el comportamiento de `@next/env` (líneas 35 y 45).
- [x] H-N3: ref de solo espacios/tab/salto de línea con ambos secretos → exit 1; secretos de solo espacios → ausentes; casos previos sin cambios. integration y e2e reciben los valores originales.
- [x] Nota: .env.test.example, ARCHITECTURE §7 y el mensaje de `parseProjectRef` indican que se aceptan mayúsculas y se normalizan (coherente con `toLowerCase` en test-env.ts:77 y el test de test-env.test.ts:150).
- [x] npm ci, npm ls, lint, format:check, typecheck, test, test:coverage, build y test:e2e pasan; test:integration sin config falla con mensaje claro.
- [x] YAML válido; documentación coherente (README §«Pruebas y entornos» sigue siendo correcto); sin secretos.

### Hallazgos
- Ninguno bloqueante ni mayor.
- [H1][menor] .github/workflows/ci.yml:64-66 — `tr -d '[:space:]'` elimina también los espacios internos, no solo los de los extremos (a diferencia de `trim()` en readVariable). Solo afecta a la comprobación de vacío, así que no cambia el resultado. Informativo, no requiere acción.

### Tests añadidos
- Ninguno (los criterios afectan a dependencias, documentación y CI; se verificaron con la comparación del lockfile y la simulación del script).

### Archivos modificados por Testing
- docs/test-reports/etapa-01-hallazgos-menores-iter-2.md
