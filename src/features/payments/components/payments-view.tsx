"use client";

import { Plus, Receipt, SearchX } from "lucide-react";
import { useRef, useState } from "react";

import { EmptyState } from "@/components/shared/empty-state";
import { FormAlert } from "@/components/shared/form-alert";
import { Button } from "@/components/ui/button";
import type { IsoDate } from "@/lib/domain/dates";
import { formatEUR } from "@/lib/domain/money";
import { sumPaymentsCents, summarizePayments } from "@/lib/domain/payments";

import {
  DEFAULT_PAYMENT_FILTERS,
  applyPaymentFilters,
  buildPaymentsHref,
  formatPaymentCount,
  hasActivePaymentFilters,
  paymentYears,
  type PaymentFilters,
} from "../filters";
import type { PayableSubscription, PaymentFilterOption, PaymentItem } from "../types";

import { PaymentList } from "./payment-list";
import { PaymentsFilters } from "./payments-filters";
import { PaymentsSummary } from "./payments-summary";
import { RegisterPaymentDialog } from "./register-payment-dialog";

interface PaymentsViewProps {
  /** Todos los pagos del usuario (una sola consulta en el servidor). */
  payments: PaymentItem[];
  /** Suscripciones activas: las únicas a las que se puede registrar un pago. */
  activeSubscriptions: PayableSubscription[];
  subscriptions: PaymentFilterOption[];
  categories: PaymentFilterOption[];
  initialFilters: PaymentFilters;
  /** Hoy en Europe/Madrid, calculado en el servidor (totales del mes y del año). */
  today: IsoDate;
}

/**
 * Historial general de pagos (RF-04.3): «Gasto real registrado» de todos los pagos,
 * búsqueda, filtros y orden sincronizados con la URL, contador, subtotal de los
 * resultados filtrados, lista y el diálogo «Registrar pago» con selector de suscripción.
 */
export function PaymentsView({
  payments,
  activeSubscriptions,
  subscriptions,
  categories,
  initialFilters,
  today,
}: PaymentsViewProps) {
  const [filters, setFilters] = useState(initialFilters);
  const [message, setMessage] = useState<string | null>(null);
  const [registerOpen, setRegisterOpen] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);

  const visible = applyPaymentFilters(payments, filters);
  const summary = summarizePayments(payments, today);
  const hasPayments = payments.length > 0;
  const filtered = hasActivePaymentFilters(filters);

  function changeFilters(next: PaymentFilters) {
    setFilters(next);
    // Como en suscripciones: la URL queda compartible y recargable sin volver a pedir la página.
    window.history.replaceState(null, "", buildPaymentsHref(next));
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted-foreground">
          {activeSubscriptions.length === 0
            ? "No tienes suscripciones activas: solo se pueden registrar pagos de suscripciones activas."
            : "Registra el pago de la próxima renovación de una suscripción activa."}
        </p>
        <Button
          onClick={() => {
            setMessage(null);
            setRegisterOpen(true);
          }}
          className="self-start sm:self-auto"
        >
          <Plus aria-hidden="true" />
          Registrar pago
        </Button>
      </div>

      <div aria-live="polite" aria-atomic="true">
        {message ? <FormAlert variant="success" message={message} /> : null}
      </div>

      <PaymentsSummary summary={summary} />

      <h2 className="sr-only">Listado de pagos</h2>

      {hasPayments ? (
        <PaymentsFilters
          filters={filters}
          subscriptions={subscriptions}
          categories={categories}
          years={paymentYears(payments)}
          onChange={changeFilters}
          onClear={() => {
            changeFilters({ ...DEFAULT_PAYMENT_FILTERS, sort: filters.sort });
            searchRef.current?.focus();
          }}
          searchRef={searchRef}
        />
      ) : null}

      <div className="flex flex-col gap-1 text-sm text-muted-foreground sm:flex-row sm:justify-between">
        <p aria-live="polite">{formatPaymentCount(visible.length, payments.length)}</p>
        {hasPayments && filtered ? (
          <p aria-live="polite">
            Subtotal de los resultados filtrados:{" "}
            <span className="font-medium text-foreground tabular-nums">{formatEUR(sumPaymentsCents(visible))}</span>
          </p>
        ) : null}
      </div>

      {!hasPayments ? (
        <EmptyState
          icon={Receipt}
          title="Todavía no has registrado pagos"
          description="Registra el pago de una renovación con el botón «Registrar pago» o desde tus suscripciones activas."
        />
      ) : visible.length === 0 ? (
        <EmptyState
          icon={SearchX}
          title="Ningún pago coincide con los filtros"
          description="Cambia la búsqueda o los filtros, o pulsa «Limpiar filtros» para ver todos tus pagos."
        />
      ) : (
        <PaymentList payments={visible} />
      )}

      <RegisterPaymentDialog
        open={registerOpen}
        onOpenChange={setRegisterOpen}
        subscriptions={activeSubscriptions}
        today={today}
        onSuccess={(result) => {
          setMessage(result.message);
          setRegisterOpen(false);
        }}
      />
    </div>
  );
}
