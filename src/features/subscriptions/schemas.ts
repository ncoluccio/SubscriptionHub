/**
 * Esquemas Zod de suscripciones (RF-03), compartidos por el cliente (validación en línea)
 * y las Server Actions (validación en el servidor). Módulo puro: sin React, Next ni
 * Supabase. Reflejan las checks de la BD (D4, D5, D6) y las decisiones de la etapa 5
 * (ARCHITECTURE §11.3):
 *
 * - Importe como texto (`parseEuroAmount`): coma o punto decimal, sin separadores de
 *   miles, > 0 y ≤ 99.999,99; sale en céntimos enteros. La moneda no se envía (EUR).
 * - Categoría obligatoria de elegir: una categoría propia (UUID) o «Sin categoría»
 *   (`none` → `null`). Que exista y sea propia lo comprueba el servidor (y RLS/FK).
 * - Próxima renovación estrictamente posterior a la fecha de inicio y en el calendario de
 *   la periodicidad desde el ancla; si no lo está, el error sugiere la fecha válida más
 *   cercana. `billing_anchor_day` no es un campo: lo calcula el servidor.
 */
import { z } from "@/lib/zod";

import {
  BILLING_CYCLES,
  SUBSCRIPTION_STATUSES,
  isOnBillingCalendar,
  nearestBillingDate,
  type BillingCycle,
} from "@/lib/domain/billing";
import { compareIsoDates, formatDate, isIsoDate } from "@/lib/domain/dates";
import { parseEuroAmount } from "@/lib/domain/money";

import { BILLING_CYCLE_LABELS } from "./labels";

export const SUBSCRIPTION_NAME_MAX_LENGTH = 100;
export const SUBSCRIPTION_DESCRIPTION_MAX_LENGTH = 500;
export const SUBSCRIPTION_URL_MAX_LENGTH = 2048;
/** Valor del selector de categoría para «Sin categoría» (`category_id = null`). */
export const NO_CATEGORY_VALUE = "none";

export const SUBSCRIPTION_MESSAGES = {
  nameRequired: "Introduce un nombre para la suscripción.",
  nameTooLong: `El nombre no puede superar los ${SUBSCRIPTION_NAME_MAX_LENGTH} caracteres.`,
  descriptionTooLong: `La descripción no puede superar los ${SUBSCRIPTION_DESCRIPTION_MAX_LENGTH} caracteres.`,
  urlInvalid:
    "Introduce una dirección web válida que empiece por http:// o https:// (por ejemplo, https://ejemplo.com).",
  urlTooLong: `La dirección web no puede superar los ${SUBSCRIPTION_URL_MAX_LENGTH} caracteres.`,
  amountRequired: "Introduce el importe.",
  amountInvalid:
    "Introduce un importe válido: solo cifras, con coma o punto y como mucho 2 decimales, sin separador de miles (por ejemplo, 12,99).",
  amountNotPositive: "El importe debe ser mayor que 0.",
  amountTooLarge: "El importe no puede superar 99.999,99 €.",
  cycleInvalid: "Elige una periodicidad válida.",
  statusInvalid: "Elige un estado válido.",
  categoryRequired: "Elige una categoría o «Sin categoría».",
  categoryInvalid: "La categoría elegida no es válida.",
  startDateInvalid: "Introduce una fecha de inicio válida.",
  nextBillingDateInvalid: "Introduce una fecha de próxima renovación válida.",
  nextBillingNotAfterStart: "La próxima renovación debe ser posterior a la fecha de inicio.",
  idInvalid: "No se encontró la suscripción.",
  versionInvalid: "No se pudo comprobar la versión de la suscripción. Recarga la página.",
} as const;

/** Mensaje de una próxima renovación fuera del calendario, con la fecha válida más cercana. */
export function offCalendarMessage(startDate: string, cycle: BillingCycle, date: string): string {
  const nearest = nearestBillingDate(startDate, cycle, date);
  return `La fecha no coincide con el calendario de renovaciones (${BILLING_CYCLE_LABELS[cycle].toLowerCase()} desde la fecha de inicio). Fecha válida más cercana: ${formatDate(nearest)}.`;
}

/** Convierte cualquier valor de formulario en texto (los ausentes o no textuales, en ""). */
function asText(value: unknown): string {
  return typeof value === "string" ? value : "";
}

/** Longitud en caracteres (puntos de código), igual que `char_length` de PostgreSQL. */
function characterLength(value: string): number {
  return Array.from(value).length;
}

export const subscriptionNameSchema = z
  .preprocess(asText, z.string())
  .transform((value) => value.normalize("NFC").trim())
  .pipe(
    z
      .string()
      .min(1, SUBSCRIPTION_MESSAGES.nameRequired)
      .refine((name) => characterLength(name) <= SUBSCRIPTION_NAME_MAX_LENGTH, SUBSCRIPTION_MESSAGES.nameTooLong),
  );

