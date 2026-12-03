"use client";

import { FilterX, Search } from "lucide-react";
import type { ReactNode, RefObject } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { BILLING_CYCLES, SUBSCRIPTION_STATUSES } from "@/lib/domain/billing";

import { SEARCH_MAX_LENGTH, SORT_LABELS, SORT_OPTIONS, hasActiveFilters, type SubscriptionFilters } from "../filters";
import { BILLING_CYCLE_LABELS, STATUS_LABELS, UNCATEGORIZED_LABEL } from "../labels";
import { NO_CATEGORY_VALUE } from "../schemas";
import type { CategoryOption } from "../types";

interface SubscriptionsFiltersProps {
  filters: SubscriptionFilters;
  categories: readonly CategoryOption[];
  onChange: (filters: SubscriptionFilters) => void;
  onClear: () => void;
  searchRef: RefObject<HTMLInputElement | null>;
}

function findOption<T extends string>(options: readonly T[], value: string): T | null {
  return options.find((option) => option === value) ?? null;
}

/** Barra de búsqueda, filtros combinables (categoría, estado, periodicidad) y orden (RF-06). */
export function SubscriptionsFilters({ filters, categories, onChange, onClear, searchRef }: SubscriptionsFiltersProps) {
  return (
    <search className="flex flex-col gap-3" aria-label="Buscar y filtrar suscripciones">
      <div className="relative w-full">
        <Label htmlFor="subscription-search" className="sr-only">
          Buscar suscripciones por nombre
        </Label>
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
        />
        <Input
          ref={searchRef}
          id="subscription-search"
          type="search"
          value={filters.q}
          onChange={(event) => onChange({ ...filters, q: event.target.value })}
          placeholder="Buscar por nombre"
          maxLength={SEARCH_MAX_LENGTH}
          autoComplete="off"
          className="pl-8"
        />
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <FilterSelect id="filter-category" label="Categoría">
          <NativeSelect
            id="filter-category"
            className="w-full"
            value={filters.category ?? ""}
            onChange={(event) => onChange({ ...filters, category: event.target.value || null })}
          >
            <NativeSelectOption value="">Todas</NativeSelectOption>
            <NativeSelectOption value={NO_CATEGORY_VALUE}>{UNCATEGORIZED_LABEL}</NativeSelectOption>
            {categories.map((category) => (
              <NativeSelectOption key={category.id} value={category.id}>
                {category.name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </FilterSelect>
        <FilterSelect id="filter-status" label="Estado">
          <NativeSelect
            id="filter-status"
            className="w-full"
            value={filters.status ?? ""}
            onChange={(event) =>
              onChange({ ...filters, status: findOption(SUBSCRIPTION_STATUSES, event.target.value) })
            }
          >
            <NativeSelectOption value="">Todos</NativeSelectOption>
            {SUBSCRIPTION_STATUSES.map((status) => (
              <NativeSelectOption key={status} value={status}>
                {STATUS_LABELS[status]}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </FilterSelect>
        <FilterSelect id="filter-cycle" label="Periodicidad">
          <NativeSelect
            id="filter-cycle"
            className="w-full"
            value={filters.cycle ?? ""}
            onChange={(event) => onChange({ ...filters, cycle: findOption(BILLING_CYCLES, event.target.value) })}
          >
            <NativeSelectOption value="">Todas</NativeSelectOption>
            {BILLING_CYCLES.map((cycle) => (
              <NativeSelectOption key={cycle} value={cycle}>
                {BILLING_CYCLE_LABELS[cycle]}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </FilterSelect>
        <FilterSelect id="filter-sort" label="Ordenar por">
          <NativeSelect
            id="filter-sort"
            className="w-full"
            value={filters.sort}
            onChange={(event) =>
              onChange({ ...filters, sort: findOption(SORT_OPTIONS, event.target.value) ?? filters.sort })
            }
          >
            {SORT_OPTIONS.map((sort) => (
              <NativeSelectOption key={sort} value={sort}>
                {SORT_LABELS[sort]}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </FilterSelect>
      </div>
      {hasActiveFilters(filters) ? (
        <Button variant="outline" size="sm" onClick={onClear} className="self-start">
          <FilterX aria-hidden="true" />
          Limpiar filtros
        </Button>
      ) : null}
    </search>
  );
}

function FilterSelect({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <Label htmlFor={id} className="text-xs text-muted-foreground">
        {label}
      </Label>
      {children}
    </div>
  );
}
