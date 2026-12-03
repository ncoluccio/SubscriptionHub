"use client";

import { FolderOpen, MoreHorizontal, Pencil, Plus, Search, SearchX, Trash2 } from "lucide-react";
import { useRef, useState } from "react";

import { EmptyState } from "@/components/shared/empty-state";
import { FormAlert } from "@/components/shared/form-alert";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import type { CategoryMutationData } from "../actions";
import {
  buildCategoriesHref,
  filterCategoriesByName,
  formatCategoryCount,
  formatSubscriptionCount,
  SEARCH_MAX_LENGTH,
} from "../filters";
import type { CategoryListItem } from "../types";

import { CategoryFormDialog } from "./category-form-dialog";
import { ColorSwatch } from "./color-swatch";
import { DeleteCategoryDialog } from "./delete-category-dialog";

interface CategoriesViewProps {
  /** Categorías del usuario, ya ordenadas por nombre (leídas en el servidor). */
  categories: CategoryListItem[];
  /** Búsqueda inicial (`?q=` de la URL). */
  initialQuery: string;
}

/**
 * Listado interactivo de categorías: buscador (sincronizado con `?q=` en la URL para
 * poder compartirlo y recargarlo), contador, tarjetas con color, nombre y número de
 * suscripciones, menú de acciones por categoría y diálogos de crear, editar y eliminar.
 * Tras cada mutación, la Server Action revalida `/categories` y el servidor envía el
 * listado actualizado en la misma respuesta (sin recargar la página).
 */
export function CategoriesView({ categories, initialQuery }: CategoriesViewProps) {
  const [query, setQuery] = useState(initialQuery);
  const [formOpen, setFormOpen] = useState(false);
  // Categoría que se edita (undefined = crear). Se conserva al cerrar para la animación.
  const [editing, setEditing] = useState<CategoryListItem | undefined>(undefined);
  const [deleting, setDeleting] = useState<CategoryListItem | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [focusNewButton, setFocusNewButton] = useState(false);
  const newButtonRef = useRef<HTMLButtonElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const visible = filterCategoriesByName(categories, query);
  const hasCategories = categories.length > 0;

  function changeQuery(value: string) {
    setQuery(value);
    // API de historial nativa: Next sincroniza la URL con su router sin volver a
    // pedir la página (el filtrado es local; la URL queda compartible y recargable).
    window.history.replaceState(null, "", buildCategoriesHref(value));
  }

  function openCreate() {
    setStatus(null);
    setFocusNewButton(false);
    setEditing(undefined);
    setFormOpen(true);
  }

  function openEdit(category: CategoryListItem) {
    setStatus(null);
    setFocusNewButton(false);
    setEditing(category);
    setFormOpen(true);
  }

  function openDelete(category: CategoryListItem) {
    setStatus(null);
    setFocusNewButton(false);
    setDeleting(category);
  }

  function onSaved(result: CategoryMutationData) {
    setStatus(result.message);
    setFormOpen(false);
  }

  function onDeleted(result: CategoryMutationData) {
    setStatus(result.message);
    // La tarjeta desaparece: el foco vuelve al botón "Nueva categoría".
    setFocusNewButton(true);
    setDeleting(null);
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <search className="relative w-full sm:max-w-xs">
          <Label htmlFor="category-search" className="sr-only">
            Buscar categorías por nombre
          </Label>
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            ref={searchRef}
            id="category-search"
            type="search"
            value={query}
            onChange={(event) => changeQuery(event.target.value)}
            placeholder="Buscar por nombre"
            maxLength={SEARCH_MAX_LENGTH}
            autoComplete="off"
            className="pl-8"
          />
        </search>
        <Button ref={newButtonRef} onClick={openCreate} className="self-start sm:self-auto">
          <Plus aria-hidden="true" />
          Nueva categoría
        </Button>
      </div>

      <div aria-live="polite" aria-atomic="true">
        {status ? <FormAlert variant="success" message={status} /> : null}
      </div>

      <p className="text-sm text-muted-foreground" aria-live="polite">
        {formatCategoryCount(visible.length, categories.length)}
      </p>

      {!hasCategories ? (
        <EmptyState
          icon={FolderOpen}
          title="Todavía no tienes categorías"
          description="Crea tu primera categoría con el botón «Nueva categoría» para organizar tus suscripciones."
        />
      ) : visible.length === 0 ? (
        <EmptyState
          icon={SearchX}
          title="Sin resultados"
          description={`No hay ninguna categoría cuyo nombre contenga «${query.trim()}».`}
          action={
            <Button
              variant="outline"
              onClick={() => {
                changeQuery("");
                searchRef.current?.focus();
              }}
            >
              Limpiar búsqueda
            </Button>
          }
        />
      ) : (
        <ul aria-label="Categorías" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {visible.map((category) => (
            <li
              key={category.id}
              className="flex items-center gap-3 rounded-xl bg-card p-3 text-card-foreground ring-1 ring-foreground/10"
            >
              <ColorSwatch color={category.color} className="size-8" />
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="truncate font-medium" title={category.name}>
                  {category.name}
                </span>
                <span className="text-xs text-muted-foreground">
                  {formatSubscriptionCount(category.subscriptionCount)}
                </span>
              </div>
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={<Button variant="ghost" size="icon" aria-label={`Acciones de ${category.name}`} />}
                >
                  <MoreHorizontal aria-hidden="true" />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-40">
                  <DropdownMenuItem onClick={() => openEdit(category)}>
                    <Pencil aria-hidden="true" />
                    Editar
                  </DropdownMenuItem>
                  <DropdownMenuItem variant="destructive" onClick={() => openDelete(category)}>
                    <Trash2 aria-hidden="true" />
                    Eliminar
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </li>
          ))}
        </ul>
      )}

      <CategoryFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        category={editing}
        categories={categories}
        onSuccess={onSaved}
      />
      <DeleteCategoryDialog
        category={deleting}
        onOpenChange={(open) => {
          if (!open) setDeleting(null);
        }}
        onSuccess={onDeleted}
        finalFocus={focusNewButton ? newButtonRef : undefined}
      />
    </div>
  );
}
