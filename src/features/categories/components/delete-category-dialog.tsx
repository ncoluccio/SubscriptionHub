"use client";

import { useState, useTransition, type RefObject } from "react";

import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { callAction } from "@/lib/call-action";

import { deleteCategory, type CategoryMutationData } from "../actions";
import { CATEGORY_ERROR_MESSAGES } from "../errors";
import { formatLinkedSubscriptions } from "../filters";
import type { CategoryListItem } from "../types";

interface DeleteCategoryDialogProps {
  /** Categoría que se quiere eliminar (`null` = diálogo cerrado). */
  category: CategoryListItem | null;
  onOpenChange: (open: boolean) => void;
  onSuccess: (result: CategoryMutationData) => void;
  finalFocus?: RefObject<HTMLElement | null>;
}

/**
 * Confirmación de borrado con el nombre de la categoría. Si tiene suscripciones
 * vinculadas no se ofrece eliminar (protección en la interfaz); si se vinculan entre
 * la carga del listado y la confirmación, la BD rechaza el borrado (`23503`) y se
 * muestra el mismo mensaje.
 */
export function DeleteCategoryDialog({ category, onOpenChange, onSuccess, finalFocus }: DeleteCategoryDialogProps) {
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [lastCategory, setLastCategory] = useState(category);

  // Conserva los datos mientras se anima el cierre y reinicia el error en cada apertura.
  if (category !== null && category.id !== lastCategory?.id) {
    setLastCategory(category);
    setError(null);
  }
  const shown = category ?? lastCategory;
  if (!shown) return null;

  const inUse = shown.subscriptionCount > 0 || error === CATEGORY_ERROR_MESSAGES.inUse;

  function confirm() {
    if (!shown || isPending) return;
    setError(null);
    startTransition(async () => {
      const response = await callAction(() => deleteCategory({ id: shown.id }));
      if (response.ok) onSuccess(response.data);
      else setError(response.error);
    });
  }

  return (
    <ConfirmDialog
      open={category !== null}
      onOpenChange={(open) => {
        if (!open) setError(null);
        onOpenChange(open);
      }}
      title="Eliminar categoría"
      description={
        shown.subscriptionCount > 0 ? (
          <>
            No se puede eliminar la categoría «{shown.name}» porque tiene{" "}
            {formatLinkedSubscriptions(shown.subscriptionCount)}. Reasígnalas antes a otra categoría o a «Sin
            categoría».
          </>
        ) : (
          <>¿Seguro que quieres eliminar la categoría «{shown.name}»? Esta acción no se puede deshacer.</>
        )
      }
      confirmLabel="Eliminar"
      pendingLabel="Eliminando…"
      pending={isPending}
      error={error}
      canConfirm={!inUse}
      onConfirm={confirm}
      finalFocus={finalFocus}
    />
  );
}
