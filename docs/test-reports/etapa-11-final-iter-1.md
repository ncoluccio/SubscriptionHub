## Informe Testing
Veredicto: PASS
Tarea: Etapa 11, revisión final (tareas 11.1 «Documentación de entrega» y 11.2 «Auditoría final de requisitos»), issue #39
Iteración: 1
Rama revisada: feature/11-final-delivery
Commit base (HEAD): 14efcc4. El árbol confirmado coincide con `main` = `origin/main` = `v1.0.0` = `12a8f43`. Estado del árbol: hay cambios sin commit de varios autores:
- **Develop**: `README.md`, `docs/AGENT_WORKFLOW.md`, `docs/ARCHITECTURE.md`, `docs/DESIGN_SYSTEM.md`, `.env.example`, `package.json`, `src/lib/supabase/env.ts` y `supabase/seed.sql`. Nuevos: `docs/{AGENT_EVIDENCE,ARCHITECTURAL_DECISIONS,DELIVERY,INTERVIEW_GUIDE,LOCAL_DEVELOPMENT,PROJECT_SUMMARY}.md`, `docs/screenshots/production/`, `playwright.screenshots.config.ts` y `tests/screenshots/`.
- **Orchestrator**: `docs/DEVELOPMENT_LOG.md` y `docs/ROADMAP.md`. No los reviso como entrega.
- **Testing**: los archivos listados al final.

Sin escrituras en producción, sin suites completas contra producción, sin leer `.env.local` ni `.env.test.local` y sin usar el puerto 3000. Al terminar, la BD local está en estado de *seed* (2 usuarios; 20 categorías, 13 suscripciones y 13 pagos) y no queda ningún servidor en marcha.

