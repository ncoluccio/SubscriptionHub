## Informe Testing
Veredicto: PASS
Tarea: 1.2 — Corrección de hallazgos menores de la revisión de la etapa 1
Iteración: 1
Rama revisada: fix/etapa-01-hallazgos-menores
Commit base (HEAD): 7f58373 — Estado del árbol: cambios sin commit de Develop (.env.test.example, .github/workflows/ci.yml, README.md, docs/ARCHITECTURE.md, docs/TESTING_GUIDELINES.md, package.json, package-lock.json, playwright.config.ts, tests/helpers/test-env.ts, tests/unit/test-env.test.ts, nuevo tests/unit/next-env-loading.test.ts) + tests añadidos por Testing (tests/unit/test-env-edge-cases.test.ts, tests/unit/playwright-config.test.ts) + este informe.

### Comprobaciones ejecutadas (salida real)
| Comando | Resultado | Detalle |
|---|---|---|
| git branch --show-current | OK | fix/etapa-01-hallazgos-menores (coincide con el brief; no es main ni develop) |
| git status | OK | Solo los 10 archivos modificados y el test nuevo del handoff (más los de Testing) |
| git log --oneline develop..HEAD | OK | Vacío (cambios sin commitear, como indica el brief) |
| git log --oneline develop..main | OK | Vacío |
| git diff develop...HEAD --stat / git diff --stat | OK | Primero vacío; segundo: 10 archivos, +364/−21 (coincide con el handoff) |
| git ls-files \| grep -E '(^\|/)\.env' | OK | Solo .env.example y .env.test.example |
| Búsqueda de secretos en git diff, git diff develop...HEAD y archivos nuevos | OK | Sin service_role, JWT, sb_secret ni tokens; solo refs ficticias (abcdefghijklmnopqrst, prodref456) |
| npm ci | OK | exit 0, found 0 vulnerabilities |
| npm ls --depth=0 | OK | exit 0; 28 directas; siguen extraneous @emnapi/runtime@1.11.3 y @img/sharp-wasm32@0.35.6 (ver H4) |
| npm run lint | OK | exit 0, sin avisos |
| npm run format:check | OK | All matched files use Prettier code style! |
| npm run typecheck | OK | exit 0 |
| npm run test | OK | Con lo entregado por Develop: 3 archivos, 37 passed. Tras los tests de Testing: 5 archivos, 58 passed |
| npm run test:coverage | OK | 37 passed, informe 0/0 en src/lib/domain, exit 0 |
| npm run build | OK | exit 0, rutas / y /_not-found estáticas |
| npm run test:e2e | OK | 2 passed (Chromium), exit 0 |
| npm run test:integration (sin configuración) | OK (falla como se espera) | exit 1 con "Pruebas con base de datos abortadas: faltan variables obligatorias: SUPABASE_ENV, NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY." + ayuda |
| H1 con .env.test.local temporal (test:integration) | OK | URL=https://prodfake123.supabase.co, REF=https://prodfake123.supabase.co → aborta "apunta al proyecto de producción (prodfake123)", exit 1; REF=https://PRODFAKE123.supabase.co/ → igual; URL de pruebas distinta y REF como URL → "No test files found", exit 1 (guardia superada); REF=prod-ref → aborta "SUPABASE_PRODUCTION_PROJECT_REF no es válida", exit 1 |
| H1 con .env.test.local temporal (test:e2e) | OK | Aborta en la carga de playwright.config.ts con "apunta al proyecto de producción (prodfake123)", exit 1 |
| Tests de regresión de Develop contra el test-env.ts anterior (copia temporal de `git show HEAD:tests/helpers/test-env.ts`) | OK | 17 tests fallan con el código anterior (12 de assertSupabaseTestEnv + 5 de parseProjectRef, inexistente); 37/37 con el nuevo |
| H5: .env.local temporal con centinela + DEBUG=pw:webserver npm run test:e2e | OK | El log del webServer (next build y next start) no muestra "Environments: .env.local"; 2 passed. Control: npm run build normal con el mismo .env.local muestra "- Environments: .env.local" |
| H5: efecto de NODE_ENV=test en la app compilada | OK | Build normal vs NODE_ENV=test npm run build: index.html prerenderizado idéntico (16111 bytes), mismos 11 chunks JS y mismo tamaño total (591359 bytes); `process.env.NODE_ENV` solo queda en los .map. next start con NODE_ENV=test vs por defecto (puerto 3100): cabeceras (sin date/etag) y cuerpo de / idénticos, 404 igual, sin avisos en el log |
| H2: script de check-secrets extraído del YAML (js-yaml) | OK | Sin secretos (con o sin ref) → has-supabase=false, ::notice::, exit 0; solo URL → ::error::, exit 1; solo clave → ::error::, exit 1; ambos sin ref → ::error::, exit 1; ambos con ref → has-supabase=true, exit 0. integration: needs+if sobre el output; e2e: needs sin if (se omite si check-secrets falla) |
| Validación YAML (js-yaml) | OK | Carga sin error; jobs quality, check-secrets, integration, e2e; coherente con ARCHITECTURE §8 |
| H4: package-lock.json vs `git show develop:package-lock.json` | OK | 717/717 entradas, ninguna añadida ni eliminada, 0 diferencias de versión/integrity/resolved; 227 cambios solo de la marca dev; raíz: shadcn movido a devDependencies. @img/sharp-wasm32 lo requieren solo @img/sharp-freebsd-wasm32 (os freebsd) y @img/sharp-webcontainers-wasm32 (cpu wasm32), opcionales de sharp; sharp-wasm32 no tiene restricción de plataforma → npm lo instala en win32 sin padre instalado → extraneous. Mismo estado en develop |
| H3: usos de shadcn | OK | Único uso: `@import "shadcn/tailwind.css"` en src/app/globals.css; build OK con shadcn en devDependencies |
| Limpieza | OK | Sin .env.local ni .env.test.local; puertos 3000, 3100 y 9323 libres; temporales borrados |

