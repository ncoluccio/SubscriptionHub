/**
 * Notificaciones de la interfaz (toasts): lógica pura, sin React ni Sonner, para poder
 * probarla (tests/unit/feedback.test.ts). La capa de presentación está en
 * `src/components/shared/action-feedback.tsx`; las llamadas a Server Actions sin respuesta,
 * en `src/lib/call-action.ts`.
 *
 * Reglas (docs/DESIGN_SYSTEM.md, «Notificaciones»):
 * - Un toast de éxito solo se muestra con la respuesta real de la Server Action (`ok: true`).
 * - Los errores de un formulario o diálogo se muestran en línea en ese contexto
 *   (`role="alert"`), no en un toast: así no se anuncian dos veces. También el de una
 *   acción que no responde (red caída): `GENERIC_ERROR_MESSAGE` vía `callAction`.
 * - Mensajes breves, en español y sin información técnica: un error vacío se sustituye por
 *   el genérico.
 * - Sin duplicados: cada notificación tiene un id derivado de su tipo y su texto, y Sonner
 *   sustituye la anterior con el mismo id en lugar de apilar otra igual.
 */
export type NotificationKind = "success" | "error" | "warning" | "info";

export interface Notification {
  kind: NotificationKind;
  message: string;
  /** Id estable (tipo + texto) con el que Sonner evita duplicados. */
  id: string;
}

export const GENERIC_ERROR_MESSAGE = "No se pudo completar la operación. Inténtalo nuevamente.";

/** Longitud máxima de un toast: los textos más largos se recortan con «…». */
export const NOTIFICATION_MAX_LENGTH = 200;

function normalize(message: string): string {
  const compact = message.replace(/\s+/g, " ").trim();
  return compact.length > NOTIFICATION_MAX_LENGTH
    ? `${compact.slice(0, NOTIFICATION_MAX_LENGTH - 1).trimEnd()}…`
    : compact;
}

/**
 * Notificación de un tipo con su texto normalizado (espacios compactados y longitud máxima).
 * Un error sin texto usa el mensaje genérico; un éxito, aviso o información sin texto no
 * genera notificación (`null`).
 */
export function buildNotification(kind: NotificationKind, message: string | null | undefined): Notification | null {
  const text = normalize(message ?? "");
  if (text === "") {
    if (kind !== "error") return null;
    return { kind, message: GENERIC_ERROR_MESSAGE, id: `${kind}:${GENERIC_ERROR_MESSAGE}` };
  }
  return { kind, message: text, id: `${kind}:${text}` };
}
