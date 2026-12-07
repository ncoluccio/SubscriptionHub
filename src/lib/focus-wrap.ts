import type { KeyboardEvent } from "react";

/**
 * Ciclo del foco con Tab dentro de un diálogo modal, de forma síncrona.
 *
 * Los diálogos de Base UI atrapan el foco con dos «guardas» enfocables FUERA del
 * contenedor del diálogo: al tabular desde el último elemento, el foco pasa a la guarda y
 * Base UI lo devuelve al primero en el siguiente fotograma (`requestAnimationFrame`).
 * Durante ese intervalo el foco está fuera del diálogo y, con el equipo cargado, una
 * segunda pulsación rápida puede encontrárselo allí. Este manejador hace el salto en el
 * propio `keydown` (último → primero con Tab, primero → último con Mayús+Tab), así que el
 * foco nunca sale del diálogo. Si no se está en un extremo, no hace nada (Tab nativo).
 */

const FOCUSABLE_SELECTOR = "a[href], button, input, select, textarea, [tabindex]";

function isTabbable(element: HTMLElement, container: HTMLElement): boolean {
  if (element.tabIndex < 0 || element.matches(":disabled") || element.closest("[inert]")) return false;
  if (element.getClientRects().length === 0) return false;
  if (element instanceof HTMLInputElement) {
    if (element.type === "hidden") return false;
    // En un grupo de radios con uno marcado, solo ese está en el orden de tabulación.
    if (element.type === "radio" && !element.checked && element.name) {
      const group = container.querySelectorAll<HTMLInputElement>("input[type='radio']");
      return !Array.from(group).some((radio) => radio.name === element.name && radio.checked);
    }
  }
  return true;
}

/** Elementos alcanzables con Tab dentro del contenedor, en orden del documento. */
export function getTabbableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter((element) =>
    isTabbable(element, container),
  );
}

/** Manejador de `onKeyDown` para el contenedor de un diálogo modal. */
export function keepTabFocusInside(event: KeyboardEvent<HTMLElement>): void {
  if (event.key !== "Tab" || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
  const container = event.currentTarget;
  const tabbables = getTabbableElements(container);
  const first = tabbables[0];
  const last = tabbables[tabbables.length - 1];
  if (!first || !last) return;

  const active = container.ownerDocument.activeElement;
  const atEdge = event.shiftKey ? active === first || active === container : active === last;
  if (!atEdge) return;
  event.preventDefault();
  (event.shiftKey ? last : first).focus();
}
