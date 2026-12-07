/**
 * Esquema Zod del registro de un pago (RF-04.1, RN-10), compartido por el cliente
 * (validación en línea y paso de confirmación) y la Server Action (validación en el
 * servidor). Módulo puro: sin React, Next ni Supabase (ARCHITECTURE §12.4).
 *
 * - Importe: el mismo `parseEuroAmount` que las suscripciones (coma o punto, ≤ 2
 *   decimales, > 0 y ≤ 99.999,99), en céntimos enteros.
 * - Fecha de pago: válida, no futura en Europe/Madrid (`today` lo da quien valida) y, si
 *   se conoce, no anterior a la fecha de inicio de la suscripción (el cliente la conoce;
 *   en el servidor lo comprueba la función de la BD contra la fila bloqueada).
 * - Periodo (`billingPeriod`): fecha válida. Que sea la renovación pendiente solo lo puede
 *   garantizar la BD (`register_subscription_payment`), con la fila bloqueada.
 * - Observaciones: recortadas, vacías → `null`, ≤ 500 caracteres.
 */
import { z } from "@/lib/zod";

import { compareIsoDates, formatDate, isIsoDate, type IsoDate } from "@/lib/domain/dates";

import { subscriptionAmountSchema } from "@/features/subscriptions/schemas";

export const PAYMENT_NOTES_MAX_LENGTH = 500;

export const PAYMENT_MESSAGES = {
  subscriptionRequired: "Elige la suscripción del pago.",
  subscriptionInvalid: "La suscripción elegida no es válida.",
  paymentDateInvalid: "Introduce una fecha de pago válida.",
  paymentDateInFuture: "La fecha de pago no puede ser posterior a hoy.",
  billingPeriodInvalid: "La renovación que se abona no es válida. Recarga la página.",
  notesTooLong: `Las observaciones no pueden superar los ${PAYMENT_NOTES_MAX_LENGTH} caracteres.`,
  idInvalid: "No se encontró el pago.",
} as const;

/** Mensaje de una fecha de pago anterior al inicio de la suscripción. */
export function paymentDateBeforeStartMessage(startDate: IsoDate): string {
  return `La fecha de pago no puede ser anterior al inicio de la suscripción (${formatDate(startDate)}).`;
}

/** Convierte cualquier valor de formulario en texto (los ausentes o no textuales, en ""). */
function asText(value: unknown): string {
  return typeof value === "string" ? value : "";
}

export const paymentSubscriptionIdSchema = z.preprocess(asText, z.string()).transform((value, ctx) => {
  if (value === "") {
    ctx.addIssue({ code: "custom", message: PAYMENT_MESSAGES.subscriptionRequired });
    return z.NEVER;
  }
  if (!z.uuid().safeParse(value).success) {
    ctx.addIssue({ code: "custom", message: PAYMENT_MESSAGES.subscriptionInvalid });
    return z.NEVER;
  }
  return value;
});

/** Observaciones opcionales: NFC, recortadas; vacías → `null`; ≤ 500 caracteres (`char_length`). */
export const paymentNotesSchema = z
  .preprocess(asText, z.string())
  .transform((value) => value.normalize("NFC").trim())
  .refine((value) => Array.from(value).length <= PAYMENT_NOTES_MAX_LENGTH, PAYMENT_MESSAGES.notesTooLong)
  .transform((value) => (value === "" ? null : value));

export const paymentIdSchema = z.preprocess(asText, z.string()).pipe(z.uuid(PAYMENT_MESSAGES.idInvalid));

export interface RegisterPaymentContext {
  /** Hoy en Europe/Madrid (RN-08). */
  today: IsoDate;
  /** Fecha de inicio de la suscripción, si se conoce (cliente). */
  startDate?: IsoDate;
}

/** Esquema del registro de un pago con el contexto de fechas de quien valida. */
export function registerPaymentSchema({ today, startDate }: RegisterPaymentContext) {
  return z.object({
    subscriptionId: paymentSubscriptionIdSchema,
    billingPeriod: z.preprocess(asText, z.string()).refine(isIsoDate, PAYMENT_MESSAGES.billingPeriodInvalid),
    amount: subscriptionAmountSchema,
    paymentDate: z
      .preprocess(asText, z.string())
      .refine(isIsoDate, PAYMENT_MESSAGES.paymentDateInvalid)
      .superRefine((value, ctx) => {
        if (compareIsoDates(value, today) > 0) {
          ctx.addIssue({ code: "custom", message: PAYMENT_MESSAGES.paymentDateInFuture });
        } else if (startDate !== undefined && compareIsoDates(value, startDate) < 0) {
          ctx.addIssue({ code: "custom", message: paymentDateBeforeStartMessage(startDate) });
        }
      }),
    notes: paymentNotesSchema,
  });
}

/** Campos que se leen de la petición: cualquier otro (p. ej. `user_id`, `next_billing_date`) se ignora. */
export const REGISTER_PAYMENT_FIELDS = ["subscriptionId", "billingPeriod", "amount", "paymentDate", "notes"] as const;

export type RegisterPaymentField = (typeof REGISTER_PAYMENT_FIELDS)[number];

/** Valores del formulario tal y como los escribe el usuario (todo texto). */
export type RegisterPaymentValues = Record<RegisterPaymentField, string>;

export type RegisterPaymentInput = z.infer<ReturnType<typeof registerPaymentSchema>>;
