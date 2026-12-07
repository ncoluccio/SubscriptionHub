/** Tipos del dashboard compartidos por la capa de datos, el modelo y la interfaz. */
import type { CategoryOption } from "@/features/subscriptions/types";
import type { PaymentItem } from "@/features/payments/types";
import type { DashboardPayment, DashboardSubscription } from "@/lib/domain/dashboard";
import type { IsoDate } from "@/lib/domain/dates";

/** Suscripción del dashboard con lo que necesita además el diálogo «Registrar pago». */
export interface DashboardSubscriptionItem extends DashboardSubscription {
  startDate: IsoDate;
  billingAnchorDay: number;
}

/** Datos que lee el dashboard en una petición (consultas en paralelo). */
export interface DashboardData {
  /** TODAS las suscripciones del usuario, con la categoría embebida. */
  subscriptions: DashboardSubscriptionItem[];
  /** Pagos con fecha de pago desde el día 1 del mes de hace 11 meses (12 meses naturales). */
  payments: DashboardPayment[];
  /** Los 5 pagos más recientes de todo el historial (consulta aparte). */
  latestPayments: PaymentItem[];
  /** Todas las categorías del usuario (selector del diálogo «Nueva suscripción»). */
  categories: CategoryOption[];
}
