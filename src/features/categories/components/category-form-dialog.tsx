"use client";

import { Loader2 } from "lucide-react";
import { useId, useRef, useState, useTransition, type FormEvent, type RefObject } from "react";

import { FormAlert } from "@/components/shared/form-alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { validateInput, type FieldErrors } from "@/lib/validation";
import { callAction } from "@/lib/call-action";

import { createCategory, updateCategory, type CategoryMutationData } from "../actions";
import { DEFAULT_CATEGORY_COLOR } from "../colors";
import { CATEGORY_ERROR_MESSAGES } from "../errors";
import { isCategoryNameTaken } from "../filters";
import {
  CATEGORY_FORM_FIELDS,
  CATEGORY_MESSAGES,
  CATEGORY_NAME_MAX_LENGTH,
  createCategorySchema,
  type CategoryFormField,
} from "../schemas";
import type { CategoryListItem } from "../types";

import { ColorPicker } from "./color-picker";

interface CategoryFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Categoría que se edita; sin ella, el formulario crea una nueva. */
  category?: CategoryListItem;
  /** Categorías del usuario, para avisar de nombres duplicados antes de enviar. */
  categories: readonly CategoryListItem[];
  onSuccess: (result: CategoryMutationData) => void;
  /** Elemento que recibe el foco al cerrarse. */
  finalFocus?: RefObject<HTMLElement | null>;
}

/**
 * Diálogo con el formulario de categoría, reutilizado para crear y editar. El
 * contenido solo se monta mientras está abierto, así que cada apertura empieza con
 * los valores iniciales (vacíos o los actuales de la categoría).
 */
export function CategoryFormDialog({
  open,
  onOpenChange,
  category,
  categories,
  onSuccess,
  finalFocus,
}: CategoryFormDialogProps) {
  const [pending, setPending] = useState(false);
  const isEdit = category !== undefined;

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        // Sin cierres a mitad de un envío: el resultado se mostraría en un diálogo cerrado.
        if (pending && !nextOpen) return;
        onOpenChange(nextOpen);
      }}
    >
      <DialogContent finalFocus={finalFocus} className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Editar categoría" : "Nueva categoría"}</DialogTitle>
          <DialogDescription>
            {isEdit
              ? "Cambia el nombre o el color. Las suscripciones vinculadas se conservan."
              : "Elige un nombre y un color para organizar tus suscripciones."}
          </DialogDescription>
        </DialogHeader>
        <CategoryForm category={category} categories={categories} onSuccess={onSuccess} onPendingChange={setPending} />
      </DialogContent>
    </Dialog>
  );
}

interface CategoryFormProps {
  category?: CategoryListItem;
  categories: readonly CategoryListItem[];
  onSuccess: (result: CategoryMutationData) => void;
  onPendingChange: (pending: boolean) => void;
}

/**
 * Formulario de categoría: valida en el cliente con el mismo esquema Zod que el
 * servidor (y avisa de nombres ya usados), envía la Server Action sin envíos
 * duplicados y conserva lo escrito si el servidor responde con un error.
 */
function CategoryForm({ category, categories, onSuccess, onPendingChange }: CategoryFormProps) {
  const id = useId();
  const nameId = `${id}-name`;
  const nameErrorId = `${id}-name-error`;
  const nameHintId = `${id}-name-hint`;
  const [name, setName] = useState(category?.name ?? "");
  const [color, setColor] = useState(category?.color ?? DEFAULT_CATEGORY_COLOR);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors<CategoryFormField>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const submitting = useRef(false);
  const attempted = useRef(false);
  const nameInput = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLFormElement>(null);

  function validate(values: { name: string; color: string }) {
    const result = validateInput(createCategorySchema, CATEGORY_FORM_FIELDS, values);
    const errors: FieldErrors<CategoryFormField> = result.success ? {} : { ...result.fieldErrors };
    if (errors.name === undefined && isCategoryNameTaken(categories, values.name, category?.id)) {
      errors.name = CATEGORY_MESSAGES.nameDuplicate;
    }
    return { result, errors };
  }

  function revalidate(values: { name: string; color: string }) {
    if (attempted.current) setFieldErrors(validate(values).errors);
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || isPending) return;
    attempted.current = true;

    const { result, errors } = validate({ name, color });
    setFieldErrors(errors);
    if (!result.success || Object.keys(errors).length > 0) {
      setFormError(CATEGORY_ERROR_MESSAGES.invalidForm);
      if (errors.name) nameInput.current?.focus();
      else
        formRef.current?.querySelector<HTMLInputElement>('input[type="radio"]:checked, input[type="radio"]')?.focus();
      return;
    }

    setFormError(null);
    submitting.current = true;
    onPendingChange(true);
    startTransition(async () => {
      // Sin respuesta (red caída): mensaje genérico en línea y el diálogo sigue abierto (H1 etapa 8).
      const response = await callAction(() =>
        category ? updateCategory({ id: category.id, name, color }) : createCategory({ name, color }),
      );
      submitting.current = false;
      onPendingChange(false);
      if (response.ok) {
        onSuccess(response.data);
        return;
      }
      const serverErrors: FieldErrors<CategoryFormField> = {
        name: response.fieldErrors?.name,
        color: response.fieldErrors?.color,
      };
      setFieldErrors(serverErrors);
      setFormError(response.error);
      if (serverErrors.name) nameInput.current?.focus();
    });
  }

  const nameError = fieldErrors.name;
  const busy = isPending;

  return (
    <form ref={formRef} noValidate onSubmit={onSubmit} className="flex flex-col gap-4" aria-busy={busy}>
      {formError ? <FormAlert variant="error" message={formError} /> : null}
      <div className="flex flex-col gap-2">
        <Label htmlFor={nameId}>Nombre</Label>
        <Input
          ref={nameInput}
          id={nameId}
          name="name"
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            revalidate({ name: event.target.value, color });
          }}
          autoComplete="off"
          required
          disabled={busy}
          aria-invalid={nameError ? true : undefined}
          aria-describedby={[nameHintId, nameError ? nameErrorId : null].filter(Boolean).join(" ")}
        />
        <p id={nameHintId} className="text-xs text-muted-foreground">
          Hasta {CATEGORY_NAME_MAX_LENGTH} caracteres. No puede repetirse entre tus categorías.
        </p>
        {nameError ? (
          <p id={nameErrorId} className="text-sm text-destructive">
            {nameError}
          </p>
        ) : null}
      </div>
      <ColorPicker
        value={color}
        onChange={(value) => {
          setColor(value);
          revalidate({ name, color: value });
        }}
        error={fieldErrors.color}
        disabled={busy}
      />
      <DialogFooter>
        <DialogClose render={<Button type="button" variant="outline" />} disabled={busy}>
          Cancelar
        </DialogClose>
        <Button type="submit" disabled={busy}>
          {busy ? (
            <>
              <Loader2 aria-hidden="true" className="animate-spin" />
              <span>Guardando…</span>
            </>
          ) : category ? (
            "Guardar cambios"
          ) : (
            "Crear categoría"
          )}
        </Button>
      </DialogFooter>
    </form>
  );
}
