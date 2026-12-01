# Directrices de pruebas — SubscriptionHub

Documento mantenido por el agente **Testing**. **Develop debe cumplirlo**: una entrega que no lo respete es `FAIL`.

## 1. Niveles de prueba

| Nivel | Herramienta | Ubicación | Qué cubre |
|---|---|---|---|
| Estático | ESLint, `tsc --noEmit`, Prettier (`npm run format:check`) | — | Errores de tipos, estilo y formato |
| Unitario | Vitest (`npm run test`; cobertura con `npm run test:coverage`) | `tests/unit/` | `src/lib/domain/*`, esquemas Zod, utilidades |
| Integración | Vitest (`npm run test:integration`) | `tests/integration/` | RLS y restricciones de BD contra el entorno Supabase de pruebas aislado (ver §1.1) |
| E2E | Playwright | `tests/e2e/` | Flujos de usuario en navegador |
| Build | `next build` | — | Que la app compila para producción |

### 1.1 Entorno de pruebas con base de datos

- Es **obligatorio** un entorno Supabase independiente y aislado para cualquier prueba que interactúe con la BD: Supabase local (CLI) o un proyecto remoto exclusivo para pruebas (ambos compatibles con los planes gratuitos). **Prohibido ejecutar pruebas automatizadas contra la BD de producción.**
- Desarrollo usa `.env.local` (plantilla `.env.example`); las pruebas usan `.env.test.local` (plantilla `.env.test.example`). `npm run test:integration` y `npm run test:e2e` cargan explícitamente `.env.test.local` y nunca `.env.local`; en CI las variables llegan de GitHub Secrets.
- La guardia `assertSupabaseTestEnv` (`tests/helpers/test-env.ts`) aborta si faltan variables, si `SUPABASE_ENV` no es `test`, si la URL no es válida, si `SUPABASE_PRODUCTION_PROJECT_REF` no es interpretable (ref o URL `https://<ref>.supabase.co`) o si la URL coincide con ella. En CI esa variable es **obligatoria** cuando existen los secretos de Supabase (el job `check-secrets` falla si falta). Detalle en `ARCHITECTURE.md` §7 y §8.
- El servidor que arranca Playwright usa `NODE_ENV=test`, por lo que Next.js no carga `.env.local` (`tests/unit/playwright-config.test.ts` verifica que el `webServer` usa `NODE_ENV=test`, y `tests/unit/next-env-loading.test.ts` fija el comportamiento de `@next/env`, declarada en `devDependencies` con la misma versión que `next`, que con ese valor no carga `.env.local`).
- Sin `.env.test.local` (ni variables en el entorno), `npm run test:integration` falla con un mensaje claro; nunca devuelve un éxito simulado.

## 2. Comprobaciones obligatorias por etapa

| Etapa | Git | lint | typecheck | format | unit | integración RLS | build | E2E | Otras |
|---|---|---|---|---|---|---|---|---|---|
| 0 | ✔ | — | — | — | — | — | — | — | Revisión documental (ver §6) |
| 1 | ✔ | ✔ | ✔ | ✔ | ✔ (smoke) | — | ✔ | ✔ (smoke) | CI configurada |
| 2 | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | — | Revisión de migraciones y políticas |
| 3–4, 6 | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ (flujos de la etapa) | — |
| 5, 7 | ✔ | ✔ | ✔ | ✔ | ✔ + cobertura | ✔ | ✔ | ✔ (flujos de la etapa) | — |
| 8 | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ (responsive y tema) | Revisión de accesibilidad |
| 9 | ✔ | ✔ | ✔ | ✔ | ✔ + cobertura | ✔ | ✔ | ✔ (suite completa) | `npm audit`, búsqueda de secretos |
| 10 | ✔ | — | — | — | — | — | ✔ (Vercel) | ✔ (smoke contra producción) | URL pública accesible |
| 11 | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | Documentación de entrega |

Correspondencia con comandos: Git = verificaciones de §2.1; format = `npm run format:check` (Prettier; existe desde la etapa 1 junto a `npm run format`); unit = `npm run test`; cobertura = `npm run test:coverage` (umbral 90 % de líneas en `src/lib/domain/`); integración RLS = `npm run test:integration`; E2E = `npm run test:e2e`.

Si una comprobación obligatoria no puede ejecutarse (p. ej. faltan credenciales del proyecto de pruebas), el resultado es `NO EJECUTADO` y el veredicto es `FAIL`, salvo que el brief del Orchestrator la excluya expresamente indicando el motivo.

### 2.1 Verificaciones Git (todas las etapas)

