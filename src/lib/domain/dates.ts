/**
 * Fechas de calendario (sin hora ni zona horaria) para la facturación. Módulo puro: sin
 * React, Next ni Supabase.
 *
 * Convención (ARCHITECTURE §11.5):
 * - Las fechas de facturación son columnas `date` de PostgreSQL y viajan como cadenas
 *   `YYYY-MM-DD` (`IsoDate`). Se comparan y calculan con enteros (año, mes, día) y, cuando
 *   hace falta un `Date`, siempre en UTC (`Date.UTC`). Nunca `new Date("YYYY-MM-DD")` en
 *   hora local ni `toISOString()` sobre fechas locales: el resultado dependería de la zona
 *   horaria del servidor o del navegador.
 * - "Hoy" se evalúa en `Europe/Madrid` (RN-08) con `todayInMadrid(now)`; todas las
 *   funciones que dependen de "hoy" lo reciben como parámetro (tests deterministas).
 */

/** Fecha de calendario `YYYY-MM-DD`. */
export type IsoDate = string;

export interface DateParts {
  year: number;
  /** 1–12. */
  month: number;
  /** 1–31. */
  day: number;
}

export const MADRID_TIME_ZONE = "Europe/Madrid";

const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 86_400_000;

/** Días del mes (`month` 1–12), con años bisiestos. */
export function daysInMonth(year: number, month: number): number {
  // Día 0 del mes siguiente = último día del mes indicado (en UTC, sin zona horaria).
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/**
 * Interpreta una fecha `YYYY-MM-DD` y comprueba que existe en el calendario
 * (rechaza `2026-02-30`, `2026-13-01`, formatos con hora, etc.). `null` si no es válida.
 */
export function parseIsoDate(value: string): DateParts | null {
  const match = ISO_DATE_PATTERN.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  // Años de 4 cifras ≥ 1000 (`Date.UTC` interpreta 0–99 como 1900–1999).
  if (year < 1000 || month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) return null;
  return { year, month, day };
}

/** `true` si el valor es una fecha `YYYY-MM-DD` existente. */
export function isIsoDate(value: unknown): value is IsoDate {
  return typeof value === "string" && parseIsoDate(value) !== null;
}

/** Fecha `YYYY-MM-DD` a partir de sus partes (con ceros a la izquierda). */
export function toIsoDate({ year, month, day }: DateParts): IsoDate {
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function requireDate(value: IsoDate): DateParts {
  const parts = parseIsoDate(value);
  if (!parts) throw new RangeError(`Fecha no válida: ${value}`);
  return parts;
}

/**
 * Compara dos fechas `YYYY-MM-DD`: negativo si `a` es anterior, 0 si son iguales y
 * positivo si es posterior. (Con años de 4 cifras, el orden de las cadenas es el orden
 * cronológico.)
 */
export function compareIsoDates(a: IsoDate, b: IsoDate): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

/** Número de día absoluto (días desde 1970-01-01, en UTC). */
function toDayNumber(value: IsoDate): number {
  const { year, month, day } = requireDate(value);
  return Date.UTC(year, month - 1, day) / MS_PER_DAY;
}

/** Suma (o resta) días a una fecha. */
export function addDays(value: IsoDate, days: number): IsoDate {
  const date = new Date((toDayNumber(value) + days) * MS_PER_DAY);
  return toIsoDate({ year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate() });
}

/** Días de `from` a `to` (positivo si `to` es posterior). */
export function daysBetween(from: IsoDate, to: IsoDate): number {
  return toDayNumber(to) - toDayNumber(from);
}

/** Meses de calendario de `from` a `to` (solo año y mes; el día no cuenta). */
export function monthsBetween(from: IsoDate, to: IsoDate): number {
  const a = requireDate(from);
  const b = requireDate(to);
  return b.year * 12 + b.month - (a.year * 12 + a.month);
}

/**
 * Suma meses a una fecha conservando el día ancla (RN-06): el día resultante es
 * `min(anchorDay, último día del mes destino)`. Se calcula siempre desde la fecha de
 * inicio con el ancla, así que no acumula desfase (31/01 → 28/02 → 31/03).
 */
export function addMonthsClamped(value: IsoDate, months: number, anchorDay: number): IsoDate {
  const { year, month } = requireDate(value);
  const index = year * 12 + (month - 1) + months;
  const targetYear = Math.floor(index / 12);
  const targetMonth = index - targetYear * 12 + 1;
  return toIsoDate({
    year: targetYear,
    month: targetMonth,
    day: Math.min(anchorDay, daysInMonth(targetYear, targetMonth)),
  });
}

const madridFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: MADRID_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Fecha de hoy en `Europe/Madrid` (RN-08), independiente de la zona horaria del proceso. */
export function todayInMadrid(now: Date = new Date()): IsoDate {
  const parts = madridFormatter.formatToParts(now);
  const get = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((part) => part.type === type)?.value);
  return toIsoDate({ year: get("year"), month: get("month"), day: get("day") });
}

const longDateFormatter = new Intl.DateTimeFormat("es-ES", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

/**
 * Fecha en formato largo en español (RF-07.3): «viernes, 4 de diciembre de 2026». Se
 * formatea el mediodía UTC de esa fecha en UTC, así que no depende de la zona del proceso.
 */
export function formatLongDate(value: IsoDate): string {
  const { year, month, day } = requireDate(value);
  return longDateFormatter.format(new Date(Date.UTC(year, month - 1, day, 12)));
}

/** Fecha en formato español `dd/mm/aaaa` (RF-07.3), sin zona horaria. */
export function formatDate(value: IsoDate): string {
  const { year, month, day } = requireDate(value);
  return `${String(day).padStart(2, "0")}/${String(month).padStart(2, "0")}/${String(year).padStart(4, "0")}`;
}
