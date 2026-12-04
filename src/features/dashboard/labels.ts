/**
 * Textos en español del dashboard (etapa 7). Módulo puro: sin React, Next ni Supabase.
 */
import type { RenewalIndicator, SubscriptionStatus } from "@/lib/domain/billing";
import type { CalendarMonth } from "@/lib/domain/dashboard";

/** Ruta del dashboard. */
export const DASHBOARD_PATH = "/dashboard";

/** «Ver todas» de las próximas renovaciones: activas por renovación ascendente (filtros de la etapa 5). */
export const UPCOMING_RENEWALS_HREF = "/subscriptions?status=active&sort=renewal-asc";

/** Mensaje del estado de error (sin detalles internos). */
export const DASHBOARD_ERROR_MESSAGE = "No se pudieron cargar los datos del dashboard. Inténtalo de nuevo.";

const MONTH_NAMES = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "septiembre",
  "octubre",
  "noviembre",
  "diciembre",
] as const;

const MONTH_SHORT_NAMES = [
  "ene",
  "feb",
  "mar",
  "abr",
  "may",
  "jun",
  "jul",
  "ago",
  "sept",
  "oct",
  "nov",
  "dic",
] as const;

function monthIndex(month: number): number {
  if (!Number.isInteger(month) || month < 1 || month > 12) throw new RangeError(`Mes no válido: ${month}`);
  return month - 1;
}

/** Mes completo: «diciembre de 2026». */
export function formatMonthLong({ year, month }: CalendarMonth): string {
  return `${MONTH_NAMES[monthIndex(month)]} de ${year}`;
}

/** Mes abreviado para el eje del gráfico: «dic 26». */
export function formatMonthShort({ year, month }: CalendarMonth): string {
  return `${MONTH_SHORT_NAMES[monthIndex(month)]} ${String(year % 100).padStart(2, "0")}`;
}

/** Texto del mes en curso en el gráfico y la tabla. */
export const CURRENT_MONTH_SUFFIX = "en curso";

/** Días que faltan para una renovación: «Hoy», «Mañana» o «En N días». */
export function formatDaysUntil(days: number): string {
  if (days === 0) return "Hoy";
  if (days === 1) return "Mañana";
  return `En ${days} días`;
}

/** Días transcurridos desde una renovación vencida: «hace 1 día» o «hace N días». */
export function formatDaysOverdue(days: number): string {
  return days === 1 ? "hace 1 día" : `hace ${days} días`;
}

/** Grupo de una próxima renovación (texto, además del color). */
export const UPCOMING_GROUP_LABELS: Readonly<Record<Exclude<RenewalIndicator, "overdue">, string>> = {
  today: "Renueva hoy",
  soon: "Próximos 7 días",
  upcoming: "Próximos 30 días",
};

/** Estados en plural (distribución por estado e indicadores). */
export const STATUS_PLURAL_LABELS: Readonly<Record<SubscriptionStatus, string>> = {
  active: "Activas",
  paused: "Pausadas",
  cancelled: "Canceladas",
};

/** «1 pago», «3 pagos». */
export function formatCount(count: number, singular: string, plural: string): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

/**
 * Nombre del saludo: la parte local del email (lo único que se sabe del usuario; no se
 * inventan nombres). `null` si no hay email utilizable.
 */
export function greetingName(email: string): string | null {
  const local = email.trim().split("@", 1)[0] ?? "";
  return local === "" ? null : local;
}