/** Descripción opcional: recortada; vacía → `null`; ≤ 500 caracteres. */
export const subscriptionDescriptionSchema = z
  .preprocess(asText, z.string())
  .transform((value) => value.normalize("NFC").trim())
  .refine(
    (value) => characterLength(value) <= SUBSCRIPTION_DESCRIPTION_MAX_LENGTH,
    SUBSCRIPTION_MESSAGES.descriptionTooLong,
  )
  .transform((value) => (value === "" ? null : value));

/**
 * `true` si es una URL http/https con host y sin espacios, como exige la check de la BD
 * (`^https?://[^[:space:]/?#]+[^[:space:]]*$`) y además interpretable por `URL`.
 */
export function isHttpUrl(value: string): boolean {
  if (!/^https?:\/\/[^\s/?#]+\S*$/i.test(value)) return false;
  try {
    const url = new URL(value);
    return (url.protocol === "http:" || url.protocol === "https:") && url.hostname !== "";
  } catch {
    return false;
  }
}

/** Sitio web opcional: recortado; vacío → `null`; solo http/https; ≤ 2048 caracteres. */
export const subscriptionUrlSchema = z
  .preprocess(asText, z.string())
  .transform((value) => value.trim())
  .transform((value, ctx) => {
    if (value === "") return null;
    if (characterLength(value) > SUBSCRIPTION_URL_MAX_LENGTH) {
      ctx.addIssue({ code: "custom", message: SUBSCRIPTION_MESSAGES.urlTooLong });
      return z.NEVER;
    }
    if (!isHttpUrl(value)) {
      ctx.addIssue({ code: "custom", message: SUBSCRIPTION_MESSAGES.urlInvalid });
      return z.NEVER;
    }
    return value;
  });

/** Importe escrito por el usuario → céntimos enteros (sin coma flotante). */
export const subscriptionAmountSchema = z.preprocess(asText, z.string()).transform((value, ctx) => {
  const trimmed = value.trim();
  const parsed = parseEuroAmount(trimmed);
  if (parsed.ok) return parsed.cents;
  let message: string;
  if (parsed.error === "empty") message = SUBSCRIPTION_MESSAGES.amountRequired;
  else if (parsed.error === "zero" || trimmed.startsWith("-")) message = SUBSCRIPTION_MESSAGES.amountNotPositive;
  else if (parsed.error === "tooLarge" || /^\d{6,}(?:[.,]\d*)?$/.test(trimmed))
    message = SUBSCRIPTION_MESSAGES.amountTooLarge;
  else message = SUBSCRIPTION_MESSAGES.amountInvalid;
  ctx.addIssue({ code: "custom", message });
  return z.NEVER;
});

export const billingCycleSchema = z.enum(BILLING_CYCLES, { error: SUBSCRIPTION_MESSAGES.cycleInvalid });
export const subscriptionStatusSchema = z.enum(SUBSCRIPTION_STATUSES, { error: SUBSCRIPTION_MESSAGES.statusInvalid });

/** Categoría: obligatorio elegir; `none` = «Sin categoría» (`null`) o el UUID de una categoría. */
export const subscriptionCategorySchema = z.preprocess(asText, z.string()).transform((value, ctx) => {
  if (value === "") {
    ctx.addIssue({ code: "custom", message: SUBSCRIPTION_MESSAGES.categoryRequired });
    return z.NEVER;
  }
  if (value === NO_CATEGORY_VALUE) return null;
  if (!z.uuid().safeParse(value).success) {
    ctx.addIssue({ code: "custom", message: SUBSCRIPTION_MESSAGES.categoryInvalid });
    return z.NEVER;
  }
  return value;
});

function isoDateSchema(message: string) {
  return z.preprocess(asText, z.string()).refine(isIsoDate, message);
}

export const subscriptionIdSchema = z.preprocess(asText, z.string()).pipe(z.uuid(SUBSCRIPTION_MESSAGES.idInvalid));

const subscriptionFields = {
  name: subscriptionNameSchema,
  description: subscriptionDescriptionSchema,
  websiteUrl: subscriptionUrlSchema,
  amount: subscriptionAmountSchema,
  billingCycle: billingCycleSchema,
  status: subscriptionStatusSchema,
  categoryId: subscriptionCategorySchema,
  startDate: isoDateSchema(SUBSCRIPTION_MESSAGES.startDateInvalid),
  nextBillingDate: isoDateSchema(SUBSCRIPTION_MESSAGES.nextBillingDateInvalid),
};

const DATE_FIELDS = new Set<PropertyKey>(["startDate", "billingCycle", "nextBillingDate"]);

/**
 * Coherencia entre fechas (D5): la próxima renovación es posterior al inicio y está en el
 * calendario de la periodicidad. Se comprueba aunque fallen otros campos (`when`), siempre
 * que las fechas y la periodicidad sean válidas.
 */
function refineBillingDates(
  value: { startDate: string; billingCycle: BillingCycle; nextBillingDate: string },
  ctx: z.RefinementCtx,
) {
  const { startDate, billingCycle, nextBillingDate } = value;
  if (compareIsoDates(nextBillingDate, startDate) <= 0) {
    ctx.addIssue({
      code: "custom",
      path: ["nextBillingDate"],
      message: SUBSCRIPTION_MESSAGES.nextBillingNotAfterStart,
    });
    return;
  }
  if (!isOnBillingCalendar(startDate, billingCycle, nextBillingDate)) {
    ctx.addIssue({
      code: "custom",
      path: ["nextBillingDate"],
      message: offCalendarMessage(startDate, billingCycle, nextBillingDate),
    });
  }
}

const datesAreParsable = {
  when: (payload: { issues: readonly { path?: readonly PropertyKey[] }[] }) =>
    !payload.issues.some((issue) => DATE_FIELDS.has(issue.path?.[0] ?? "")),
};

export const createSubscriptionSchema = z.object(subscriptionFields).superRefine(refineBillingDates, datesAreParsable);

export const updateSubscriptionSchema = z
  .object({ id: subscriptionIdSchema, ...subscriptionFields })
  .superRefine(refineBillingDates, datesAreParsable);

/**
 * Versión de la fila que vio el formulario de edición (`updated_at` tal cual lo devolvió la
 * BD), para el control de concurrencia optimista (QA-001): si la fila cambió desde que se
 * abrió el formulario (p. ej. se registró un pago), la edición se rechaza como obsoleta. Se
 * valida aparte de los campos del formulario y la Server Action la exige siempre.
 */
export const subscriptionVersionSchema = z.object({
  expectedUpdatedAt: z
    .preprocess(asText, z.string())
    .refine(
      (value) => /^\d{4}-\d{2}-\d{2}T/.test(value) && !Number.isNaN(Date.parse(value)),
      SUBSCRIPTION_MESSAGES.versionInvalid,
    ),
});

/**
 * Cambio de estado (pausar, cancelar, reactivar). `nextBillingDate` es opcional: al
 * reactivar con la renovación vencida, el usuario puede actualizarla a la propuesta; el
 * servidor comprueba que está en el calendario de la suscripción almacenada.
 */
export const changeStatusSchema = z.object({
  id: subscriptionIdSchema,
  status: subscriptionStatusSchema,
  nextBillingDate: z
    .preprocess(asText, z.string())
    .refine((value) => value === "" || isIsoDate(value), SUBSCRIPTION_MESSAGES.nextBillingDateInvalid)
    .transform((value) => (value === "" ? null : value)),
});

export const deleteSubscriptionSchema = z.object({
  id: subscriptionIdSchema,
  /** `true` desde el detalle: tras eliminar, se vuelve al listado. */
  returnToList: z.preprocess((value) => value === true, z.boolean()),
});

/** Campos que se leen de cada petición: cualquier otro (p. ej. `user_id`, `currency`) se ignora. */
export const SUBSCRIPTION_FORM_FIELDS = [
  "name",
  "description",
  "websiteUrl",
  "amount",
  "billingCycle",
  "status",
  "categoryId",
  "startDate",
  "nextBillingDate",
] as const;
export const UPDATE_SUBSCRIPTION_FIELDS = ["id", ...SUBSCRIPTION_FORM_FIELDS] as const;
export const SUBSCRIPTION_VERSION_FIELDS = ["expectedUpdatedAt"] as const;
export const CHANGE_STATUS_FIELDS = ["id", "status", "nextBillingDate"] as const;
export const DELETE_SUBSCRIPTION_FIELDS = ["id", "returnToList"] as const;

export type SubscriptionFormField = (typeof SUBSCRIPTION_FORM_FIELDS)[number];
export type UpdateSubscriptionField = (typeof UPDATE_SUBSCRIPTION_FIELDS)[number];
export type ChangeStatusField = (typeof CHANGE_STATUS_FIELDS)[number];
export type DeleteSubscriptionField = (typeof DELETE_SUBSCRIPTION_FIELDS)[number];

/** Valores del formulario tal y como los escribe el usuario (todo texto). */
export type SubscriptionFormValues = Record<SubscriptionFormField, string>;

export type CreateSubscriptionInput = z.infer<typeof createSubscriptionSchema>;
export type UpdateSubscriptionInput = z.infer<typeof updateSubscriptionSchema>;
export type ChangeStatusInput = z.infer<typeof changeStatusSchema>;
