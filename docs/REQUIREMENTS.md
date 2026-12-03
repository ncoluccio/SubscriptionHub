# Requisitos — SubscriptionHub

Aplicación web para que una persona gestione sus suscripciones personales y gastos recurrentes: cuánto gasta al mes y al año, qué se renueva pronto, en qué categorías y qué pagos ha realizado.

## 1. Alcance

**Incluido**: registro/login/logout, dashboard de gastos, CRUD de suscripciones y categorías, historial y registro manual de pagos, próximas renovaciones, buscador y filtros, gráficos por categoría, responsive, modo claro/oscuro, español y EUR.

**Excluido**: pagos reales, integraciones bancarias, notificaciones por correo, multimoneda, importación/exportación, cuentas compartidas, panel de administración, APIs externas no necesarias.

## 2. Requisitos funcionales

### RF-01 Autenticación
- RF-01.1 Registro con email (obligatorio, válido, normalizado sin espacios y en minúsculas) y contraseña (mínimo 8 caracteres) con confirmación coincidente. La cuenta debe confirmarse con el enlace que se envía por correo antes de poder iniciar sesión; la pantalla lo indica con un mensaje claro y no revela si el email ya estaba registrado. _(Etapa 3: confirmación de correo activada en todos los entornos.)_
- RF-01.2 Login con email y contraseña; mensaje de error genérico si falla ("Email o contraseña incorrectos"), igual para un email inexistente. Tras el login se va a `/dashboard` o al destino interno solicitado (`next`, solo rutas privadas de una lista blanca). Opción de mostrar/ocultar la contraseña y enlaces a registro y recuperación.
- RF-01.3 Logout desde cualquier pantalla autenticada; tras salir no se puede volver a contenido privado (tampoco con "atrás").
- RF-01.4 Las rutas de la aplicación requieren sesión; sin sesión se redirige a `/login` (conservando el destino interno en `next`). Con sesión, `/login` y `/register` redirigen a `/dashboard`. `/` redirige según la sesión.
- RF-01.5 La sesión persiste al recargar la página y se renueva automáticamente; una sesión caducada o inválida que no se puede renovar lleva a `/login`.
- RF-01.6 Recuperación de contraseña: `/forgot-password` envía el correo nativo de Supabase (mismo mensaje exista o no la cuenta); su enlace lleva a `/reset-password` para fijar una contraseña nueva (mínimo 8, con confirmación). Los enlaces inválidos, usados o caducados muestran un mensaje claro. _(Etapa 3.)_
- RF-01.7 Formularios validados en cliente y servidor (Zod) con mensajes en español, estados de carga y sin envíos duplicados; nunca se muestran errores internos de Supabase. _(Etapa 3.)_

### RF-02 Categorías
- RF-02.1 Listar las categorías propias en orden alfabético, con color, nombre, número de suscripciones vinculadas y acciones; buscador por nombre (sin distinguir mayúsculas ni acentos, reflejado en la URL con `?q=`), contador y estados de carga, vacío, error y sin resultados. _(Etapa 4.)_
- RF-02.2 Crear categoría con nombre (1–50 caracteres sin contar los espacios de los extremos; obligatorio, un nombre solo de espacios se rechaza) y color (RF-02.6), validados en cliente y servidor. _(Etapa 4: también color personalizado.)_
- RF-02.3 Editar nombre y color con las mismas validaciones; se puede conservar el nombre propio o cambiar solo sus mayúsculas, y se conservan las suscripciones vinculadas.
- RF-02.4 Eliminar categoría con confirmación. Una categoría utilizada por alguna suscripción **no se puede eliminar** (RN-11): se muestra un mensaje claro y el usuario debe reasignar antes esas suscripciones (a otra categoría o a "Sin categoría"). _(Etapa 2, decisión D2: sustituye a "sus suscripciones quedan como Sin categoría".)_
- RF-02.5 El nombre es único por usuario sin distinguir mayúsculas/minúsculas.
- RF-02.6 Paleta predefinida de 9 colores (hex en minúsculas, con nombre en español): rojo `#ef4444`, naranja `#f97316`, amarillo `#eab308`, verde `#22c55e`, turquesa `#14b8a6`, azul `#3b82f6`, violeta `#8b5cf6`, rosa `#ec4899` y gris `#64748b`. También se admite un **color personalizado** en hexadecimal de 6 dígitos (con o sin `#`, en cualquier caja; se guarda normalizado en minúsculas); cualquier otro valor se rechaza. "Sin categoría" se muestra en gris `#94a3b8`, que no es seleccionable (también se rechaza como color personalizado). El selector muestra el nombre de cada color y una vista previa; el color nunca es el único identificador. _(Etapa 4: sustituye a "8 colores; cualquier otro valor se rechaza".)_
- RF-02.7 Cada cuenta nueva recibe 10 categorías predeterminadas propias (Entretenimiento, Música, Inteligencia artificial, Productividad, Software, Educación, Almacenamiento, Gaming, Salud y bienestar, Otros), editables y eliminables, sin duplicados y que no se vuelven a crear si el usuario las elimina (ARCHITECTURE §10.5, D16). _(Etapa 4.)_