Estrategia de ramas en `CLAUDE.md` («Estrategia de ramas»). Testing revisa la misma rama en la que trabajó Develop y ejecuta, registrando la salida real:

| Verificación | Comando | Resultado esperado |
|---|---|---|
| Rama correcta | `git branch --show-current` | Coincide con el campo `Rama:` del brief (`feature/<NN>-<slug>` o `fix/<slug>`); nunca `main` ni `develop` |
| Árbol de trabajo | `git status` | Solo cambios coherentes con el handoff de Develop y con los tests/informes de Testing |
| Commits de la rama | `git log --oneline develop..HEAD` | Solo commits de la rama, en formato Conventional Commits |
| Diff respecto a develop | `git diff develop...HEAD --stat` y `git diff --stat` | Ningún archivo fuera del alcance del brief |
| Sin secretos rastreados | `git ls-files \| grep -E '(^\|/)\.env'` | Solo `.env.example` y `.env.test.example` (plantillas sin valores reales); ningún `.env.local`, `.env.test.local` ni otro `.env*` |
| Sin secretos en el diff | Revisión de `git diff` y `git diff develop...HEAD` | Sin claves, tokens, `service_role` ni URLs privadas |
| Sin cambios en `main` | `git log --oneline develop..main` | Salida vacía: `main` no tiene commits que no estén en `develop` (nada se ha commiteado ni integrado en `main` durante la tarea) |

Cualquier incumplimiento es un hallazgo `bloqueante`. Testing no crea ni cambia de rama, no commitea, no hace merge, rebase ni push.

### 2.2 Quality Gates

Una rama solo se integra en `develop` (por el Orchestrator, con `git merge --no-ff`) cuando: (1) Testing ha emitido `PASS` en la última iteración de cada tarea de la rama; (2) las comprobaciones de la tabla de §2 para la etapa (Git, `lint`, `typecheck`, `format:check`, `test`, `test:coverage`, `test:integration`, `test:e2e`, `build`, según aplique) se han ejecutado en esa rama con resultado real en verde; (3) el Orchestrator ha verificado que el diff de Testing solo toca rutas permitidas, y (4) que no hay secretos ni `.env.local` en el diff. La integración en `main` requiere además autorización explícita del usuario.

## 3. Pruebas obligatorias

### Unitarias (dominio) — cobertura ≥ 90 % de líneas en `src/lib/domain/` (`npm run test:coverage`)
- Coste anual y equivalente mensual para las 4 periodicidades (RN-01), incluyendo importes no divisibles. Valores esperados obligatorios (RN-04):
  - 10,00 € trimestral → coste anual 4.000 céntimos (40,00 €); equivalente mensual mostrado 3,33 €.
  - Tres suscripciones activas de 10,00 € trimestral → gasto anual 12.000 céntimos (120,00 €); gasto mensual 10,00 € (no 9,99 €).
  - 10,00 € semestral → 2.000 céntimos/año; mensual mostrado 1,67 € (166,66… redondeado half-up).
- Gasto mensual y anual: solo `active` suma; `paused` y `cancelled` no (RN-02, RN-03); el mensual se obtiene dividiendo el anual total entre 12, no sumando mensuales redondeados (RN-04).
- Próxima renovación: inicio futuro (= fecha de inicio), inicio hoy (= hoy), inicio pasado, fin de mes (31 → 28/29/30), año bisiesto (inicio mensual 31 ene 2028 → 29 feb 2028 → 31 mar 2028), cambio de año, las 4 periodicidades (RN-05, RN-06); `paused`/`cancelled` → sin próxima renovación (RN-07).
- Próximas renovaciones en 30 días: límites 0 y 30 incluidos, 31 excluido, excluye pausadas/canceladas (RF-05.4, RN-07).
- Dinero: conversión a céntimos, redondeo, formato `es-ES` EUR.
- `todayInMadrid` con reloj simulado cerca de medianoche UTC (RN-08).

### Unitarias (esquemas Zod)
- Categoría: nombre vacío, solo espacios, 51 caracteres, color inválido, color hex válido pero fuera de la paleta (RF-02.6).
- Suscripción: importe 0, negativo, 3 decimales, > 99.999,99; periodicidad/estado inválidos; nombre > 100; notas > 500; fecha inválida.
- Pago: fecha futura, importe ≤ 0.
- Mensajes de error en español.

### Integración (RLS) — entorno Supabase de pruebas aislado (§1.1), dos usuarios (`npm run test:integration`)
- Usuario B no puede leer, actualizar ni borrar categorías, suscripciones ni pagos de A.
- Usuario B no puede insertar filas con `user_id` de A.
- Usuario B no puede asociar una suscripción a una categoría de A ni un pago a una suscripción de A.
- Sin sesión (anon) no se lee nada.
- Restricciones de BD: importe ≤ 0 rechazado, nombre de categoría duplicado (mayúsculas distintas) rechazado, `status`/`cancelled_at` incoherentes rechazados, borrar categoría → `category_id` null, borrar suscripción → pagos borrados.

