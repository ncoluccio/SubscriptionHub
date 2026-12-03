/**
 * Dinero en EUR (RN-04, RN-13). Módulo puro: sin React, Next ni Supabase.
 *
 * Política (ARCHITECTURE §11.4):
 * - El dominio trabaja siempre en céntimos enteros. La BD guarda `numeric(10,2)`, que
 *   supabase-js entrega como `number` con 2 decimales como mucho: `toCents` lo convierte
 *   una vez al leer y `fromCents` vuelve a euros solo al escribir.
 * - Lo que escribe el usuario se interpreta como cadena (`parseEuroAmount`), sin pasar por
 *   coma flotante: coma o punto decimal, sin separadores de miles, > 0 y ≤ 99.999,99.
 * - Formato de presentación: `Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" })`.
 */

/** Importe máximo de una suscripción o un pago (check de la BD: `amount <= 99999.99`). */
export const MAX_AMOUNT_CENTS = 9_999_999;

/**
 * Formato admitido al escribir un importe: hasta 5 cifras enteras y, opcionalmente, coma
 * o punto con 1 o 2 decimales. Sin signo, sin separadores de miles ni notación científica
 * (`1.234,56`, `1,234`, `1.234`, `-5`, `1e3`, `Infinity` no encajan).
 */
const AMOUNT_PATTERN = /^(\d{1,5})(?:[.,](\d{1,2}))?$/;

export type AmountParseError = "empty" | "format" | "zero" | "tooLarge";

export type AmountParseResult = { ok: true; cents: number } | { ok: false; error: AmountParseError };

/**
 * Convierte el importe escrito por el usuario (`"12,99"`, `"12.9"`, `" 7 "`) en céntimos
 * enteros sin pasar por coma flotante. Recorta los espacios de los extremos.
 */
export function parseEuroAmount(input: string): AmountParseResult {
  const value = input.trim();
  if (value === "") return { ok: false, error: "empty" };
  const match = AMOUNT_PATTERN.exec(value);
  if (!match) return { ok: false, error: "format" };
  const euros = Number(match[1]);
  const fraction = (match[2] ?? "").padEnd(2, "0");
  const cents = euros * 100 + Number(fraction);
  if (cents === 0) return { ok: false, error: "zero" };
  // Con 5 cifras enteras el máximo es 99999,99: la comprobación es defensiva.
  if (cents > MAX_AMOUNT_CENTS) return { ok: false, error: "tooLarge" };
  return { ok: true, cents };
}

/**
 * Céntimos enteros de un importe en euros leído de la BD (`numeric(10,2)` → `number`).
 * `Math.round` absorbe la representación binaria (19.99 × 100 = 1998.9999…).
 */
export function toCents(amount: number): number {
  if (!Number.isFinite(amount)) throw new RangeError("Importe no válido");
  return Math.round(amount * 100);
}

/** Euros con 2 decimales para escribir en la BD (`numeric(10,2)`), desde céntimos enteros. */
export function fromCents(cents: number): number {
  if (!Number.isSafeInteger(cents)) throw new RangeError("Los céntimos deben ser un entero");
  return cents / 100;
}

const eurFormatter = new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" });

/**
 * Importe en EUR con formato `es-ES` (`12,99 €`, `1234,56 €`, `12.345,67 €`). Nota: en
 * `es-ES` las cantidades de 4 cifras no llevan separador de miles (regla de CLDR).
 */
export function formatEUR(cents: number): string {
  return eurFormatter.format(cents / 100);
}

/** Importe en céntimos como texto editable con coma decimal (`1299` → `"12,99"`). */
export function formatAmountInput(cents: number): string {
  const euros = Math.trunc(cents / 100);
  const rest = String(Math.abs(cents % 100)).padStart(2, "0");
  return `${euros},${rest}`;
}
