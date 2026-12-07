/** Tipos de pagos compartidos por la capa de datos, las acciones y la interfaz. */
import type { BillingCycle, SubscriptionStatus } from "@/lib/domain/billing";
import type { IsoDate } from "@/lib/domain/dates";

/** Categoría ACTUAL de la suscripción del pago (`null` = «Sin categoría»). */
export interface PaymentCategory {
  id: string;
  name: string;
  color: string;
}

/** Suscripción embebida en un pago (datos actuales). */
export interface PaymentSubscription {
  id: string;
  name: string;
  status: SubscriptionStatus;
  category: PaymentCategory | null;
}

/** Pago del historial, con el importe histórico en céntimos enteros (RN-04). */
export interface PaymentItem {
  id: string;
  amountCents: number;
  /** Fecha en que se pagó. */
  paymentDate: IsoDate;
  /** Renovación a la que corresponde (un pago por renovación). */
  billingPeriod: IsoDate;
  notes: string | null;
  /** Fecha y hora de registro (`timestamptz`). */
  createdAt: string;
  subscription: PaymentSubscription;
}

/** Suscripción a la que se le puede registrar un pago (formulario «Registrar pago»). */
export interface PayableSubscription {
  id: string;
  name: string;
  amountCents: number;
  billingCycle: BillingCycle;
  status: SubscriptionStatus;
  startDate: IsoDate;
  billingAnchorDay: number;
  /** Renovación pendiente almacenada: el único periodo que se puede abonar. */
  nextBillingDate: IsoDate;
}

/** Opción de los filtros por suscripción y por categoría. */
export interface PaymentFilterOption {
  id: string;
  name: string;
}
