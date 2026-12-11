# Guía para la entrevista — SubscriptionHub

Material de apoyo para explicar el proyecto. Todo se basa en la implementación y en las evidencias del repositorio; cada respuesta indica dónde comprobarla. No sustituye a la documentación detallada ([ARCHITECTURE](ARCHITECTURE.md), [AGENT_WORKFLOW](AGENT_WORKFLOW.md), [QA_REPORT](QA_REPORT.md)).

## 1. Descripción del proyecto (unas 100 palabras)

SubscriptionHub es una aplicación web para gestionar suscripciones personales y gastos recurrentes, publicada en https://subscriptionhub-app.vercel.app. Permite registrar suscripciones y categorías, ver el gasto mensual y anual estimado, las próximas renovaciones y las vencidas, y llevar un historial de pagos registrados a mano. Está hecha con Next.js 16, TypeScript estricto y Supabase (PostgreSQL, Auth y Row Level Security), desplegada en Vercel y Supabase con coste cero. Las reglas críticas (dinero en céntimos, renovaciones a fin de mes, pagos atómicos sin duplicados) están en la base de datos y en lógica pura probada. Se desarrolló orquestando tres agentes de Claude Code con revisión independiente.

## 2. El funcionamiento multiagente en un minuto

Trabajé con tres agentes de Claude Code. El **Orchestrator** es la sesión principal: lee el roadmap, divide cada etapa en tareas pequeñas, escribe criterios de aceptación verificables y crea la rama. Después delega con la herramienta nativa de subagentes. **Develop** implementa en esa rama y devuelve un *handoff* con la salida real de lint, typecheck, tests y build. Luego **Testing**, que no puede tocar código de aplicación, revisa la misma rama sin fiarse del *handoff*: repite todas las comprobaciones, escribe pruebas de regresión y emite PASS o FAIL. Si hay FAIL, el Orchestrator reenvía los hallazgos íntegros a Develop, como máximo cinco veces. Solo con PASS, comprobaciones en verde y un diff de Testing limitado a sus rutas, hace commit, abre el PR y mergea con la CI en verde. Todo queda en un registro de ejecuciones reales: hasta la etapa 10, 37 revisiones, 11 de ellas FAIL corregidas.

## 3. Preguntas probables

### Next.js

