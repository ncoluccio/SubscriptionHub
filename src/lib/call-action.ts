import { unstable_rethrow } from "next/navigation";

import { GENERIC_ERROR_MESSAGE } from "./feedback";

/**
 * Fallo de una llamada a una Server Action que no llegó a responder (red caída, petición
 * abortada o excepción inesperada). Tiene la forma de la rama `{ ok: false }` de las
 * acciones (sin errores por campo ni motivo) para que los formularios lo traten igual.
 */
export interface ActionCallFailure {
  ok: false;
  error: string;
  fieldErrors?: undefined;
  reason?: undefined;
}

/**
 * Llama a una Server Action desde un diálogo sin que un rechazo de la promesa llegue al
 * error boundary de la página (H1 etapa 8): si la acción no responde, devuelve el mensaje
 * genérico «No se pudo completar la operación. Inténtalo nuevamente.» para mostrarlo en
 * línea, con el diálogo abierto y lo escrito intacto. Los errores de control de Next
 * (`redirect()`, `notFound()`…) se vuelven a lanzar con `unstable_rethrow`: no se capturan.
 * Las respuestas de la acción (`ok: true` o `ok: false`) se devuelven tal cual.
 */
export async function callAction<R extends { ok: boolean }>(action: () => Promise<R>): Promise<R | ActionCallFailure> {
  try {
    return await action();
  } catch (error) {
    unstable_rethrow(error);
    return { ok: false, error: GENERIC_ERROR_MESSAGE };
  }
}