### Comprobaciones ejecutadas (salida real)
| Comando | Resultado | Detalle |
|---|---|---|
| `git branch --show-current` / `rev-parse main origin/main` / `log develop..HEAD` / `ls-files .env` | OK | Rama correcta. `main` local = `origin/main` = `12a8f43` (H4 de la auditoría, resuelto). Solo están versionados `.env.example` y `.env.test.example` |
| Diff de `.env.example`, `src/lib/supabase/env.ts`, `supabase/seed.sql` y `package.json` (H3 de la auditoría) | OK | `.env.example`: solo un comentario sobre `screenshots:production`, sin valores. `env.ts`: solo el texto del error, que ahora remite a README «Instalación local», y esa sección existe. `seed.sql`: comentario que remite a `docs/LOCAL_DEVELOPMENT.md`. `package.json`: script `screenshots:production` |
| `npm ci` | OK (0) | 638 paquetes, 0 vulnerabilidades |
| `npm run lint` / `typecheck` / `format:check` | OK (0/0/0) | Repetidos al final, después de mis últimos cambios |
| `npm run test` | OK (0) | 63 archivos, 1676 pruebas (repetido al final: 1676) |
| `npm run test:coverage` | OK (0) | 99,79 / 97,89 / 100 / 100; umbrales global y de `src/lib/domain/` cumplidos |
| `npm audit` / `npm audit --omit=dev` | OK (0/0) | 0 vulnerabilidades |
| `npx supabase db reset` / `db lint --fail-on warning` / `npm run test:db` | OK (0/0/0) | Sin errores de esquema; 133 pruebas pgTAP, PASS |
| `npm run test:integration` | OK (0) | 22 archivos, 404 pruebas |
| `npm run build` | OK (0) | — |
| `E2E_BASE_URL=http://localhost:3201 npm run test:e2e` | OK (0) | **188 passed**, 0 omitidas; log del servidor: 0 errores y 14 avisos esperados |
| `npm run test:dev` (en solitario) | OK (0) | 9 passed; 0 errores e *insights* |
| Instalación desde cero: `git clone` en una carpeta temporal → `npm ci` → `.env.local` con `API_URL`/`PUBLISHABLE_KEY` de `npx supabase status -o env` → `npm run build` → `next start -p 3303` | OK | `npm ci` 0 (638 paquetes); build 0; `/login` 200; `/dashboard` 307 → `/login`. Copia borrada al terminar. No ejecuté `npm run dev` (usa el puerto 3000, prohibido). La BD se recreó antes con `db reset`, tal como indica el README |
| `SMOKE_BASE_URL=http://localhost:3303 SMOKE_DEMO_EMAIL=ana@example.test SMOKE_DEMO_PASSWORD=… npm run test:smoke` (instalación anterior, cuenta ficticia del *seed* local) | OK (0) | **16 passed, 1 skipped** (HTTPS/HSTS, que solo aplica a la URL pública). Los 9 pasos de `testing-demo-tour.spec.ts` pasan: **H1 de la auditoría cubierto también en local** |
| `SMOKE_BASE_URL=https://subscriptionhub-app.vercel.app npm run test:smoke` (sin cuenta demo) | OK (0) | 7 passed y 10 skipped (los recorridos con la cuenta demo) |
| Smoke del usuario con la cuenta demo (`DEVELOPMENT_LOG.md`, entrada de la etapa 11) | Registrada (no la ejecutó Testing) | 17 passed (28,9 s) |
| `npx supabase db query --remote --read-only` (después de la smoke del usuario) | OK | 1 usuario, 10 categorías, 9 suscripciones, 33 pagos y 0 sesiones abiertas: la smoke no escribió nada y el cierre de sesión funcionó |
| `curl` anónimo a producción, al repositorio y al raw de `.claude/agents/develop.md`; `gh repo view` | OK | 200 / 200 / 200; `PUBLIC` |
| Gitleaks `git --log-opts=--all --redact` | OK, con el falso positivo conocido (exit 1) | 40 commits; 1 coincidencia: `tests/unit/secret-redaction.test.ts:11` |
| Gitleaks `dir --redact` (montaje de solo lectura) | OK, con el falso positivo conocido (exit 1) | 78 coincidencias: `.next/` 75, `.env.local` 1 y `.env.test.local` 1, todos ignorados por Git (comprobado con `git check-ignore`); además, el falso positivo anterior. Ninguna en `docs/screenshots/`, `tests/screenshots/` ni en los documentos nuevos |
| `grep` de tokens (`ghp_`, `github_pat_`, `sb_secret_…` reales, JWT, `postgres://user:pass@`, tokens de Vercel, `team_`/`prj_`, ref del proyecto) en el árbol (versionado y sin versionar no ignorado) y en `git log --all -p` | OK | Solo aparecen valores ficticios de tests y menciones en informes. La ref del proyecto solo está en `supabase/.temp/` (ignorado). En mis dos documentos de esta etapa la he sustituido por `<ref>`, según la convención del proyecto |
| Logs de la CI (runs 47927900509 y 47923917714) | OK | 0 JWT, claves `sb_`, tokens ni variables `SMOKE_DEMO`; los valores locales aparecen enmascarados (`***`) |
| Capturas `docs/screenshots/production/*.png` (abiertas una a una) | OK | 8 PNG de 33 a 162 KB, 1280×800 (y 390×844 en móvil), sin metadatos de texto (solo los *chunks* IHDR/IDAT/IEND). Solo muestran datos ficticios de la demo y el email ficticio `demo@subscriptionhub.test` en la cabecera. Login vacío, sin contraseñas, tokens, paneles administrativos ni el enlace de entrega. Ver la observación M3 |
| Enlaces internos: comprobador propio sobre los 63 `.md` (archivos y anclas al estilo GitHub; validado antes con casos que debían fallar) | OK | 0 rotos |
| Mermaid: 4 bloques (README ×3, ARCHITECTURE ×1), `mermaid.parse` + `render` con Mermaid 11.17.2 en el Chromium de Playwright (instalado en una carpeta temporal, sin tocar `package.json`; validado antes con un diagrama erróneo) | OK | 4 válidos, 0 errores |
| Exactitud de la documentación | OK, con observaciones menores | Ver «Criterios» y M1 y M2 |

