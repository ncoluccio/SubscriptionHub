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

/** `true` si `candidate` es una versión estrictamente posterior a `current`. */
function isNewer(candidate: SubscriptionItem, current: SubscriptionItem): boolean {
  const candidateTime = Date.parse(candidate.updatedAt);
  const currentTime = Date.parse(current.updatedAt);
  if (Number.isNaN(candidateTime)) return false;
  if (Number.isNaN(currentTime)) return true;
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
