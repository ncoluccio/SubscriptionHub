"use client";

import { CreditCard, Plus, SearchX } from "lucide-react";
import { useRef, useState } from "react";

import { EmptyState } from "@/components/shared/empty-state";
import { FormAlert } from "@/components/shared/form-alert";
import { Button } from "@/components/ui/button";
import { summarizeSubscriptions } from "@/lib/domain/billing";
import type { IsoDate } from "@/lib/domain/dates";

import {
  DEFAULT_FILTERS,
  applySubscriptionFilters,
  buildSubscriptionsHref,
  formatSubscriptionCount,
  type SubscriptionFilters,
} from "../filters";
import type { CategoryOption, SubscriptionItem } from "../types";

import { SubscriptionCard } from "./subscription-card";
import { SubscriptionsFilters } from "./subscriptions-filters";
import { SubscriptionsSummary } from "./subscriptions-summary";
import { useSubscriptionDialogs } from "./use-subscription-dialogs";

interface SubscriptionsViewProps {
  /** Todas las suscripciones del usuario (leídas en el servidor con una sola consulta). */
  subscriptions: SubscriptionItem[];
  /** Categorías del usuario, ordenadas por nombre (selector y filtro). */
  categories: CategoryOption[];
  /** Filtros iniciales (de la URL). */
  initialFilters: SubscriptionFilters;
  /** Hoy en Europe/Madrid, calculado en el servidor (indicadores de renovación). */
  today: IsoDate;
}

/**
 * Listado interactivo de suscripciones (RF-03.1, RF-06): totales generales, búsqueda,
 * filtros y orden sincronizados con la URL (compartible y recargable), contador, tarjetas
 * y diálogos de crear, editar, cambiar estado y eliminar. Filtra y ordena en memoria con
 * las funciones puras de `filters.ts`; los totales usan siempre el conjunto completo.
 */
export function SubscriptionsView({ subscriptions, categories, initialFilters, today }: SubscriptionsViewProps) {
  const [filters, setFilters] = useState(initialFilters);
  const [message, setMessage] = useState<string | null>(null);
  const newButtonRef = useRef<HTMLButtonElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const dialogs = useSubscriptionDialogs({
    categories,
    onMessage: setMessage,
    onOpen: () => setMessage(null),
    afterDeleteFocus: newButtonRef,
    today,
  });

  const visible = applySubscriptionFilters(subscriptions, filters);
  const summary = summarizeSubscriptions(subscriptions);
  const hasSubscriptions = subscriptions.length > 0;

  function changeFilters(next: SubscriptionFilters) {
    setFilters(next);
    // API de historial nativa: Next sincroniza la URL con su router sin volver a pedir la
    // página (el filtrado es local; la URL queda compartible y recargable, RF-06.4).
    window.history.replaceState(null, "", buildSubscriptionsHref(next));
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted-foreground">
          {categories.length === 0
            ? "Aún no tienes categorías: puedes crear suscripciones «Sin categoría» o crear categorías antes."
            : "Pulsa en el nombre de una suscripción para ver su detalle."}
        </p>
        <Button ref={newButtonRef} onClick={dialogs.openCreate} className="self-start sm:self-auto">
          <Plus aria-hidden="true" />
          Nueva suscripción
        </Button>
      </div>

      <div aria-live="polite" aria-atomic="true">
        {message ? <FormAlert variant="success" message={message} /> : null}
      </div>

      <SubscriptionsSummary summary={summary} />

      {/* Encabezado del listado (las tarjetas usan h3): no queda bajo «Totales generales». */}
      <h2 className="sr-only">Listado de suscripciones</h2>

      {hasSubscriptions ? (
        <SubscriptionsFilters
          filters={filters}
          categories={categories}
          onChange={changeFilters}
          onClear={() => {
            changeFilters({ ...DEFAULT_FILTERS, sort: filters.sort });
            searchRef.current?.focus();
          }}
          searchRef={searchRef}
        />
      ) : null}

      <p className="text-sm text-muted-foreground" aria-live="polite">
        {formatSubscriptionCount(visible.length, subscriptions.length)}
      </p>

      {!hasSubscriptions ? (
        <EmptyState
          icon={CreditCard}
          title="Todavía no tienes suscripciones"
          description="Añade tu primera suscripción con el botón «Nueva suscripción» para ver tu gasto mensual y anual y sus próximas renovaciones."
        />
      ) : visible.length === 0 ? (
        <EmptyState
          icon={SearchX}
          title="Ninguna suscripción coincide con los filtros"
          description="Cambia la búsqueda o los filtros, o pulsa «Limpiar filtros» para ver todas tus suscripciones."
        />
      ) : (
        <ul aria-label="Suscripciones" className="grid gap-3 md:grid-cols-2">
          {visible.map((subscription) => (
            <SubscriptionCard key={subscription.id} subscription={subscription} today={today} dialogs={dialogs} />
          ))}
        </ul>
      )}

      {dialogs.dialogs}
    </div>
  );
}
