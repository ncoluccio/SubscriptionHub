# Roadmap — SubscriptionHub

Cada etapa se completa con el ciclo Develop → Testing de [AGENT_WORKFLOW.md](AGENT_WORKFLOW.md). Una etapa se cierra solo cuando todas sus tareas tienen `PASS` y se cumplen sus criterios de aceptación. Las comprobaciones de cada etapa están en [TESTING_GUIDELINES.md §2](TESTING_GUIDELINES.md).

| # | Etapa | Estado |
|---|---|---|
| 0 | Configuración multiagente | En revisión |
| 1 | Inicialización técnica | Pendiente |
| 2 | Base de datos y seguridad | Pendiente |
| 3 | Autenticación | Pendiente |
| 4 | Categorías | Pendiente |
| 5 | Suscripciones | Pendiente |
| 6 | Pagos | Pendiente |
| 7 | Dashboard | Pendiente |
| 8 | Experiencia de usuario | Pendiente |
| 9 | QA y seguridad | Pendiente |
| 10 | Publicación | Pendiente |
| 11 | Entrega | Pendiente |

---

## Etapa 0 — Configuración multiagente

**Objetivo**: definir agentes, requisitos, arquitectura, pruebas y plan sin escribir código.

Entregables: `CLAUDE.md`, `.claude/agents/develop.md`, `.claude/agents/testing.md`, `docs/{REQUIREMENTS,ARCHITECTURE,TESTING_GUIDELINES,ROADMAP,AGENT_WORKFLOW,DEVELOPMENT_LOG}.md`, `README.md`, `.gitignore`, `.env.example`.

Criterios de aceptación:
- [ ] Existen los 12 archivos.
- [ ] `CLAUDE.md` define al Orchestrator, el ciclo PASS/FAIL, el límite de 5 iteraciones y el reporte de bloqueo.
- [ ] Develop y Testing son subagentes nativos con frontmatter válido; Develop está obligado a cumplir `TESTING_GUIDELINES.md`; Testing solo puede modificar tests y documentación de pruebas.
- [ ] Requisitos funcionales, no funcionales y reglas de negocio definidos y numerados.
- [ ] Modelo de datos, RLS y arquitectura modular definidos.
- [ ] Pruebas obligatorias y criterios de aceptación por etapa definidos.
- [ ] `.gitignore` excluye secretos; `.env.example` sin valores reales.
- [ ] No hay código de aplicación ni Next.js inicializado.
- [ ] Revisión documental de Testing con veredicto `PASS` registrada en `DEVELOPMENT_LOG.md`.

## Etapa 1 — Inicialización técnica

**Objetivo**: proyecto Next.js funcional con todas las herramientas configuradas.

Tareas: crear app Next.js (App Router, TypeScript strict, Tailwind, ESLint, `src/`); inicializar shadcn/ui; instalar Lucide, Recharts, Zod, `@supabase/ssr`, `@supabase/supabase-js`, `next-themes`; configurar Vitest y Playwright; scripts `lint`, `typecheck`, `test`, `test:e2e`, `build`; `ci.yml`; estructura de carpetas de ARCHITECTURE §2; página inicial placeholder en español.

Criterios de aceptación:
- [ ] `npm run lint`, `typecheck`, `test`, `build` pasan.
- [ ] Un test unitario smoke y un E2E smoke pasan.
- [ ] `tsconfig` con `strict: true`; `<html lang="es">`.
- [ ] Workflow de CI válido con lint, typecheck, test y build.
- [ ] Sin secretos versionados.

## Etapa 2 — Base de datos y seguridad

**Objetivo**: esquema, RLS y clientes Supabase.

Tareas: migración con enums, tablas, índices, checks, trigger `updated_at` y políticas RLS (ARCHITECTURE §3); clientes Supabase servidor/navegador; tipos `database.ts`; tests de integración RLS.

Criterios de aceptación:
- [ ] La migración se aplica sin errores en un proyecto Supabase limpio.
- [ ] RLS activado en las 3 tablas con políticas para las 4 operaciones.
- [ ] Tests de integración RLS y de restricciones (TESTING_GUIDELINES §3) pasan.
- [ ] No se usa `service_role` en ninguna parte.

## Etapa 3 — Autenticación

**Objetivo**: registro, login, logout y protección de rutas (RF-01).