### RF-03 Suscripciones
- RF-03.1 Listar suscripciones propias con nombre, categoría, importe, periodicidad, estado y próxima renovación. La próxima renovación solo se muestra para suscripciones `active`; para `paused` y `cancelled` se muestra "—" (también en el detalle). _(Etapa 5: las `active` muestran además un indicador de renovación respecto a hoy en `Europe/Madrid`: **Vencida** (fecha < hoy), **Hoy**, **Próxima** (de mañana a hoy + 7 días, ambos incluidos) y **Futura** (> hoy + 7); las `paused` y `cancelled` no muestran indicador. Encima del listado, "Totales generales" de todas las suscripciones —no del resultado filtrado—: número total, activas y gasto mensual y anual equivalente de las activas.)_
- RF-03.2 Crear suscripción: nombre (1–100), importe (> 0 y ≤ 99.999,99 €, máx. 2 decimales), periodicidad, fecha de inicio, categoría opcional, estado (por defecto activa), descripción opcional (≤ 500) y sitio web opcional (URL `http`/`https`, ≤ 2048). La aplicación calcula y guarda el día ancla y la próxima renovación (RN-05). _(Etapa 2, D6: "descripción" sustituye a "notas".)_ _(Etapa 5: (a) **la categoría se elige siempre** de forma explícita: una categoría propia o la opción "Sin categoría" (`null`), sin valor preseleccionado. (b) El importe se escribe con coma o punto decimal, sin separador de miles: `^\d{1,5}([.,]\d{1,2})?$` (p. ej. `12,99`, `12.5`, `99999,99`); se convierte a céntimos sin pasar por coma flotante; solo EUR. (c) El formulario incluye la **próxima renovación** (editable): se propone la primera fecha del calendario de facturación ≥ hoy (`Europe/Madrid`); debe ser **posterior** a la fecha de inicio y caer en el calendario (inicio + n × periodo, n ≥ 1, con RN-06); si no cae, el error indica la fecha válida más cercana. Se admite una fecha del calendario ya vencida. (d) El día ancla lo calcula el servidor (día de la fecha de inicio); al cambiar la fecha de inicio o la periodicidad, el formulario avisa de que la próxima renovación se ha recalculado. (e) Valores por defecto: fecha de inicio hoy, estado activa, periodicidad mensual. Nombre 1–100 tras recortar espacios; descripción vacía = sin descripción.)_
- RF-03.3 Editar cualquier campo.
- RF-03.4 Cambiar estado: activa, pausada, cancelada. _(Etapa 5: cada cambio se confirma en un diálogo. Al reactivar una suscripción cuya próxima renovación está vencida, el diálogo permite conservar esa fecha o actualizarla a la propuesta —primera fecha del calendario ≥ hoy—. Cambiar de estado no registra pagos.)_
- RF-03.5 Eliminar con confirmación. Una suscripción con pagos registrados **no se puede eliminar** (RN-11): el usuario puede cancelarla o eliminar antes sus pagos explícitamente. _(Etapa 2, D3: sustituye a "se eliminan también sus pagos".)_ _(Etapa 5: el diálogo lo indica con un mensaje claro y ofrece "Cancelar la suscripción" en su lugar; si se registra un pago entre la carga y la confirmación, la BD lo rechaza y se muestra el mismo mensaje.)_ _(Etapa 6, D18: los pagos ya no se pueden eliminar, así que una suscripción con pagos **solo se puede cancelar**.)_
- RF-03.6 Ver detalle de una suscripción con su historial de pagos. _(Etapa 5: página `/subscriptions/[id]` con todos los campos y las mismas acciones del listado; el historial de pagos se completa en la etapa 6. Un id ajeno o inexistente muestra "Suscripción no encontrada".)_
- RF-03.7 Periodicidades: mensual, trimestral, semestral, anual (valores en BD: `monthly`, `quarterly`, `semiannual`, `yearly`; etapa 2, D1).