### E2E (Playwright) — flujos críticos
- Registro → dashboard vacío; logout; login; acceso a ruta protegida sin sesión redirige a `/login`.
- CRUD de categoría.
- CRUD de suscripción y cambio de estado; el dashboard refleja los totales esperados.
- Registrar y eliminar un pago; aparece en historial de la suscripción y global.
- Búsqueda y filtros (incluido que persisten en la URL).
- Responsive (viewport móvil 375 px) y cambio de tema en las pantallas principales (etapa 8).
- Smoke contra producción (etapa 10): carga `/login`, registro e inicio de sesión de un usuario de prueba.

Cada E2E crea su propio usuario con email único (`e2e+<timestamp>@example.test`) para no depender de estado previo.

## 4. Reglas para Develop

1. Todo cambio en `src/lib/domain/` o en un esquema Zod incluye sus tests unitarios.
2. Ejecutar antes de entregar: `npm run lint`, `npm run typecheck`, `npm run format:check`, `npm run test`, `npm run build`, y además los comandos que §2 exija para la etapa (`test:coverage`, `test:integration`, `test:e2e`), y reportar la salida real. `npm run test` no depende de red ni credenciales; las pruebas que las necesitan van en `test:integration`/`test:e2e`.
3. Sin `any`, `@ts-ignore`, `eslint-disable` ni `.skip`/`.only` en tests sin justificación aceptada por el Orchestrator.
4. Validación Zod en servidor en todas las Server Actions; nunca aceptar `user_id` del cliente.
5. RLS activado en toda tabla nueva, con políticas para las 4 operaciones.
6. Elementos interactivos con nombre accesible (label, `aria-label`) para que los tests usen `getByRole`/`getByLabel`.
7. Textos visibles en español; importes con `formatEUR`; fechas con el formateador de `dates.ts`.
8. No modificar ni borrar tests de Testing; discrepancias, al handoff.
9. Sin secretos en el código; variables nuevas en `.env.example` (desarrollo) o `.env.test.example` (pruebas), con valor vacío.
10. Los tests no dependen del orden de ejecución, de la fecha real (usar reloj simulado) ni de datos preexistentes.
11. Trabajar solo en la rama indicada en el brief (comprobarlo con `git branch --show-current`), nunca en `main` ni `develop`; no crear ni cambiar ramas, no commitear, no hacer merge, rebase, push ni force push; no versionar secretos ni `.env.local`.
12. Las pruebas con BD solo se ejecutan contra el entorno de pruebas aislado (§1.1), cargando `.env.test.local` y pasando por la guardia `assertSupabaseTestEnv`; nunca contra producción ni con `.env.local`.

## 5. Convenciones de tests

- Nombres descriptivos en español: `it('excluye las suscripciones pausadas del gasto mensual')`.
- Patrón Arrange-Act-Assert; un comportamiento por test.
- Playwright: selectores por rol/label/texto; `data-testid` solo como último recurso.
- Tests de regresión: nombrar con el ID del hallazgo (`// Regresión H3 etapa 5`).

## 6. Revisión documental (etapa 0)

- Existen todos los archivos exigidos por la etapa.
- Las definiciones de agentes tienen frontmatter válido (`name`, `description`, `tools`).
- Coherencia entre documentos: mismas etapas, mismas reglas de negocio, mismo modelo de datos, mismos comandos.
- Testing tiene prohibido modificar código de aplicación; Develop está obligado a cumplir este documento; el límite de 5 iteraciones está definido.
- `.gitignore` excluye `.env*` salvo `.env.example`; `.env.example` no contiene valores reales.
- No existe código de aplicación ni inicialización de Next.js.
- La estrategia de ramas (`CLAUDE.md`) y los Quality Gates (§2.2) están documentados de forma coherente en `CLAUDE.md`, los agentes, `AGENT_WORKFLOW.md`, `ROADMAP.md` y `README.md`.

## 7. Clasificación de hallazgos

| Severidad | Criterio | Bloquea |
|---|---|---|
| bloqueante | Falla una comprobación obligatoria, fuga de datos/secretos, funcionalidad del criterio no funciona | Sí |
| mayor | Regla de negocio incorrecta, caso límite roto, falta test obligatorio, incumplimiento de estas directrices | Sí |
| menor | Estilo, texto, mejora no requerida | No |
