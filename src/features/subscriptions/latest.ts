/**
 * Versión más reciente conocida de cada suscripción en la interfaz (H1 etapa 10).
 *
 * Tras editar, cambiar el estado o registrar un pago, el diálogo se cierra en cuanto la
 * Server Action responde, pero la página revalidada llega un poco después. Si en ese
 * intervalo se vuelve a abrir un diálogo con la suscripción de la página (anterior), el
 * formulario enviaría un `updated_at` obsoleto y el servidor respondería con un conflicto
 * aunque nadie más la haya cambiado. Las acciones devuelven la fila tal como quedó y la
 * interfaz la prefiere mientras sea más reciente que la de la página.
 */
import type { SubscriptionItem } from "./types";

export type LatestSubscriptions = ReadonlyMap<string, SubscriptionItem>;

// Parte fraccionaria de los segundos en un timestamp ISO 8601 (`hh:mm:ss.ffffff`).
// Tras la fracción solo se admite la zona horaria (`Z`, `+hh`, `+hhmm`, `+hh:mm`) o nada.
const FRACTION_PATTERN = /^(.*\d{2}:\d{2}:\d{2})\.(\d+)(Z|[+-]\d{2}(?::?\d{2})?)?$/i;
const MICROS_PER_MS = 1000;

/**
 * Instante de un `timestamptz` en microsegundos desde la época Unix; `null` si no es válido
 * (issue #34).
 *
 * `Date.parse` trunca a milisegundos, pero PostgreSQL guarda microsegundos (PostgREST los
 * devuelve como `2026-12-07T19:55:21.123456+00:00`, con 0 a 6 decimales). Se separa la
 * fracción, se interpreta el resto con `Date.parse` (zona u offset incluidos) y se suma la
 * fracción completada a 6 cifras (las cifras por debajo del microsegundo se descartan).
 *
 * La cadena completa tiene que ser válida para `Date.parse`, con el mismo criterio de validez
 * que antes, de modo que un resto extraño tras la fracción (`.123.456Z`) no se acepta (H1).
 *
 * El resultado (~1,8·10^15 en 2026) es un entero seguro de JavaScript hasta 2^53 µs (hacia
 * el año 2255); con `updated_at = now()` ese límite no se alcanza (H2).
 */
export function timestampMicros(value: string): number | null {
  if (Number.isNaN(Date.parse(value))) return null;
  const match = FRACTION_PATTERN.exec(value);
  const base = match ? `${match[1]}${match[3] ?? ""}` : value;
  const ms = Date.parse(base);
  if (Number.isNaN(ms)) return null;
  const fraction = match ? Number(match[2].slice(0, 6).padEnd(6, "0")) : 0;
  return ms * MICROS_PER_MS + fraction;
}

/** `true` si `candidate` es una versión estrictamente posterior a `current`. */
function isNewer(candidate: SubscriptionItem, current: SubscriptionItem): boolean {
  const candidateTime = timestampMicros(candidate.updatedAt);
  const currentTime = timestampMicros(current.updatedAt);
  if (candidateTime === null) return false;
  if (currentTime === null) return true;
  return candidateTime > currentTime;
}

/** Recuerda `item` salvo que ya se conozca una versión igual o posterior de esa suscripción. */
export function rememberLatest(known: LatestSubscriptions, item: SubscriptionItem): LatestSubscriptions {
  const previous = known.get(item.id);
  if (previous && !isNewer(item, previous)) return known;
  const next = new Map(known);
  next.set(item.id, item);
  return next;
}

/**
 * La suscripción con la que abrir un diálogo: la recordada si es posterior a la que muestra
 * la página; en otro caso (página ya revalidada o cambios de otra pestaña), la de la página.
 */
export function resolveLatest(known: LatestSubscriptions, shown: SubscriptionItem): SubscriptionItem {
  const remembered = known.get(shown.id);
  return remembered && isNewer(remembered, shown) ? remembered : shown;
}