Criterios de aceptación:
- [ ] Registro, login y logout funcionan con mensajes en español.
- [ ] Rutas protegidas redirigen a `/login` sin sesión; `/login` y `/register` redirigen a `/dashboard` con sesión.
- [ ] La sesión persiste al recargar.
- [ ] Esquemas de auth validados con Zod y testeados.
- [ ] E2E de autenticación pasa.

## Etapa 4 — Categorías

**Objetivo**: CRUD de categorías (RF-02, RN-11).

Criterios de aceptación:
- [ ] Crear, listar, editar y eliminar con confirmación.
- [ ] Nombre único por usuario (sin distinguir mayúsculas) con error claro.
- [ ] Al borrar, sus suscripciones quedan "Sin categoría".
- [ ] Tests de esquema y E2E de CRUD pasan.

## Etapa 5 — Suscripciones

**Objetivo**: CRUD, estados, periodicidades, búsqueda y filtros (RF-03, RF-06, RN-01, RN-05, RN-06, RN-09).

Criterios de aceptación:
- [ ] CRUD completo con validación en cliente y servidor.
- [ ] Cambio de estado con `cancelled_at` coherente.
- [ ] Próxima renovación correcta en listado y detalle.
- [ ] Búsqueda, filtros combinables y orden, reflejados en la URL.
- [ ] Tests unitarios de dominio (`billing.ts`) con cobertura ≥ 90 %.
- [ ] E2E de CRUD, estados y filtros pasan.

## Etapa 6 — Pagos

**Objetivo**: registro manual e historial (RF-04, RN-10).

Criterios de aceptación:
- [ ] Registrar pago con importe por defecto de la suscripción; fecha futura rechazada.
- [ ] Historial por suscripción y global con filtros de suscripción y fechas.
- [ ] Eliminar pago con confirmación.
- [ ] Tests de esquema y E2E pasan.

## Etapa 7 — Dashboard

**Objetivo**: métricas, próximas renovaciones y gráfico (RF-05, RN-02, RN-03, RN-07).

Criterios de aceptación:
- [ ] Gasto mensual y anual correctos según RN-01–RN-03 (verificado con datos conocidos en E2E).
- [ ] Contadores por estado y total pagado del mes.
- [ ] Próximas renovaciones (30 días, solo activas, ordenadas).
- [ ] Gráfico por categoría con colores de categoría y "Sin categoría".
- [ ] Estado vacío con llamada a la acción.

## Etapa 8 — Experiencia de usuario

**Objetivo**: pulido de UX (RF-07, RNF-03).

Criterios de aceptación:
- [ ] Responsive sin desbordamiento horizontal a 375 px en todas las pantallas.
- [ ] Tema claro/oscuro/sistema persistente y legible en todas las pantallas.
- [ ] Estados de carga, errores y toasts en todas las mutaciones.
- [ ] Navegación por teclado y labels en todos los formularios.
- [ ] E2E de responsive y tema pasan.

## Etapa 9 — QA y seguridad

**Objetivo**: verificación integral antes de publicar.

Criterios de aceptación:
- [ ] Suite completa (unit, integración, E2E) en verde; cobertura de dominio ≥ 90 %.
- [ ] `npm audit --omit=dev` sin vulnerabilidades altas o críticas.
- [ ] Sin secretos en el repositorio ni en el historial de git.
- [ ] Revisión de RLS y Server Actions sin hallazgos bloqueantes o mayores.
- [ ] CI en verde en GitHub.

## Etapa 10 — Publicación

**Objetivo**: producción pública (RNF-07, RNF-08). Requiere autorización del usuario para acciones en GitHub, Supabase y Vercel.

Criterios de aceptación:
- [ ] Repositorio en GitHub con código y archivos de agentes, sin secretos.
- [ ] Proyecto Supabase de producción con migraciones aplicadas.
- [ ] Despliegue en Vercel con variables de entorno configuradas; URL pública accesible sin login de Vercel.
- [ ] Smoke E2E contra producción pasa; URLs de redirección de Auth configuradas.

## Etapa 11 — Entrega

**Objetivo**: documentación final para la entrevista.

Criterios de aceptación:
- [ ] README con descripción, URL de producción, stack, instalación local, variables, scripts, pruebas y arquitectura multiagente.
- [ ] `DEVELOPMENT_LOG.md` completo con todas las ejecuciones reales e informes en `docs/test-reports/`.
- [ ] `ROADMAP.md` con todas las etapas cerradas.
- [ ] Comprobaciones finales en verde.