### RF-04 Pagos
- RF-04.1 Registrar manualmente un pago de una suscripción: fecha de pago (no futura), renovación a la que corresponde (`billing_period`; un solo pago por renovación), importe (por defecto el de la suscripción, editable, > 0 y ≤ 99.999,99; se guarda como importe histórico y no cambia si después cambia el precio de la suscripción), nota opcional (≤ 500). _(Etapa 6: solo de suscripciones **activas** y solo de la **renovación pendiente** (`billing_period` = `next_billing_date` almacenada, de solo lectura en el formulario); la fecha de pago tampoco puede ser anterior al inicio de la suscripción. Al registrarlo, la próxima renovación avanza exactamente un periodo desde la renovación abonada (con el día ancla), en la misma transacción (función `register_subscription_payment`, D17). Diálogo «Registrar pago» desde el listado y el detalle de suscripciones y desde el historial (con selector de suscripción activa), con un paso de confirmación que muestra la nueva renovación y avisa si el importe difiere del habitual —el precio de la suscripción no cambia—. ARCHITECTURE §12.)_
- RF-04.2 Ver el historial de pagos de una suscripción, ordenado por fecha descendente. _(Etapa 6: sección «Historial de pagos» del detalle de la suscripción, en cualquier estado, con precio actual, periodicidad, estado, próxima renovación, número de pagos y total abonado; acción «Ver historial» en el menú de la suscripción.)_
- RF-04.3 Ver el historial global de pagos con filtro por suscripción y por rango de fechas. _(Etapa 6: `/payments` con «Gasto real registrado» —pagado este mes, este año, total histórico y número de pagos—, búsqueda por suscripción u observaciones, filtros por suscripción, categoría (o «Sin categoría»), rango de fechas, mes y año, orden por fecha, importe o suscripción, todo reflejado en la URL, con subtotal de los resultados filtrados y «Limpiar filtros»; detalle de cada pago en `/payments/[id]`.)_
- RF-04.4 ~~Eliminar un pago con confirmación.~~ _(Etapa 6, D18: **sustituido**. Los pagos registrados no se pueden editar ni eliminar: son un historial contable. Un error se corrige fuera del alcance de esta versión —p. ej. con anulaciones o devoluciones, no implementadas—.)_

### RF-05 Dashboard
- RF-05.1 Gasto mensual estimado = gasto anual estimado / 12 (RN-03, RN-04).
- RF-05.2 Gasto anual estimado = suma de los costes anuales de las suscripciones activas (RN-01, RN-02, RN-03).
- RF-05.3 Número de suscripciones por estado.
- RF-05.4 Próximas renovaciones: suscripciones activas cuya próxima renovación está entre hoy y hoy + 30 días, **ambos límites incluidos** (0 a 30 días; a 31 días queda fuera), ordenadas por fecha ascendente.
- RF-05.5 Gráfico de gasto mensual por categoría (Recharts); cada barra = coste anual de la categoría / 12 (RN-03). Su suma puede diferir del gasto mensual total por redondeo; el total (RF-05.1) es la referencia.
- RF-05.6 Total pagado registrado en el mes en curso.
- RF-05.7 Estado vacío con llamada a la acción si no hay suscripciones.