### Criterios de aceptación
- [x] **Exactitud de la documentación**, comprobada contra el log, `test-reports`, Git, `gh` y el código:
  - **`AGENT_EVIDENCE.md`, 5 casos.** Contrastados con sus informes: `user_already_exists`/429, 35 passed / 1 failed; `Array(1000)`, 332 / 1, 335; «20 rondas», 11 violaciones / 185 de 186, Lighthouse 96; 76–526 ms, 4 de 6, 3 de 5, 7/15; «17–21 s» y «60 GET» del log; `plan(22)` en el pgTAP del trigger. Commits `c4af448`, `3718b8a`, `37da95e`, `17c65ef`, `e8bccfd`, `73db38a`, `c9e40e7` y `d0d04ac`, con sus títulos. PR #26 = `9505fa7`. Run 47904352749. Issue #34 abierta.
  - **«37 revisiones: 11 FAIL / 26 PASS»:** coincide con los 37 informes hasta la etapa 10. Máximo de 3 iteraciones (etapa 9 y tarea 10.2). Ver M1.
  - **README: runs de la CI** 47570708918 (`c9e40e7`) y 47914492362 (`f8c8e94`) con 188 y 9 passed. Árbol de `c0e676e` = `12a8f43`.
  - **README: versiones del stack.** Coinciden con `package-lock.json`: TS 5.9.3, shadcn 4.23.1, base-ui 1.9.0, CLI de Supabase 3.5.0, etc. `engines` 24.x. `vercel.json` solo despliega `main`.
  - **README: umbrales de cobertura** de `vitest.config.mts`. `Cache-Control: private, no-store` en `src/proxy.ts`.
  - **README: «7 migraciones».** Correcto.
  - **`ARCHITECTURAL_DECISIONS.md`, 14 decisiones.** Fuentes existentes: secciones 4.8, 9.6, 12.3–12.12 y 14.1 de ARCHITECTURE, y D1–D18. Hechos comprobados en el código: `security definer`, `for update`, `unique (subscription_id, billing_period)`, `await connection()` y 10 páginas con `instant = false`. `dangerouslySetInnerHTML` no se usa.
  - **Funcionalidades listadas.** Todas existen. Las «Mejoras futuras» están marcadas como no implementadas.
  - **Redacción.** «Invulnerable» solo aparece negado. Autor: solo nombre y GitHub. `DELIVERY.md` no contiene credenciales ni enlaces personales.
- [x] **Enlaces internos y anclas:** 0 rotos. Corregidas por Testing las referencias obsoletas a secciones del README en `tests/helpers/test-env.ts:40` y `tests/visual/capture.mts:15`, que ahora apuntan a `docs/LOCAL_DEVELOPMENT.md`. Quedan dos referencias de Develop (M2).
- [x] **Mermaid:** sintaxis válida (4 de 4).
- [x] **Instalación local reproducible:** seguida desde un clon limpio, salvo `npm run dev` (puerto 3000). La app compila, arranca y funciona con la cuenta del *seed* (smoke 16/16 aplicables).
- [x] **Capturas** sin datos sensibles y de tamaño razonable.
- [x] **Secretos:** ninguno en el código, los documentos, la configuración, los scripts, los tests, las capturas, los logs de la CI ni el historial. No he podido buscar la contraseña de la demo porque no la tengo; el email de la demo no aparece en ningún archivo versionado y las capturas muestran el login vacío.
- [x] **Quality Gates completos** en verde, con resultado real (tabla anterior y `QA_REPORT.md` §0.5).
- [x] **Producción y GitHub accesibles de forma anónima.** Smoke sin cuenta demo: 7/7.
- [x] **`REQUIREMENTS_TRACEABILITY.md` actualizado:** R15 pasa a PASS (smoke del usuario 17/17 más la consulta de solo lectura de Testing); R-DOC pasa a PASS; R17 sigue PENDING (formulario); R09 se mantiene en PASS con la evidencia indirecta del plan Free. **`QA_REPORT.md` §0** actualizado, con §0.5 «Quality Gates finales de la etapa 11».