- **¿Por qué no hay una API REST propia?** Server Components para leer y Server Actions para escribir cubren todo con menos superficie de ataque; la autorización la hace RLS en la BD ([ADR-01](ARCHITECTURAL_DECISIONS.md#adr-01--monolito-nextjs-sin-api-rest-propia)).
- **¿Cómo se protegen las rutas privadas?** El proxy (`src/proxy.ts`) renueva la sesión y redirige, pero no es la única barrera: el layout privado, cada página y cada Server Action vuelven a llamar a `getUser()` ([ARCHITECTURE §4.2](ARCHITECTURE.md#42-verificación-de-la-identidad)).
- **¿Qué problemas dio Next 16 con Cache Components?** Errores por `Date.now()` de supabase-js durante el prerender (resuelto con `await connection()`) y el aviso «Instant» en las páginas privadas (resuelto con `instant = false` y una comprobación automática de `next dev`, `npm run test:dev`).
- **¿Cómo se validan los formularios?** El mismo esquema Zod en el cliente y en la Server Action; la identidad nunca viene del cliente.

### Supabase y base de datos

- **¿Cómo se aísla a cada usuario?** RLS forzado en las tres tablas, una política por operación, `anon` sin privilegios, privilegios por columna y claves foráneas compuestas `(id, user_id)`; probado con usuarios reales y un cliente anónimo ([SECURITY_REVIEW](SECURITY_REVIEW.md)).
- **¿Usas `service_role`?** No, en ningún sitio: ni en la app, ni en los tests, ni en el seed ni en la CI. Lo que requiere privilegios se prueba con pgTAP en local.
- **¿Por qué hay funciones `SECURITY DEFINER`?** Solo dos, acotadas: crear las categorías predeterminadas al registrarse y registrar pagos. Ambas con `search_path` vacío y permisos de ejecución mínimos ([ADR-08](ARCHITECTURAL_DECISIONS.md#adr-08--registro-de-pagos-con-una-función-atómica)).
- **¿Cómo se gestionan las migraciones?** SQL versionado (7 migraciones), tipos generados y comprobados en la CI; en producción solo `db push` de migraciones, nunca el seed.

### Pagos y lógica de negocio

- **¿Cómo evitas pagos duplicados?** Índice único por renovación, bloqueo `for update` en la función y exigencia de que el periodo sea el pendiente; la interfaz además ignora el doble clic ([ADR-09](ARCHITECTURAL_DECISIONS.md#adr-09--prevención-de-pagos-duplicados)).
- **¿Qué pasa si dos pestañas registran el mismo pago?** Una lo registra; la otra recibe un conflicto y se refrescan los datos. Está probado con varias sesiones concurrentes.
- **¿Por qué no se pueden borrar pagos?** Son un historial contable: borrarlos rompería la coherencia con la renovación ya avanzada y el gasto registrado (D18).
- **¿Cómo calculas el gasto mensual sin errores de redondeo?** Se suman costes anuales en céntimos enteros y se divide entre 12 una sola vez al final (RN-04).
- **¿Y las renovaciones a fin de mes?** Día ancla: 31/01 → 29/02/2028 → 31/03, siempre desde la fecha de inicio. La renovación no avanza sola: si pasa sin pago, aparece como «Vencida» (RN-05, RN-06).
- **¿Cuál fue el defecto más serio encontrado?** QA-001: una edición abierta antes de un pago devolvía la renovación a un periodo ya pagado. Se corrigió con concurrencia optimista y un trigger en la BD ([AGENT_EVIDENCE](AGENT_EVIDENCE.md) caso 3).

### Testing

- **¿Qué tipos de pruebas hay?** Unitarias con cobertura mínima del 90 % de líneas (también solo en el dominio), integración contra Supabase local (RLS, concurrencia, paridad TS/SQL), pgTAP, E2E con Playwright, comprobación de `next dev`, accesibilidad con axe y una smoke no destructiva de producción. Cifras con fecha y origen en el [README](../README.md#testing).
- **¿Por qué no pruebas contra producción?** Está prohibido por diseño: una guardia aborta las pruebas con BD si el destino no es un entorno de pruebas identificado; en producción solo corre una smoke de solo lectura.
- **¿Cómo sabes que un test detecta el defecto?** Testing escribe la regresión para que falle antes de la corrección; en la etapa 10 lo demostró ejecutándola contra una copia del código sin la corrección ([AGENT_EVIDENCE](AGENT_EVIDENCE.md) caso 5).
- **¿Qué no está probado?** Firefox y Safari (solo Chromium automatizado) y algunas comprobaciones manuales en producción ([PRODUCTION_CHECKLIST](PRODUCTION_CHECKLIST.md)).

### Agentes de IA

- **¿Por qué tres agentes y no uno?** Para separar quien implementa de quien verifica: Testing no puede modificar código de aplicación y el Orchestrator no puede corregir código para que una revisión pase.
- **¿Cómo evitas resultados inventados?** Reglas explícitas: «no ejecutado» equivale a FAIL; Testing repite él mismo las comprobaciones; el registro solo admite ejecuciones reales con su salida; el Orchestrator verifica con *hashes* qué archivos tocó Testing. Aun así hubo errores: Testing detectó afirmaciones no medidas en la documentación (QA-014) y un dato incorrecto del propio Orchestrator sobre una ejecución de la CI ([AGENT_EVIDENCE](AGENT_EVIDENCE.md)).
- **¿Qué limitaciones tienen?** Contexto aislado (el brief debe ser autocontenido), posibles afirmaciones sin verificar y diagnósticos que pueden necesitar varias iteraciones (en la etapa 10, Develop devolvió `BLOQUEADO` y Testing tuvo que corregir el diseño de carga de su propia prueba).
- **¿Dónde estuvo la supervisión humana?** Los `push`, la integración en `main` y los cambios en servicios externos requieren autorización explícita del usuario. El usuario creó el proyecto de Supabase, autorizó la creación del de Vercel y la aplicación de las migraciones de producción, hizo él mismo las acciones con credenciales y decidió documentar la limitación del correo.
- **¿Cómo se comprueba que se usaron subagentes reales?** Las definiciones están en `.claude/agents/`; el registro recoge el error real de la primera invocación (`Agent type 'testing' not found`) y que no se simuló la revisión; hay un informe por cada revisión en [test-reports/](test-reports/).

### DevOps

- **¿Qué hace la CI?** Tres jobs obligatorios en cada push y PR a `develop`/`main`: calidad (lint, typecheck, formato, unitarias, cobertura, build), integración con un Supabase local efímero (migraciones, linter de BD, pgTAP, tipos al día, integración) y E2E con `test:dev`. No usa secretos ([ARCHITECTURE §8](ARCHITECTURE.md#8-cicd)).
- **¿Cómo despliegas?** Vercel despliega solo `main`; las vistas previas no tienen credenciales. Un build de producción con variables ausentes o inseguras se detiene (`src/lib/production-env.ts`).
- **¿Qué limitaciones tiene producción?** Sin SMTP propio no funcionan el registro con confirmación ni la recuperación por correo; Supabase Free se pausa tras inactividad ([DEPLOYMENT](DEPLOYMENT.md) §5.3 y §13).
- **¿Cuánto cuesta?** Cero: GitHub Free, Supabase Free y Vercel Hobby.

## 4. Material de referencia para las preguntas del formulario

Las cuatro preguntas del formulario de entrega aún no se conocen. Material para responderlas con datos verificables:

| Tema | Dato | Fuente |
|---|---|---|
| URL y versión | https://subscriptionhub-app.vercel.app, `1.0.0`, `main` = `12a8f43` | [DELIVERY](DELIVERY.md) |
| Repositorio | https://github.com/nicolasmcoluccio/SubscriptionHub (público) | — |
| Definición de agentes | `CLAUDE.md`, `.claude/agents/develop.md`, `.claude/agents/testing.md` | [AGENT_WORKFLOW](AGENT_WORKFLOW.md) |
| Volumen de revisiones | Hasta la etapa 10: 37 revisiones de Testing (11 FAIL, 26 PASS); máximo 3 iteraciones en una tarea | [DEVELOPMENT_LOG](DEVELOPMENT_LOG.md), [test-reports/](test-reports/) |
| Casos de corrección | 5 casos FAIL → PASS documentados | [AGENT_EVIDENCE](AGENT_EVIDENCE.md) |
| Resultados de pruebas | Unitarias, integración, pgTAP, E2E, CI y smoke con fecha y origen | [README](../README.md#testing), [QA_REPORT](QA_REPORT.md) |
| Seguridad | RLS, sin `service_role`, cabeceras, riesgos residuales | [SECURITY_REVIEW](SECURITY_REVIEW.md) |
| Decisiones técnicas | 14 decisiones con contexto y consecuencias | [ARCHITECTURAL_DECISIONS](ARCHITECTURAL_DECISIONS.md) |
| Limitaciones | Correo de Auth, plan Free, navegadores, diferidos | [README](../README.md#limitaciones-conocidas) |
| Credenciales demo | Se entregan en privado en el formulario; nunca en el repositorio | — |
