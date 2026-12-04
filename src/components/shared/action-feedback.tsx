"use client";

import { toast } from "sonner";

import { buildNotification, type Notification } from "@/lib/feedback";

const TOASTERS = {
  success: toast.success,
  error: toast.error,
  warning: toast.warning,
  info: toast.info,
} as const;

/** Muestra una notificación (toast) con un id estable: la misma no se apila dos veces. */
export function showNotification(notification: Notification | null): void {
  if (!notification) return;
  TOASTERS[notification.kind](notification.message, { id: notification.id });
}

/**
 * Confirma una operación con un toast de éxito. Solo se llama con la respuesta real de la
 * Server Action (`ok: true`, en el `onSuccess` de cada diálogo). El toast vive en la región
 * accesible «Notificaciones» de Sonner (`<Toaster>` del layout raíz), que lo anuncia a los
 * lectores de pantalla; no hay otra copia del mensaje en la página.
 */
export function notifySuccess(message: string): void {
  showNotification(buildNotification("success", message));
}