### Criterios de aceptación
- [x] H1 resuelto — parseProjectRef normaliza ref o URL; reproducción del caso original aborta en test:integration y test:e2e; valores no interpretables abortan. Casos límite adicionales de Testing (puerto, query/fragment, mayúsculas, tabulador, sufijos falsos `.supabase.co.evil.com`, `.supabase.com`, punto final, `.supabase.co`, `supabase.co`, localhost, comillas literales, 64 caracteres; URL de pruebas con mayúsculas, puerto, punto final y ruta; ref prefijo de otra) todos correctos.
- [x] H2 resuelto — check-secrets falla con secretos incompletos o sin la variable de ref; 5 casos simulados.
- [x] H3 resuelto — shadcn en devDependencies; build y E2E OK.
- [x] H4 justificado de forma verificable — análisis del lockfile confirmado de forma independiente; sin cambios de versión.
- [x] H5 resuelto — NODE_ENV=test en webServer; verificado con centinela y control; sin cambios en la app compilada ni en la respuesta del servidor.
- [x] Tests de regresión de la guardia en verde y fallarían con el código anterior (17 fallos con test-env.ts de HEAD).
- [x] npm ci, lint, format:check, typecheck, test, test:coverage, build, test:e2e en verde; test:integration sin configuración falla con mensaje claro (pasar está excluido por el brief).
- [x] ci.yml YAML válido y coherente con ARCHITECTURE §8.
- [x] Documentación coherente (ARCHITECTURE §7 §8, TESTING_GUIDELINES §1.1, README, .env.test.example). La línea añadida por Develop en TESTING_GUIDELINES §1.1 es correcta (ver H-N2 para una mejora).
- [x] Sin secretos; ningún .env.local/.env.test.local en el árbol.

### Hallazgos
- [H-N1][menor] tests/unit/next-env-loading.test.ts:12 — importa `@next/env`, que no está declarado en package.json (es dependencia transitiva de next, fijada a 16.4.6 y elevada a node_modules). Funciona hoy, pero depende del hoisting de npm.
  Reproducción: `grep next/env package.json` → sin resultados; `package-lock.json` → `next.dependencies["@next/env"] = "16.4.6"`.
  Esperado: dependencias importadas declaradas. / Obtenido: import de una transitiva.
  Sugerencia: añadir `@next/env` a devDependencies con la misma versión exacta que next, o aceptarlo documentándolo.
- [H-N2][menor] docs/TESTING_GUIDELINES.md:20 — dice que el uso de NODE_ENV=test está «verificado por tests/unit/next-env-loading.test.ts», pero ese test solo fija el comportamiento de @next/env, no que playwright.config.ts use NODE_ENV=test (si se quitara, la suite seguiría en verde). Testing lo cubre ahora con tests/unit/playwright-config.test.ts (comprobado que falla con el playwright.config.ts de HEAD).
  Sugerencia: el Orchestrator puede autorizar a Testing a citar ambos tests en esa línea (y en ARCHITECTURE §7).
- [H-N3][menor] .github/workflows/ci.yml:53 — si la variable de repositorio SUPABASE_PRODUCTION_PROJECT_REF contuviera solo espacios, `[ -z "$PRODUCTION_REF" ]` la da por presente, pero la guardia (readVariable con trim) la trata como ausente y la barrera queda desactivada. Muy improbable.
  Reproducción: script de check-secrets extraído con SUPABASE_URL y SUPABASE_KEY definidos y PRODUCTION_REF=" " → has-supabase=true, exit 0.
  Esperado: fallo. / Obtenido: continúa.
  Sugerencia: recortar espacios antes de comprobar (p. ej. `[ -z "$(echo "$PRODUCTION_REF" | tr -d '[:space:]')" ]`).
- Nota (sin hallazgo): con NODE_ENV=test, `next start` no cambia la salida (verificado), pero paquetes de servidor no empaquetados que lean process.env.NODE_ENV en tiempo de ejecución verían "test". Hoy no hay ninguno relevante; conviene tenerlo presente cuando lleguen los E2E con Supabase (etapa 3).
- Nota: .env.test.example dice «solo letras minúsculas y dígitos», pero el parser también acepta mayúsculas (las normaliza). Sin impacto.

### Tests añadidos
- tests/unit/test-env-edge-cases.test.ts: casos límite de parseProjectRef y de la comparación con la URL de pruebas (20 tests).
- tests/unit/playwright-config.test.ts: regresión H5 a nivel de configuración: el webServer usa NODE_ENV=test y fija las variables de Supabase (falla con el playwright.config.ts anterior).

### Archivos modificados por Testing
- tests/unit/test-env-edge-cases.test.ts (nuevo)
- tests/unit/playwright-config.test.ts (nuevo)
- docs/test-reports/etapa-01-hallazgos-menores-iter-1.md (este informe)
