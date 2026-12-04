"use client";

import { CreditCard, Plus } from "lucide-react";
import { useState } from "react";

import { EmptyState } from "@/components/shared/empty-state";
import { FormAlert } from "@/components/shared/form-alert";
import { Button } from "@/components/ui/button";
import { RegisterPaymentDialog } from "@/features/payments/components/register-payment-dialog";
import { SubscriptionFormDialog } from "@/features/subscriptions/components/subscription-form-dialog";
import type { IsoDate } from "@/lib/domain/dates";

import type { DashboardModel } from "../model";

import { CategoryChart } from "./category-chart";
import { DashboardHeader } from "./dashboard-header";
import { DashboardIndicators } from "./dashboard-indicators";
import { LatestPayments } from "./latest-payments";
import { OverdueRenewals } from "./overdue-renewals";
import { PaymentsEvolutionChart } from "./payments-evolution-chart";
import { QuickActions } from "./quick-actions";
import { StatusDistribution } from "./status-distribution";
import { UpcomingRenewals } from "./upcoming-renewals";

interface DashboardViewProps {
  model: DashboardModel;
  greeting: string | null;
  todayLabel: string;
  /** Hoy en Europe/Madrid calculado en el servidor (diálogo «Registrar pago», H6 etapa 6). */
  today: IsoDate;
}

/**
 * Dashboard (RF-05): encabezado, indicadores, renovaciones vencidas y próximas, gráficos,
 * últimos pagos, distribución por estado y acciones rápidas. Solo pinta el modelo ya
 * calculado en el servidor (`buildDashboardModel`) y gestiona los diálogos reutilizados
 * («Nueva suscripción» y «Registrar pago»): sus Server Actions revalidan `/dashboard` y el
 * servidor envía la página actualizada en la misma respuesta.
 */
export function DashboardView({ model, greeting, todayLabel, today }: DashboardViewProps) {
  const [message, setMessage] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [paymentOpen, setPaymentOpen] = useState(false);
  // Suscripción fija (vencida) o `undefined` para el selector de activas.
  const [paymentSubscriptionId, setPaymentSubscriptionId] = useState<string | undefined>(undefined);

  function openCreate() {
    setMessage(null);
    setCreateOpen(true);
  }

  function openPayment(subscriptionId?: string) {
    setMessage(null);
    setPaymentSubscriptionId(subscriptionId);
    setPaymentOpen(true);
  }

  return (
    <div className="flex flex-col gap-6">
      <DashboardHeader
        greeting={greeting}
        todayLabel={todayLabel}
        todayIso={today}
        action={
          <Button type="button" onClick={openCreate} aria-label="Añadir suscripción" className="min-h-9">
            <Plus aria-hidden="true" />
            Suscripción
          </Button>
        }
      />

      <div aria-live="polite" aria-atomic="true">
        {message ? <FormAlert variant="success" message={message} /> : null}
      </div>

      {model.isEmpty ? (
        <EmptyState
          icon={CreditCard}
          title="Todavía no tienes suscripciones"
          description="Añade tu primera suscripción para ver tu gasto mensual y anual estimado, las próximas renovaciones y el gasto por categoría."
          action={
            <Button type="button" onClick={openCreate}>
              <Plus aria-hidden="true" />
              Crear mi primera suscripción
            </Button>
          }
        />
      ) : null}

      <DashboardIndicators indicators={model.indicators} />

      <OverdueRenewals items={model.overdue.items} onRegisterPayment={(id) => openPayment(id)} />

      <div className="grid min-w-0 gap-4 xl:grid-cols-2">
        <PaymentsEvolutionChart data={model.evolution} />
        <CategoryChart data={model.categories} />
      </div>

      <div className="grid min-w-0 gap-4 xl:grid-cols-2">
        <UpcomingRenewals
          items={model.upcoming.items}
          total={model.upcoming.total}
          totalText={model.upcoming.totalText}
        />
        <LatestPayments payments={model.latestPayments} onRegisterPayment={() => openPayment()} />
      </div>

      <div className="grid min-w-0 gap-4 xl:grid-cols-2">
        <StatusDistribution items={model.statuses.items} totalText={model.statuses.totalText} />
        <QuickActions onCreateSubscription={openCreate} onRegisterPayment={() => openPayment()} />
      </div>

      <SubscriptionFormDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        categories={model.categoryOptions}
        onSuccess={(result) => {
          setMessage(result.message);
          setCreateOpen(false);
        }}
      />
      <RegisterPaymentDialog
        open={paymentOpen}
        onOpenChange={setPaymentOpen}
        subscriptions={model.payableSubscriptions}
        subscriptionId={paymentSubscriptionId}
        today={today}
        onSuccess={(result) => {
          setMessage(result.message);
          setPaymentOpen(false);
        }}
      />
    </div>
  );
}
