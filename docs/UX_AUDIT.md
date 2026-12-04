# Auditoría de experiencia de usuario y diseño visual — etapa 8

Auditoría hecha **antes** de cambiar nada (tarea 8.1, issue #29), sobre el build de producción de `develop` (`9c1e45e`) con el seed determinista del Supabase local (usuaria `ana@example.test`, datos ficticios; «hoy» = 4/12/2026). Fuentes de evidencia:

- Capturas reales de Playwright en `docs/screenshots/before/` (login, dashboard, suscripciones, categorías y pagos; 1440 y 375 px; claro y oscuro, con `prefers-color-scheme`). Todas las pantallas admitían el tema oscuro (por el tema del sistema; no había selector).
- Revisión del código (`src/app/globals.css`, `src/components/**`, `src/features/**/components`).
- Ratios de contraste calculados con la fórmula de WCAG 2.x sobre los colores en hexadecimal (los tokens iniciales estaban en `oklch`; se usó su equivalente hex aproximado, y se indica).

**No** se ejecutó axe-core sobre el estado inicial (la dependencia se añadió en esta tarea): no se listan infracciones automáticas del «antes». La revisión de accesibilidad automática del estado final está en `tests/e2e/ux.spec.ts` (ver «Verificación»).

Severidad: **alta** (incumple un requisito o bloquea a algunos usuarios), **media** (degrada claramente la experiencia o la legibilidad), **baja** (pulido).

## Hallazgos

| ID | Pantalla | Problema | Severidad | Evidencia | Corrección | Estado |
|---|---|---|---|---|---|---|
| A1 | Global | Paleta completamente neutra (primario negro en claro, blanco en oscuro): sin identidad de producto. En claro, el fondo de la página y el de las tarjetas eran blancos y solo un anillo al 10 % las separaba; en oscuro, fondo casi negro puro. | media | `before/*-1440-light.png`, `before/*-1440-dark.png`; `globals.css` (`--primary: oklch(0.205 0 0)`, `--background`/`--card: oklch(1 0 0)`) | Tokens nuevos: índigo `#4f46e5`/`#818cf8` sobre neutros fríos; fondo `#f5f6fa` / `#0b1120` y superficie `#ffffff` / `#151e2f` con sombra suave (`docs/DESIGN_SYSTEM.md`) | Resuelto |
| A2 | Global | No había selector de tema: solo se seguía el del sistema (RF-07.2 pide selector). | alta | `src/components/layout/` sin selector; capturas sin control de tema | `ThemeToggle` (Claro / Oscuro / Sistema) en la cabecera privada y en las pantallas de acceso; persistente con next-themes | Resuelto |
| A3 | Global | Sin notificaciones: el éxito de cada operación aparecía como alerta en línea entre la cabecera de la página y el contenido, desplazándolo (salto de maquetación) y sin estilo de éxito diferenciado (variante `default`). | media | `FormAlert variant="success"` en `categories-view`, `subscriptions-view`, `payments-view`, `dashboard-view`, `subscription-detail-actions` | Toasts con Sonner tras la respuesta real de la Server Action, sin duplicados (el toast es el único canal del éxito: la región `ActionStatus` en `<main>` se retiró en la iteración 2) | Resuelto |
| A4 | Global | Favicon por defecto de `create-next-app` y marca reducida a un icono genérico de Lucide (`WalletCards`). | baja | `src/app/favicon.ico` (commit de la etapa 1); `(auth)/layout.tsx`, `app-shell.tsx` | Símbolo SVG propio (`BrandMark`) y `src/app/icon.svg`; metadata de enlaces compartidos genérica | Resuelto |
| A5 | Global | La cabecera privada no indicaba la sección actual; en móvil solo mostraba «SubscriptionHub». | baja | `before/*-1440-*.png` (cabecera solo con email y menú), `before/*-375-*.png` | `CurrentSection` en la cabecera (texto, no encabezado) y símbolo de marca en móvil | Resuelto |
| A6 | Global | El elemento activo de la barra lateral apenas se distinguía: `bg-muted` (≈ `#f5f5f5`) sobre la barra (≈ `#fafafa`), ≈ 1,04:1. | media | `before/dashboard-1440-light.png` (barra lateral) | Fondo `sidebar-accent`, barra vertical primaria, icono en color primario y `aria-current` (ya existía) | Resuelto |
| A7 | Global | El velo de los diálogos y del menú móvil era `bg-black/10`: en el tema oscuro casi no separaba el diálogo del contenido. | baja | `src/components/ui/{dialog,alert-dialog,sheet}.tsx` | `bg-black/30` en claro y `bg-black/60` en oscuro | Resuelto |
| A8 | Formularios | Botones y campos de 32 px de alto (`h-8`), pequeños para uso táctil (cumplen el mínimo de 24 px de WCAG 2.5.8, pero son incómodos). | baja | `button.tsx`, `input.tsx`, `native-select.tsx` | Alto por defecto de 36 px (`h-9`), botones de icono de 36 px y elementos de navegación de 40 px | Resuelto |
| A9 | Suscripciones, dashboard | Colores fuera del sistema (`emerald`, `amber`, `red`, `sky` de Tailwind con variantes `dark:` a mano) en las insignias de estado y de renovación. | baja | `subscription-badges.tsx` | Tokens semánticos `success`, `warning`, `destructive`, `info` con su `*-foreground` (contraste AA en ambos temas) | Resuelto |
| A10 | Diálogos | Botón destructivo con texto rojo sobre fondo rojo al 10 %: ≈ 4,1:1 en claro (calculado con `#dc2626`, equivalente aproximado del token), por debajo de 4,5:1, y poco diferenciado de un botón secundario. | media | `button.tsx` (`variant: destructive`) | Botón destructivo sólido (`bg-destructive` con texto blanco en claro, 4,83:1; texto oscuro en oscuro, 6,81:1) | Resuelto |
| A11 | Errores | No había `not-found.tsx` global, `error.tsx` ni `global-error.tsx`: una ruta inexistente mostraba el 404 por defecto de Next (en inglés y sin la marca) y un error inesperado de renderizado, la página de error por defecto. | media | `src/app/` sin esos archivos (la carpeta de ARCHITECTURE §2 ya los preveía) | 404 con marca, explicación y «Ir al inicio»; `(app)/error.tsx` con «Reintentar» y salida al dashboard dentro del shell; `global-error.tsx` mínimo; sin trazas ni textos internos | Resuelto |
| D1 | Dashboard | La tabla «Gasto mensual por categoría» se recortaba a 1440 px: la columna «%» quedaba cortada y la tabla necesitaba desplazamiento horizontal interno (dona de 200 px al lado en una tarjeta de media anchura). | media | `before/dashboard-1440-light.png` y `-dark.png` («27,5 %» cortado) | Consulta de contenedor: la dona solo va al lado de la tabla si la tarjeta mide ≥ 36 rem; si no, se apila. Dona de 180 px | Resuelto |
| D2 | Dashboard | Gráficos sin identidad: barras grises y la barra del mes en curso en negro/blanco; la distribución por estado usaba gris y negro sin relación con los colores de estado. | baja | `before/dashboard-1440-*.png` | Tokens `chart-muted`/`chart-highlight` (índigo) y barras de estado con `success`/`warning`/gris, además del texto | Resuelto |
| D3 | Dashboard, suscripciones, pagos | Listas sin icono por suscripción: difícil de escanear (la maqueta del usuario usa favicons de terceros, que no se permiten). | baja | `before/subscriptions-1440-light.png`, `before/payments-1440-light.png` | `SubscriptionAvatar`: iniciales sobre el color de la categoría, decorativo (el nombre y la categoría siguen en texto) | Resuelto |
| D4 | Dashboard (375 px) | En «Próximas renovaciones» y «Últimos pagos», el bloque del importe pasaba a una segunda línea y quedaba desalineado respecto al nombre. | baja | `before/dashboard-375-light.png` | Fila con icono; por debajo de `sm` el nombre, la categoría, el importe y la fecha se apilan alineados a la izquierda (en «Próximas renovaciones» y «Renovaciones vencidas»); desde `sm`, importe a la derecha | Resuelto (ver `after/dashboard-375-*.png`) |
| P1 | Pagos (escritorio) | Tarjetas de pago muy altas: «Ver detalle» ocupaba una fila propia y dejaba mucho espacio vacío a 1440 px. | baja | `before/payments-1440-light.png` | «Ver detalle» al lado de las fechas a partir de `sm` | Resuelto |
| P2 | Pagos | Los filtros de fecha muestran `mm/dd/yyyy` en Chromium cuando el idioma de la interfaz del navegador es inglés (también en las capturas, con `locale: es-ES` en el contexto). Es el control nativo `input[type=date]`: su formato lo decide el navegador, no la página. | baja | `before/payments-*.png`, `after/payments-*.png` | No corregido: sustituirlo por un selector de fechas propio añadiría una dependencia y complejidad; en un navegador en español se muestra `dd/mm/aaaa`. Documentado en `DESIGN_SYSTEM.md` («Limitaciones») | No resuelto (limitación del navegador) |
| L1 | Acceso (login, registro, recuperación) | Sin selector de tema ni texto de marca; la tarjeta y el fondo eran del mismo color en claro. | baja | `before/login-*.png` | Selector de tema en la esquina, marca con símbolo, fondo `#f5f6fa` y tarjeta con sombra | Resuelto |

## Correcciones tras la revisión de Testing (iteración 2)

Informe: `docs/test-reports/etapa-08-user-experience-iter-1.md`.

| ID | Hallazgo | Corrección |
|---|---|---|
| H1 | Un fallo de red o una Server Action rechazada dentro de un diálogo llegaba a `(app)/error.tsx` y se perdía lo escrito. | `callAction` (`src/lib/call-action.ts`) envuelve cada `await` de una Server Action en los diálogos (categorías, suscripciones, cambio de estado, eliminar, registrar pago): sin respuesta, devuelve el mensaje genérico, que se muestra en línea (`role="alert"`) con el diálogo abierto y los valores conservados. Relanza `redirect()`/`notFound()`. `error.tsx` queda para errores de renderizado. |
| H2 | El éxito se anunciaba dos veces (toast y `ActionStatus` en `<main>`). | Se retira `ActionStatus`/`useActionFeedback`; el éxito solo se comunica con el toast (`notifySuccess`). |
| H3 | Anillo de foco `ring-ring/50` por debajo de 3:1. | Anillo opaco `ring-ring` (y `outline-ring`) en todos los controles; ratios en `DESIGN_SYSTEM.md` §2 (mínimo 3,75:1 en claro y 4,46:1 en oscuro). |
| H4 | Con Tab rápido el foco salía un instante del menú móvil. | `keepTabFocusInside` también en `SheetContent` (`src/components/ui/sheet.tsx`), como en los diálogos. |
| H5 | `notificationForOutcome` solo se usaba en tests. | Eliminada (con su tipo `ActionOutcome` y sus tests); el caso de error lo cubre `callAction`. |

## Lo que ya estaba bien (se conserva)

- Etiquetas en todos los campos, errores por campo con `aria-invalid` y `aria-describedby`, foco atrapado en los diálogos, Escape y devolución del foco, botones que se desactivan durante el envío (sin envíos duplicados) — verificados por los E2E de las etapas 3 a 7.
- Estados de carga con esqueletos de dimensiones coherentes, estados vacíos con acción y estados de error con «Reintentar» por pantalla.
- Gráficos `aria-hidden` con tabla alternativa; estados y renovaciones con texto e icono además del color.
- Sin desplazamiento horizontal a 375 px en las pantallas principales (E2E existentes).

## Verificación del estado final

- `tests/e2e/ux.spec.ts`: axe-core (`@axe-core/playwright`, reglas WCAG 2.0/2.1/2.2 A y AA) sin infracciones en login, registro, recuperación, dashboard, suscripciones, categorías, pagos, el diálogo «Nueva suscripción» y el menú móvil, en tema claro y oscuro. Durante el desarrollo detectó una infracción real (`aria-hidden-focus`: el anillo de Recharts tenía `tabindex="0"` dentro de un contenedor `aria-hidden`), corregida con `rootTabIndex={-1}`.
- Sin desplazamiento horizontal a 320, 375, 430, 768, 1024, 1440 y 1920 px en las 3 pantallas de acceso y las 4 privadas (con nombres largos e importes de 99.999,99 €).
- Capturas finales en `docs/screenshots/after/` (mismas pantallas, anchos y temas).
- La ausencia de infracciones automáticas **no** equivale a conformidad WCAG 2.2 AA completa: axe solo cubre una parte de los criterios. La revisión manual (teclado, foco, orden, textos alternativos de los gráficos) se resume en `docs/DESIGN_SYSTEM.md`, «Accesibilidad».
