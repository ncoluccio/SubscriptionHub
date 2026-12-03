/** Tipos de suscripciones compartidos por la capa de datos, las acciones y la interfaz. */
import type { BillingCycle, SubscriptionStatus } from "@/lib/domain/billing";
import type { IsoDate } from "@/lib/domain/dates";

/** Categoría embebida de una suscripción (`null` = «Sin categoría»). */
export interface SubscriptionCategory {
  id: string;
  name: string;
  color: string;
}

/** Suscripción del listado y del detalle, con el importe en céntimos enteros (RN-04). */
export interface SubscriptionItem {
  id: string;
  name: string;
  description: string | null;
  websiteUrl: string | null;
  amountCents: number;
  billingCycle: BillingCycle;
  status: SubscriptionStatus;
  startDate: IsoDate;
  billingAnchorDay: number;
  /** Próxima renovación almacenada (no se avanza al mostrar; RN-07: solo se muestra si está activa). */
  nextBillingDate: IsoDate;
  cancelledAt: string | null;
  createdAt: string;
  updatedAt: string;
  category: SubscriptionCategory | null;
  /** Número de pagos registrados (una suscripción con pagos no se puede eliminar, D3). */
  paymentCount: number;
}

/** Categoría del selector y del filtro. */
export type CategoryOption = SubscriptionCategory;
