# Sistema de diseño — SubscriptionHub

Etapa 8 (tarea 8.1, issue #29). Describe la identidad visual, los tokens, los componentes reutilizables y las reglas de temas, responsive, notificaciones, estados y accesibilidad. La auditoría inicial y lo corregido están en [UX_AUDIT.md](UX_AUDIT.md); las capturas, en `docs/screenshots/before/` y `docs/screenshots/after/`.

## 1. Identidad

- **Principios**: claridad financiera (importes grandes, tabulares y alineados; estimado y registrado siempre rotulados), sobriedad (un color de marca, sombras suaves, sin gradientes ni ilustraciones), confianza (contraste AA, estados con texto) y producto SaaS moderno (barra lateral, tarjetas, tipografía Geist).
- **Color de marca**: índigo. La paleta propuesta por el usuario (`#6366f1` primario) se ha ajustado para garantizar contraste AA: `#6366f1` sobre blanco da 4,47:1 (no llega a 4,5:1 para texto), así que el primario en claro es `#4f46e5` (6,29:1 con texto blanco; 5,82:1 como texto sobre el fondo `#f5f6fa`). `#6366f1` se conserva como color de foco (`--ring`). En oscuro el primario es `#818cf8` (el «secundario» del usuario) con texto `#0b1120` (6,31:1). Fondos y superficies siguen la propuesta: `#f5f6fa` / `#ffffff` en claro y `#0b1120` / `#151e2f` en oscuro.
- **Marca**: `BrandMark` (`src/components/layout/brand.tsx`), un SVG propio (tarjeta blanca sobre cuadrado índigo) que usa los tokens y por tanto se adapta al tema; `Brand` añade el nombre «Subscription**Hub**». El favicon es el mismo símbolo (`src/app/icon.svg`). Sin logotipos ni recursos de terceros.
- **Iconos de suscripción**: `SubscriptionAvatar` (iniciales con `subscriptionInitials`, fondo al 16 % del color de la categoría y borde de ese color). Nunca favicons de terceros ni servicios externos. Es decorativo: el nombre y la categoría van siempre en texto al lado.
- **Tipografía**: Geist (variable, `next/font`, autoalojada). Encabezado de página `text-2xl font-semibold tracking-tight`; secciones `text-base font-semibold`; cuerpo `text-sm`; ayudas `text-xs text-muted-foreground`; importes `font-semibold tabular-nums`.

## 2. Tokens

Definidos en `src/app/globals.css` (variables CSS en `:root` y `.dark`, expuestas a Tailwind con `@theme inline`). Los componentes usan los tokens, nunca colores arbitrarios. Ratios calculados con la fórmula de WCAG 2.x:

| Token | Claro | Oscuro | Uso y contraste |
|---|---|---|---|
| `background` / `foreground` | `#f5f6fa` / `#0f172a` | `#0b1120` / `#e6e9f2` | Fondo de la página y texto principal |
| `card`, `popover` | `#ffffff` | `#151e2f`, `#1a2438` | Superficies (tarjetas, menús, diálogos, toasts); texto 13,75:1 en oscuro |
| `primary` / `primary-foreground` | `#4f46e5` / `#ffffff` | `#818cf8` / `#0b1120` | Acción principal, elemento activo; 6,29:1 y 6,31:1 |
| `secondary`, `accent` | `#eef0ff`, `#e8eaff` (texto `#3730a3`) | `#1e2940`, `#232f4a` | Fondos suaves (insignia «Estimado», hover del menú); 8,77:1 en claro |
| `muted` / `muted-foreground` | `#eef0f5` / `#5b6477` | `#1e2940` / `#94a0b8` | Texto secundario: 5,50:1 sobre el fondo y 5,94:1 sobre tarjeta (claro); 6,34:1 sobre tarjeta (oscuro) |
| `border` | `#e2e5ee` | `#263049` | Separadores y bordes de tarjeta (decorativos) |
| `input` | `#8b95a7` | `#64748b` | Borde de campos: 3,02:1 y 3,51:1 (≥ 3:1, WCAG 1.4.11) |
| `ring` | `#6366f1` | `#818cf8` | Anillo de foco (`focus-visible:ring-3 ring-ring`, sin opacidad) |
| `success` / `success-foreground` | `#16a34a` / `#166534` | `#4ade80` / `#86efac` | Activa, «Registrado»; texto sobre `bg-success/15`: 6,03:1 y 8,59:1 |
| `warning` / `warning-foreground` | `#d97706` / `#92400e` | `#fbbf24` / `#fcd34d` | Pausada, «Hoy»; 6,05:1 sobre `bg-warning/15` (claro) |
| `destructive` / `destructive-foreground` | `#dc2626` / `#991b1b` | `#f87171` / `#fca5a5` | Error, vencida, acciones destructivas; botón sólido 4,83:1 (blanco) y 6,81:1 (texto oscuro) |
| `info` / `info-foreground` | `#0284c7` / `#075985` | `#38bdf8` / `#7dd3fc` | Próxima renovación; 6,27:1 sobre `bg-info/15` (claro) |
| `chart-muted` / `chart-highlight` | `#7c83ee` / `#312e81` | `#5c6ac4` / `#c7d2fe` | Barras de la evolución y barra del mes en curso; ≥ 3:1 frente a la tarjeta |
| `shadow-card` | sombra de 1–3 px al 4–5 % | sombra de 1–2 px al 30 % | Elevación de tarjetas (`shadow-card`) |
| `radius` | `0.625rem` | — | Radios derivados `rounded-lg`, `rounded-xl`… |

- **Colores de categoría**: son datos del usuario (`src/features/categories/colors.ts`), independientes de los tokens semánticos; siempre acompañados del nombre de la categoría.
- **Espaciado**: escala de Tailwind (múltiplos de 4 px). Páginas `gap-6`; tarjetas `p-4`; listas `gap-3`. Contenido centrado con `max-w-5xl`/`max-w-6xl`.
- **Estados interactivos**: hover `bg-muted` o `primary/90`; foco `ring-3 ring-ring` (opaco) siempre visible con teclado; deshabilitado `opacity-50` y `pointer-events-none`; inválido `aria-invalid` con borde y anillo `destructive`.
- **Contraste del foco (WCAG 1.4.11 / 2.4.13, ≥ 3:1)**: el anillo se pinta con el token `ring` sin opacidad (antes `ring-ring/50`, que bajaba de 3:1; hallazgo H3 de la revisión de la etapa 8). En claro `#6366f1` da 4,47:1 sobre la tarjeta/barra lateral `#ffffff`, 4,14:1 sobre el fondo `#f5f6fa`, 3,92:1 sobre `muted` `#eef0f5` (hover), 3,94:1 sobre `sidebar-accent` `#eef0ff` (sección activa) y 3,75:1 sobre `accent` `#e8eaff`. En oscuro `#818cf8` da 6,31:1 sobre `#0b1120`, 5,59:1 sobre la tarjeta `#151e2f`, 5,99:1 sobre la barra lateral `#0f1729`, 5,20:1 sobre `popover` `#1a2438`, 4,87:1 sobre `muted`/`sidebar-accent` `#1e2940` y 4,46:1 sobre `accent` `#232f4a`. El anillo va por fuera del control, así que se mide contra la superficie que lo rodea. Lo mismo aplica al `outline` por defecto (`outline-ring`, `globals.css`) y al del selector de color de categoría.
- **Alturas**: botones y campos de 36 px (`h-9`), botones de icono 36 px, elementos de navegación 40 px (objetivos táctiles por encima de 24 px, WCAG 2.5.8).

## 3. Componentes

shadcn/ui (`src/components/ui/`, estilo `base-nova` sobre Base UI) ajustados solo donde hacía falta: `button` (alturas, destructivo sólido), `input`/`native-select`/`textarea` (superficie `bg-card`, alto 36 px), `card` (sombra), `alert` (variantes `destructive`, `success`, `info` con fondo suave), velos de `dialog`/`alert-dialog`/`sheet` más opacos, y `sonner` (nuevo).

Compartidos y de layout:

| Componente | Ubicación | Uso |
|---|---|---|
| `AppShell` | `components/layout/app-shell.tsx` | Barra lateral fija (`md+`), cabecera pegajosa y `<main id="contenido">` con enlace «Saltar al contenido» |
| `MainNav`, `CurrentSection` | `components/layout/main-nav.tsx` | Navegación con indicador activo (`aria-current`); nombre de la sección en la cabecera |
| `MobileNav` | `components/layout/mobile-nav.tsx` | Menú lateral modal en móvil; se cierra al navegar |
| `ThemeToggle` | `components/layout/theme-toggle.tsx` | Selector Claro / Oscuro / Sistema |
| `Brand`, `BrandMark` | `components/layout/brand.tsx` | Marca |
| `EmptyState` | `components/shared/empty-state.tsx` | Vacíos y búsquedas sin resultados (icono en círculo, título, explicación, acción) |
| `FormAlert` | `components/shared/form-alert.tsx` | Mensaje en línea de un formulario (`alert` para errores, `status` para éxito/información) |
| `ConfirmDialog` | `components/shared/confirm-dialog.tsx` | Confirmaciones (`alertdialog`, foco inicial en «Cancelar», destructiva diferenciada) |
| `notifySuccess`, `showNotification` | `components/shared/action-feedback.tsx` | Toast de éxito tras la respuesta `ok: true` de una Server Action |
| `callAction` | `lib/call-action.ts` | Llama a una Server Action desde un diálogo: si no hay respuesta (red caída, acción rechazada) devuelve `{ ok: false, error: GENERIC_ERROR_MESSAGE }`; `redirect()`/`notFound()` se relanzan |
| `SubscriptionAvatar` | `features/subscriptions/components/subscription-avatar.tsx` | Icono de suscripción por iniciales |

Evaluados y **no** creados (§13 de los requisitos): `PageHeader`, `StatCard`, `SearchInput`, `FilterBar`, `CurrencyAmount`, `DateDisplay`, `SectionCard`. Las cabeceras de página, tarjetas de indicadores, buscadores y filtros ya eran consistentes (mismas clases) y cada uno tiene necesidades distintas (filtros sincronizados con la URL, importes ya formateados por el dominio); una abstracción común no reducía código de forma apreciable. Los importes siguen formateándose con `formatEUR` y las fechas con `dates.ts`: ningún componente visual contiene lógica financiera.

## 4. Temas

- `next-themes` (ya instalado): `attribute="class"`, `defaultTheme="system"`, `enableSystem`, `disableTransitionOnChange`. Preferencia en `localStorage` (`theme`) del navegador; **no** se guarda en Supabase.
- Sin parpadeo: el script en línea de next-themes aplica la clase antes del primer pintado (se conserva la corrección de la issue #23 en `ThemeProvider`). `color-scheme` sigue al tema (controles nativos y barras de desplazamiento).
- Sin errores de hidratación: el botón del selector no depende del tema en el render (iconos sol/luna conmutados con `dark:`) y el valor del grupo de radio solo se lee al abrir el menú.
- Recharts usa variables CSS (`var(--chart-*)`, `var(--border)`, `var(--muted-foreground)`), así que los gráficos cambian con el tema sin volver a renderizar. Toasts, diálogos, esqueletos y vacíos usan tokens.
- `viewport.themeColor` colorea la barra del navegador móvil con el fondo de cada tema del sistema.

## 5. Layout, navegación y responsive

- **Escritorio (`md+`)**: barra lateral de 16 rem, fija y pegajosa (marca, cuatro secciones, «Cerrar sesión»). **No es colapsable**: con cuatro secciones no compensa el estado persistente, los tooltips y el foco que añade (decisión del Orchestrator 6).
- **Cabecera**: sección actual, selector de tema, email (`lg+`) y menú de usuario (identidad y cerrar sesión). Ningún botón sin función.
- **Móvil (< `md`)**: botón «Abrir menú de navegación» → panel lateral modal (foco atrapado de forma síncrona con `keepTabFocusInside`, como los diálogos: Tab y Mayús+Tab nunca dejan el foco fuera del panel; Escape, «Cerrar», se cierra al navegar y devuelve el foco). No se añadió barra de navegación inferior: duplicaría la navegación y el panel ya da acceso a todo.
- **Anchos comprobados**: 320, 375, 430, 768, 1024, 1440 y 1920 px sin desplazamiento horizontal global (E2E). Listas en tarjetas en todos los anchos (no hay tablas anchas que adaptar salvo la de categorías del dashboard, que usa una consulta de contenedor: dona al lado solo si la tarjeta mide ≥ 36 rem). Diálogos con `max-w-[calc(100%-2rem)]` y `max-h-[calc(100dvh-2rem)]`.

## 6. Notificaciones

- **Sonner** (componente de shadcn/ui), un único `<Toaster>` en `src/app/layout.tsx`: abajo a la derecha (ancho completo en móvil), botón «Cerrar notificación», región «Notificaciones», icono y color por tipo (éxito, error, aviso, información) además del texto.
- **Solo tras la operación real**: `notifySuccess` se llama en el `onSuccess` de cada diálogo, es decir, cuando la Server Action ha respondido `ok: true`. Nunca antes.
- **Sin duplicados**: el id de cada toast es tipo + texto (`buildNotification`, `src/lib/feedback.ts`); Sonner sustituye el anterior con el mismo id.
- **Errores en contexto**: los errores de un formulario o diálogo (validación, nombre repetido, «período ya abonado», categoría en uso…) se muestran en línea (`role="alert"`) donde está el foco y el diálogo sigue abierto conservando lo escrito. No se repiten en un toast para no anunciarlos dos veces.
- **Sin respuesta del servidor**: cada `await` de una Server Action en un diálogo pasa por `callAction` (`src/lib/call-action.ts`). Un fallo de red o una acción rechazada se convierte en el mensaje genérico «No se pudo completar la operación. Inténtalo nuevamente.», mostrado en línea (`role="alert"`) con el diálogo abierto y lo escrito intacto; el botón vuelve a estar disponible para reintentar. `src/app/(app)/error.tsx` queda solo para errores de renderizado. Las señales de Next (`redirect()`, `notFound()`) se relanzan con `unstable_rethrow`. Los formularios de acceso hacen lo mismo a través de `useAuthForm` (issue #47).
- **Un solo canal para el éxito**: el toast (región «Notificaciones», fuera de `<main>`, anunciado por Sonner). No hay una región de estado adicional en `<main>` (se retiró `ActionStatus` en la iteración 2: duplicaba el mensaje y no aportaba al usuario); el resultado también es visible en la propia lista (elemento creado, estado cambiado…). Las pantallas de acceso (login, registro, recuperación) mantienen sus mensajes en línea, que forman parte del flujo de la página.
- Textos breves en español sin información técnica (los traducen los módulos `errors.ts` de cada feature).

## 7. Estados de la interfaz

- **Carga**: esqueletos por pantalla dentro de `<Suspense>` con las mismas dimensiones que el contenido (dashboard, listados de suscripciones, categorías y pagos), `role="status"` con texto oculto; botones con «Guardando…», «Registrando…» y spinner. No se añadieron `loading.tsx`: los `<Suspense>` de cada página ya cubren la carga sin bloquear el shell. Sin retrasos artificiales.
- **Vacíos**: `EmptyState` (sin suscripciones → «Crear mi primera suscripción»; sin categorías; sin pagos → «Registrar el primer pago»; búsqueda sin resultados → «Limpiar búsqueda» / «Limpiar filtros»; sin próximas renovaciones → mensaje discreto). Tono neutro y borde discontinuo: no se confunden con errores.
- **Errores**: errores de datos por pantalla con «Reintentar» (`*-error.tsx` de cada feature); errores inesperados con `src/app/(app)/error.tsx` (dentro del shell, «Reintentar» e «Ir al dashboard») y `src/app/global-error.tsx` (último recurso, solo en claro); 404 global `src/app/not-found.tsx` con marca e «Ir al inicio» (HTTP 404 y `noindex`); «Suscripción/Pago no encontrado» sin revelar si existe (§11.8). Nunca trazas, textos internos ni mensajes de Supabase.

## 8. Accesibilidad (WCAG 2.2 AA aplicable)

- **Automática**: `@axe-core/playwright` en `tests/e2e/ux.spec.ts` con las reglas WCAG 2.0/2.1/2.2 A y AA en las pantallas de acceso, las cuatro privadas, un formulario en diálogo y el menú móvil, en ambos temas: 0 infracciones.
- **Revisión manual** (hecha en esta tarea): orden de foco y foco visible en la cabecera, el selector de tema (Enter, flechas, Escape devuelve el foco), el menú móvil y los diálogos; nombres accesibles de los botones de icono («Cambiar tema», «Menú de usuario», «Abrir menú de navegación», «Acciones de …», «Cerrar notificación»); encabezados (un `h1` por página, la sección de la cabecera no es un encabezado); estados y renovaciones con texto e icono además del color; gráficos `aria-hidden` sin foco con tabla alternativa; importes y fechas como texto.
- `prefers-reduced-motion: reduce` reduce a ~0 animaciones y transiciones (CSS global); Recharts ya tenía las animaciones desactivadas.
- **Limitación**: la ausencia de infracciones automáticas no equivale a conformidad completa. No se ha hecho una auditoría con lectores de pantalla reales (NVDA/VoiceOver) ni pruebas con usuarios.

## 9. Animaciones

Solo las de shadcn/ui y Sonner (aparición de diálogos, menús, panel móvil y toasts, 100–200 ms) y transiciones de color en hover. Sin librerías nuevas de animación; respetan `prefers-reduced-motion`.

## 10. Rendimiento

Revisión: los componentes cliente nuevos son los mínimos (`ThemeToggle`, `CurrentSection`, `Toaster`); `AppShell`, `Brand`, `EmptyState`, `SubscriptionAvatar`, `not-found` siguen siendo de servidor. Recharts solo se carga en `/dashboard`. No se añadió carga diferida (`next/dynamic`) de Recharts: el dashboard ya muestra un esqueleto mientras llegan los datos y no se midió una mejora que lo justifique.

Mediciones reales (build de producción de `npm run test:e2e`, `NODE_ENV=test` → bundle de producción; Windows 11, Node 24, Next 16.4.6; tamaños de `.next/static/chunks`, gzip con `gzip -c` por defecto):

| Medida | Resultado |
|---|---|
| JavaScript total del build (34 chunks) | 1.788.361 bytes sin comprimir |
| Chunk de Recharts | 466.494 bytes (132.320 gzip); solo lo referencia el manifiesto de `/dashboard`, no aparece en el HTML de `/login` ni `/forgot-password` |
| JavaScript de `/login` (chunks del HTML) | 588.083 bytes (179.594 gzip) |
| Chunk de Sonner (nuevo, en todas las páginas) | 39.238 bytes (10.977 gzip) |

- **No medido**: Lighthouse (rendimiento, CLS, LCP) y el tamaño de los chunks antes de la etapa (no se guardó el build inicial). No se fabrican puntuaciones.
- Dependencias: `sonner` (notificaciones, decisión del Orchestrator) y `@axe-core/playwright` (solo desarrollo). Ninguna otra.

### 10.1 Lighthouse (etapa 9, QA-013)

**Entorno y configuración** (Develop, 05/12/2026): Windows 11 Pro, Node 24.14.1, Next 16.4.6; build de producción con `NODE_ENV=test` (`.env.test.local`, Supabase local en Docker) servido con `NODE_ENV=test npx next start -p 3301`; Lighthouse 13.7.0 con `npx --yes lighthouse@13.7.0` (no está en `package.json`), Chrome del sistema 157 (`CHROME_PATH`, `--headless=new`), perfil por defecto (móvil, *throttling* simulado), solo la categoría de rendimiento; páginas privadas con la cookie de sesión de `ana@example.test` (seed: 8 suscripciones y sus pagos) pasada con `--extra-headers`. Laboratorio en una máquina de desarrollo: no representa a usuarios reales. Testing midió antes con otra cuenta (4 suscripciones y 4 pagos): `/dashboard` TBT 920–1.040 ms y rendimiento 77–79; `/payments` LCP 3,9–4,0 s y rendimiento 74–78 (QA_REPORT §5.16).

| Medición | Pantalla | Rendimiento | FCP | LCP | TBT | CLS |
|---|---|---|---|---|---|---|
| Antes (build con las correcciones de la etapa 9, sin cambios de rendimiento), 3 ejecuciones | `/dashboard` | 80 / 66 / 77 | 0,9–1,0 s | 1,0 / 3,7 / 0,9 s | 860 / 1.140 / 1.140 ms | 0 |
| | `/payments` | 89 / 88 / 90 | 1,0 s | 1,0 / 2,1 / 1,0 s | 440 / 440 / 420 ms | 0 |
| Experimento A: barras de la evolución con `next/dynamic` (`ssr: false`) y marcador de la misma altura | `/dashboard` | 61 / 62 / 77 | 0,9–1,1 s | 4,6 / 4,6 / 1,1 s | 1.060 / 950 / 1.040 ms | 0 |
| Experimento B: A + la dona de categorías también diferida (cota superior: Recharts fuera de la carga inicial) | `/dashboard` | 78 / 77 / 78 | 1,0 s | 1,0 s | 900 / 1.080 / 1.020 ms | 0 |
| Final (build de `npm run test:e2e`, código definitivo = «antes»), 3 ejecuciones | `/dashboard` | 81 / 67 / 61 | 0,9–1,0 s | 1,0 / 3,9 / 4,6 s | 800 / 910 / 1.050 ms | 0 |
| | `/payments` | 79 / 78 / 92 | 0,8–1,1 s | 3,9 / 3,9 / 1,0 s | 380 / 400 / 360 ms | 0 |
| | `/subscriptions` (1 ejecución) | 92 | 0,9 s | 0,9 s | 360 ms | 0 |

**Análisis**:

- **TBT de `/dashboard`**: casi todo es *scripting* de React DOM durante la hidratación (chunk de `react-dom`, 1,5–1,9 s de CPU simulada), porque `DashboardView` es un componente cliente que envuelve todo el dashboard. Diferir Recharts no lo reduce: con las barras diferidas (A) la media de TBT quedó igual (1.017 frente a 1.047 ms) y con los dos gráficos diferidos (B) también (1.000 ms), mientras el JavaScript transferido subió de 424 a 495 KiB (Recharts se descarga igualmente después). Diferir la dona además rompería la comprobación de colores de `testing-dashboard.spec.ts`, que lee los sectores del SVG sin esperar. **Se revirtió**: no hay mejora demostrable. Reducirlo exigiría convertir `DashboardView` en un componente de servidor con islas cliente pequeñas (diálogos, selector de periodo, gráficos), un cambio de arquitectura fuera del alcance de la etapa 9.
- **LCP de `/dashboard` y `/payments`**: el elemento LCP es un texto de las tarjetas de resumen (p. ej. «Suma de los pagos efectivamente registrados…» en `/payments`, la descripción del gasto mensual en `/dashboard`), que llega en el HTML transmitido dentro de `<Suspense>`; no hay imágenes ni recursos externos. Con el **mismo build** sale bimodal, 0,9–1,0 s o 3,7–4,6 s según la ejecución: el *throttling* simulado de Lighthouse (Lantern) lo ata en unas ejecuciones a la hidratación y en otras no (TTFB ~35 ms y retraso de renderizado del elemento ~700 ms medidos sin simulación). No se identificó un cambio acotado que adelante ese texto, que ya llega en el primer HTML.
- **CLS 0** en todas las mediciones. Accesibilidad: sin cambios en la interfaz respecto a la medición de Testing (100); no se volvió a medir.
- **Buenas prácticas** (corrección de la iteración 1, QA-014): en la iteración 1 se afirmó aquí «buenas prácticas sin cambios (Testing: 100)» sin haberlas medido, y era falso. Con la CSP nueva, Testing midió **96** en `/login` por la violación `script-src eval` que provocaba la comprobación de JIT de Zod. Tras configurar Zod con `jitless` (ARCHITECTURE §14.1), Develop volvió a medir el 05/12/2026 con el mismo entorno (build de producción de `npm run test:e2e`, `NODE_ENV=test npx next start -p 3301`, Lighthouse 13.7.0, Chrome 157, categorías de buenas prácticas y rendimiento, 2 ejecuciones por pantalla). Resultado: **buenas prácticas 100** en `/login`, `/dashboard`, `/subscriptions` y `/payments` (8/8 ejecuciones), con la auditoría `inspector-issues` superada y sin incidencias.

Conclusión: sin cambios de código por QA-013; el Orchestrator decide si queda `DEFERRED` (propuesta para la etapa 10 o posterior: medir en Vercel y, si se confirma, reducir el árbol cliente del dashboard).

## 11. Capturas

`tests/visual/capture.mts` (no forma parte de ninguna suite) inicia sesión con la cuenta ficticia del seed y guarda PNG de login, dashboard, suscripciones, categorías y pagos a 1440 y 375 px en claro y oscuro (`<pantalla>-<ancho>-<tema>.png`). Para regenerarlas:

```bash
npx supabase db reset                       # seed determinista (usuaria Ana)
NODE_ENV=test npm run build                 # carga .env.test.local, nunca .env.local
NODE_ENV=test npx next start --port 3301    # en otra terminal
npm run screenshots -- after http://localhost:3301
```

Las cifras del dashboard dependen de la fecha del día (el seed tiene fechas fijas). Solo se acepta un servidor local y solo aparecen datos ficticios (`@example.test`).

Las capturas de **producción** de la documentación de entrega (etapa 11) son otro script, de solo lectura con la cuenta demo: `npm run screenshots:production` (`tests/screenshots/`, `playwright.screenshots.config.ts`), que guarda en `docs/screenshots/production/`; uso en el [README](../README.md#ejecución-de-pruebas).

## 12. Decisiones y limitaciones

- Paleta ajustada para AA (ver §1); colores de categoría independientes de los semánticos.
- Sidebar no colapsable; sin barra de navegación inferior en móvil.
- Errores en línea y no en toasts (sin anuncios duplicados); éxito en toast + registro accesible.
- `global-error.tsx` se muestra solo en claro (sustituye al layout raíz y al proveedor de tema).
- Los campos de fecha nativos muestran el formato del idioma del navegador (`mm/dd/yyyy` en un Chromium en inglés).
- Capturas «después» con datos del seed a la fecha de ejecución; no se usan como regresión visual automatizada (cambian con la fecha).