### RF-06 Búsqueda y filtros
- RF-06.1 Buscar suscripciones por nombre (sin distinguir mayúsculas ni acentos).
- RF-06.2 Filtrar por categoría, estado y periodicidad (combinables).
- RF-06.3 Ordenar por nombre, importe o próxima renovación (al ordenar por próxima renovación, las `paused` y `cancelled`, que no tienen, van al final). _(Etapa 5: también por coste mensual equivalente; cada criterio ascendente o descendente; por defecto, próxima renovación ascendente; empates por nombre y después por id.)_
- RF-06.4 Los filtros se reflejan en la URL (query params) para poder compartir/recargar. _(Etapa 5: `q`, `category` (id propio o `none` = "Sin categoría"), `status`, `cycle` y `sort`; los valores no válidos se ignoran. "Limpiar filtros", contador "N de M suscripciones" y un mensaje de sin resultados distinto del estado vacío.)_

### RF-07 Experiencia de usuario
- RF-07.1 Diseño responsive (móvil ≥ 360 px, tablet, escritorio).
- RF-07.2 Modo claro y oscuro con selector; por defecto, el del sistema.
- RF-07.3 Toda la interfaz en español; importes en EUR con formato `es-ES` (`1.234,56 €`); fechas en formato `dd/mm/aaaa` o largo en español.
- RF-07.4 Feedback de acciones (toasts), estados de carga y mensajes de error comprensibles.
- RF-07.5 Formularios con validación en línea y mensajes en español.

## 3. Reglas de negocio

| ID | Regla |
|---|---|
| RN-01 | Coste anual de una suscripción, en céntimos enteros: mensual = importe × 12; trimestral = importe × 4; semestral = importe × 2; anual = importe × 1. Su equivalente mensual es coste anual / 12. |
| RN-02 | Los totales del dashboard incluyen **solo** suscripciones `active`. `paused` y `cancelled` no suman. |
| RN-03 | Gasto anual estimado = suma de los costes anuales (RN-01). Gasto mensual estimado = gasto anual estimado / 12. El gasto mensual por categoría se calcula igual, con la suma de costes anuales de cada categoría / 12. Como cada valor mensual se redondea por separado (RN-04), la suma de los mensuales por categoría mostrados puede diferir del gasto mensual total en hasta 1 céntimo por categoría; el total es la referencia (p. ej. dos categorías con 10,00 € trimestral cada una: 3,33 € + 3,33 € = 6,66 € frente a un total de 6,67 €). |
| RN-04 | Los importes se convierten a céntimos enteros y se agregan siempre como costes anuales (enteros, sin pérdida). La única división (/ 12, para valores mensuales) se hace al final, sobre el total ya sumado, y se redondea half-up al céntimo solo al mostrar. Ejemplo: 10,00 € trimestral → 4.000 céntimos/año → 40,00 €/año y 3,33 €/mes (333,33… redondeado); tres suscripciones de 10,00 € trimestral → 12.000 céntimos/año → 120,00 €/año y 10,00 €/mes. |
| RN-05 | Próxima renovación = primera fecha `fecha_inicio + n × periodo` (n ≥ 0) que sea ≥ hoy, con el día ajustado según RN-06. Se **almacena** (`next_billing_date`) junto con el día ancla (`billing_anchor_day` = día de la fecha de inicio): la aplicación la fija al crear o editar la suscripción y la avanza tras una renovación, siempre calculando desde el ancla. Al mostrarla, si la almacenada es anterior a hoy, se avanza con RN-06 desde el ancla (lógica de dominio, etapa 5). La BD garantiza su coherencia con el ancla y la periodicidad (ARCHITECTURE §3, D5). _(Etapa 2: sustituye a "se calcula, no se almacena".)_ _(Etapa 5: sustituye a "al mostrarla, si es anterior a hoy, se avanza" y a "n ≥ 0": la fecha almacenada **nunca se avanza automáticamente** —ni al mostrarla ni al leerla—; si es anterior a hoy se muestra tal cual con el indicador "Vencida" (RF-03.1), porque avanzarla sin un pago registrado ocultaría una renovación pendiente. Debe ser posterior a la fecha de inicio (n ≥ 1). El formulario propone la primera fecha del calendario ≥ hoy y el usuario la puede cambiar a otra fecha del calendario; el avance tras registrar un pago llega en la etapa 6.)_ |
| RN-06 | Si el día de inicio (ancla) no existe en el mes destino (p. ej. 31), se usa el último día del mes. Se calcula siempre desde la fecha de inicio / el día ancla para no acumular desfase (inicio mensual 31 ene 2028 → 29 feb 2028 → 31 mar 2028 → 30 abr 2028). |
| RN-07 | Las suscripciones `paused` o `cancelled` no tienen próxima renovación: no aparecen en "próximas renovaciones" y en listado y detalle se muestra "—" (aunque la columna `next_billing_date` conserve un valor). Al reactivarlas se recalcula desde el ancla. _(Etapa 5: al reactivar se conserva la fecha almacenada si es hoy o futura; si está vencida, el usuario elige conservarla o actualizarla a la propuesta desde el ancla, RF-03.4.)_ |
| RN-08 | "Hoy" se evalúa en la zona horaria `Europe/Madrid`. |
| RN-09 | Al cancelar, se guarda `cancelled_at`; al reactivar, se limpia. |
| RN-10 | Un pago no puede tener fecha futura ni importe ≤ 0. ~~Se pueden registrar pagos de suscripciones en cualquier estado (histórico).~~ _(Etapa 6: solo se registran pagos de suscripciones **activas**, de su renovación pendiente y con fecha de pago entre el inicio de la suscripción y hoy (Europe/Madrid); los pagos ya registrados se conservan y se consultan en cualquier estado. Cada pago avanza la próxima renovación un periodo.)_ |
| RN-11 | Una categoría utilizada por alguna suscripción no se puede eliminar; "Sin categoría" es `category_id = null`. Una suscripción con pagos no se puede eliminar (el historial no se pierde por accidente): se cancela o se eliminan antes sus pagos. Eliminar la cuenta del usuario elimina todos sus datos. Lo garantiza la BD (ARCHITECTURE §3, D2/D3). _(Etapa 2: sustituye a "deja `category_id = null`" y "elimina sus pagos".)_ _(Etapa 6, D18: los pagos no se pueden editar ni eliminar, así que una suscripción con pagos solo se puede cancelar.)_ |
| RN-12 | Un usuario solo puede ver y modificar sus propios datos (categorías, suscripciones, pagos). Una suscripción solo puede asociarse a categorías propias y un pago solo a suscripciones propias. |
| RN-13 | Moneda única: EUR (`currency = 'EUR'` en BD). Importes en BD `numeric(10,2)`; en el dominio, céntimos enteros (RN-04). |