### Hallazgos
No hay hallazgos bloqueantes ni mayores. Las observaciones menores son de documentación de Develop: se reportan y no las he corregido.

- **[M1][menor] Cifras con fecha de corte sin indicar.**
  - `README.md:110` (y las mismas cifras en `docs/AGENT_WORKFLOW.md` §3, `PROJECT_SUMMARY.md`, `DELIVERY.md`, `INTERVIEW_GUIDE.md` y `ARCHITECTURAL_DECISIONS.md` ADR-14) dice «37 revisiones de Testing con informe, 11 FAIL y 26 PASS». Es exacto hasta la etapa 10, pero la etapa 11 añade `etapa-11-audit-iter-1.md` (PASS) y este informe. Con ellos hay 39 informes: 11 FAIL y 28 PASS.
  - `README.md:205` (tabla «Testing», fila «Smoke de producción») sigue con «7 passed… (suite de 7)». La suite actual tiene 17 pruebas, y el 07/12 el usuario la ejecutó con la cuenta demo: 17 passed.

  Sugerencia: indicar «hasta la etapa 10» o actualizar las cifras al cerrar la etapa, y actualizar la fila de la smoke.
- **[M2][menor] Referencias a secciones del README que ya no existen o están en otra parte.**
  - `.env.test.example:5` remite a «README.md, «Pruebas y entornos»», que ahora está en `docs/LOCAL_DEVELOPMENT.md`.
  - `playwright.screenshots.config.ts:9` remite a «README, «Capturas de pantalla»», pero las instrucciones de uso están en «Ejecución de pruebas»; «Capturas de pantalla» es la galería.

  Testing no puede tocar esos archivos.
- **[M3][menor, cosmético] Formato de fecha en inglés en una captura.** `docs/screenshots/production/06-payments.png`: los campos de fecha vacíos («Pagado desde/hasta») muestran el marcador `dd/mm/yyyy`, el de Chromium en inglés. `--lang=es-ES` corrigió la fecha rellenada de `07-…png` (`08/12/2026`), pero no el marcador de los campos vacíos. No afecta a la app real del usuario, cuyo navegador usa su propio idioma. Opcional: aceptarlo o documentarlo.

### Tests añadidos y modificados
- `tests/helpers/test-env.ts:40` y `tests/visual/capture.mts:15`: referencias de documentación actualizadas a `docs/LOCAL_DEVELOPMENT.md`. Cambio solo de texto; lint, typecheck, formato y `test` en verde.
- `tests/smoke/testing-demo-tour.spec.ts` (de la tarea 11.2): sin cambios. Ahora está verificado en local (9/9) y en producción por el usuario (17/17 en la suite).

### Archivos modificados por Testing
- `docs/REQUIREMENTS_TRACEABILITY.md`: R15, R-DOC, resumen, cabecera y la ref del proyecto cambiada por `<ref>`.
- `docs/QA_REPORT.md`: §0.1, §0.4 y §0.5 nueva, y la nota de §0.
- `docs/test-reports/etapa-11-audit-iter-1.md`: solo la ref del proyecto cambiada por `<ref>`, por coherencia con la convención del proyecto.
- `docs/test-reports/etapa-11-final-iter-1.md`: este informe.
- `tests/helpers/test-env.ts` y `tests/visual/capture.mts`: solo comentarios y texto de ayuda.
- `tests/smoke/testing-demo-tour.spec.ts`: creado en la tarea 11.2; no ha cambiado en esta revisión.

Todos los artefactos temporales (clon, instalación de Mermaid, informes JSON de Gitleaks y logs) están en la carpeta temporal de la sesión, fuera del repositorio.
