/**
 * Textos en español de los valores de suscripciones (periodicidades, estados e
 * indicadores de renovación). Módulo puro: sin React, Next ni Supabase.
 */
import type { BillingCycle, RenewalIndicator, SubscriptionStatus } from "@/lib/domain/billing";

export const BILLING_CYCLE_LABELS: Readonly<Record<BillingCycle, string>> = {
  monthly: "Mensual",
  quarterly: "Trimestral",
  semiannual: "Semestral",
  yearly: "Anual",
};

/** Unidad del importe por periodo («12,99 € / mes»). */
export const BILLING_CYCLE_UNITS: Readonly<Record<BillingCycle, string>> = {
  monthly: "mes",
  quarterly: "trimestre",
  semiannual: "semestre",
  yearly: "año",
};

export const STATUS_LABELS: Readonly<Record<SubscriptionStatus, string>> = {
  active: "Activa",
  paused: "Pausada",
  cancelled: "Cancelada",
};

export const RENEWAL_INDICATOR_LABELS: Readonly<Record<RenewalIndicator, string>> = {
  overdue: "Vencida",
  today: "Hoy",
  soon: "Próxima",
  upcoming: "Futura",
};

/** Nombre que se muestra para `category_id = null`. */
export const UNCATEGORIZED_LABEL = "Sin categoría";

/** Texto en lugar de la próxima renovación de una suscripción pausada o cancelada (RN-07). */
export const NO_RENEWAL_TEXT = "—";

/**
 * Iniciales para el icono de una suscripción (sin logotipos de terceros, etapa 8): la
 * primera letra o cifra de las dos primeras palabras («Spotify Premium» → «SP»,
 * «Microsoft 365» → «M3») o, con una sola palabra, su primera letra («Netflix» → «N»). Se
 * recorre por puntos de código (acentos y caracteres fuera del BMP no se parten) y se pasa a
 * mayúsculas en español. Sin letras ni cifras, «?».
 */
export function subscriptionInitials(name: string): string {
  const words = name
    .normalize("NFC")
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word.length > 0);
  const initials = words
    .slice(0, 2)
    .map((word) => Array.from(word)[0] ?? "")
    .join("");
  return initials === "" ? "?" : initials.toLocaleUpperCase("es-ES");
}
