"use client";

import { FilterX, Search } from "lucide-react";
import type { ReactNode, RefObject } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { isIsoDate } from "@/lib/domain/dates";

import {
  MONTH_LABELS,
  NO_CATEGORY_FILTER,
  PAYMENT_SEARCH_MAX_LENGTH,
  PAYMENT_SORT_LABELS,
  PAYMENT_SORT_OPTIONS,
  hasActivePaymentFilters,
  type PaymentFilters,
} from "../filters";
import type { PaymentFilterOption } from "../types";

import { PAYMENT_UNCATEGORIZED_LABEL } from "./payment-list";

interface PaymentsFiltersProps {
  filters: PaymentFilters;
  subscriptions: readonly PaymentFilterOption[];
  categories: readonly PaymentFilterOption[];
  /** Años con pagos (descendente). */
  years: readonly number[];
  onChange: (filters: PaymentFilters) => void;
  onClear: () => void;
  searchRef: RefObject<HTMLInputElement | null>;
}

function toNumberOrNull(value: string): number | null {
  return value === "" ? null : Number(value);
}

/** Búsqueda, filtros combinables (suscripción, categoría, fechas, mes, año) y orden del historial. */
export function PaymentsFilters({
  filters,
  subscriptions,
  categories,
  years,
  onChange,
  onClear,
  searchRef,
}: PaymentsFiltersProps) {
  // El año de la URL se ofrece aunque no tenga pagos (para poder ver y quitar el filtro).
  const yearOptions =
    filters.year !== null && !years.includes(filters.year)
      ? [...years, filters.year].sort((a, b) => b - a)
      : [...years];

  return (
    <search className="flex flex-col gap-3" aria-label="Buscar y filtrar pagos">
      <div className="relative w-full">
        <Label htmlFor="payment-search" className="sr-only">
          Buscar pagos por suscripción u observaciones
        </Label>
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
        />
        <Input
          ref={searchRef}
          id="payment-search"
          type="search"
          value={filters.q}
          onChange={(event) => onChange({ ...filters, q: event.target.value })}
          placeholder="Buscar por suscripción u observaciones"
          maxLength={PAYMENT_SEARCH_MAX_LENGTH}
          autoComplete="off"
          className="pl-8"
        />
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <FilterField id="payment-filter-subscription" label="Suscripción">
          <NativeSelect
            id="payment-filter-subscription"
            className="w-full"
            value={filters.subscription ?? ""}
            onChange={(event) => onChange({ ...filters, subscription: event.target.value || null })}
          >
            <NativeSelectOption value="">Todas</NativeSelectOption>
            {subscriptions.map((subscription) => (
              <NativeSelectOption key={subscription.id} value={subscription.id}>
                {subscription.name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </FilterField>
        <FilterField id="payment-filter-category" label="Categoría">
          <NativeSelect
            id="payment-filter-category"
            className="w-full"
            value={filters.category ?? ""}
            onChange={(event) => onChange({ ...filters, category: event.target.value || null })}
          >
            <NativeSelectOption value="">Todas</NativeSelectOption>
            <NativeSelectOption value={NO_CATEGORY_FILTER}>{PAYMENT_UNCATEGORIZED_LABEL}</NativeSelectOption>
            {categories.map((category) => (
              <NativeSelectOption key={category.id} value={category.id}>
                {category.name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </FilterField>
        <FilterField id="payment-filter-from" label="Pagado desde">
          <Input
            id="payment-filter-from"
            type="date"
            value={filters.from ?? ""}
            onChange={(event) =>
              onChange({ ...filters, from: isIsoDate(event.target.value) ? event.target.value : null })
            }
          />
        </FilterField>
        <FilterField id="payment-filter-to" label="Pagado hasta">
          <Input
            id="payment-filter-to"
            type="date"
            value={filters.to ?? ""}
            onChange={(event) =>
              onChange({ ...filters, to: isIsoDate(event.target.value) ? event.target.value : null })
            }
          />
        </FilterField>
        <FilterField id="payment-filter-month" label="Mes">
          <NativeSelect
            id="payment-filter-month"
            className="w-full"
            value={filters.month === null ? "" : String(filters.month)}
            onChange={(event) => onChange({ ...filters, month: toNumberOrNull(event.target.value) })}
          >
            <NativeSelectOption value="">Todos</NativeSelectOption>
            {MONTH_LABELS.map((label, index) => (
              <NativeSelectOption key={label} value={String(index + 1)}>
                {label}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </FilterField>
        <FilterField id="payment-filter-year" label="Año">
          <NativeSelect
            id="payment-filter-year"
            className="w-full"
            value={filters.year === null ? "" : String(filters.year)}
            onChange={(event) => onChange({ ...filters, year: toNumberOrNull(event.target.value) })}
          >
            <NativeSelectOption value="">Todos</NativeSelectOption>
            {yearOptions.map((year) => (
              <NativeSelectOption key={year} value={String(year)}>
                {year}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </FilterField>
        <FilterField id="payment-filter-sort" label="Ordenar por">
          <NativeSelect
            id="payment-filter-sort"
            className="w-full"
            value={filters.sort}
            onChange={(event) =>
              onChange({
                ...filters,
                sort: PAYMENT_SORT_OPTIONS.find((option) => option === event.target.value) ?? filters.sort,
              })
            }
          >
            {PAYMENT_SORT_OPTIONS.map((sort) => (
              <NativeSelectOption key={sort} value={sort}>
                {PAYMENT_SORT_LABELS[sort]}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </FilterField>
      </div>
      {hasActivePaymentFilters(filters) ? (
        <Button variant="outline" size="sm" onClick={onClear} className="self-start">
          <FilterX aria-hidden="true" />
          Limpiar filtros
        </Button>
      ) : null}
    </search>
  );
}

function FilterField({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <Label htmlFor={id} className="text-xs text-muted-foreground">
        {label}
      </Label>
      {children}
    </div>
  );
}