## 4. Requisitos no funcionales

| ID | Requisito |
|---|---|
| RNF-01 | Next.js App Router, TypeScript `strict`, sin `any`. |
| RNF-02 | Seguridad: RLS activado en todas las tablas; validación Zod en servidor; sin `service_role` en la app; sin secretos en el repositorio. |
| RNF-03 | Accesibilidad: controles con label, navegación por teclado, contraste AA en ambos temas. |
| RNF-04 | Rendimiento razonable: páginas principales renderizadas en servidor; sin peticiones N+1 evidentes. |
| RNF-05 | Calidad: lint y typecheck sin errores; tests unitarios de dominio con cobertura ≥ 90 % de líneas en `src/lib/domain/` y en los módulos puros de autenticación, de categorías y de suscripciones (medida con `npm run test:coverage`); E2E de flujos críticos. |
| RNF-06 | CI en GitHub Actions en cada push/PR: lint, typecheck, format:check, tests unitarios, cobertura (`test:coverage`), build, E2E y, de forma **obligatoria**, integración (migraciones, pgTAP, tipos al día y `test:integration`) contra un Supabase local efímero en el runner (nunca contra producción). _(Etapa 2: antes la integración dependía de secretos de un proyecto remoto.)_ |
| RNF-07 | Despliegue gratuito en Vercel con URL pública; base de datos en Supabase (plan gratuito). |
| RNF-08 | Código y archivos de agentes publicados en GitHub. |
| RNF-09 | Mantenibilidad: estructura modular por funcionalidad, lógica de negocio pura y testeable. |
| RNF-10 | Compatibilidad: últimas versiones de Chrome, Firefox, Safari y Edge. |
