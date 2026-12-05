"use client";

import { Info, Loader2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useRef, useState, useTransition, type FormEvent, type ReactNode, type RefObject } from "react";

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
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { ColorSwatch } from "@/features/categories/components/color-swatch";
import { UNCATEGORIZED_COLOR } from "@/features/categories/colors";
import { BILLING_CYCLES, SUBSCRIPTION_STATUSES, proposeNextBillingDate, type BillingCycle } from "@/lib/domain/billing";
import { formatDate, isIsoDate, todayInMadrid, type IsoDate } from "@/lib/domain/dates";
import { formatAmountInput } from "@/lib/domain/money";
import { validateInput, type FieldErrors } from "@/lib/validation";
import { callAction } from "@/lib/call-action";

import { createSubscription, updateSubscription, type SubscriptionMutationData } from "../actions";
import { SUBSCRIPTION_ERROR_MESSAGES } from "../errors";
import { BILLING_CYCLE_LABELS, STATUS_LABELS, UNCATEGORIZED_LABEL } from "../labels";
import {
  NO_CATEGORY_VALUE,
  SUBSCRIPTION_DESCRIPTION_MAX_LENGTH,
  SUBSCRIPTION_FORM_FIELDS,
  SUBSCRIPTION_NAME_MAX_LENGTH,
  SUBSCRIPTION_URL_MAX_LENGTH,
  createSubscriptionSchema,
  type SubscriptionFormField,
  type SubscriptionFormValues,
} from "../schemas";
import type { CategoryOption, SubscriptionItem } from "../types";

import { StatusChangeDialog, type StatusChangeTarget } from "./status-change-dialog";

interface SubscriptionFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Suscripción que se edita; sin ella, el formulario crea una nueva. */
  subscription?: SubscriptionItem;
  categories: readonly CategoryOption[];
  onSuccess: (result: SubscriptionMutationData) => void;
  finalFocus?: RefObject<HTMLElement | null>;
}

/**
 * Diálogo con el formulario de suscripción, reutilizado para crear y editar. El contenido
 * solo se monta mientras está abierto, así que cada apertura empieza con los valores
 * iniciales (por defecto o los actuales de la suscripción).
 */
export function SubscriptionFormDialog({
  open,
  onOpenChange,
  subscription,
  categories,
  onSuccess,
  finalFocus,
}: SubscriptionFormDialogProps) {
  const [pending, setPending] = useState(false);
  const isEdit = subscription !== undefined;

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        // Sin cierres a mitad de un envío: el resultado se mostraría en un diálogo cerrado.
        if (pending && !nextOpen) return;
        onOpenChange(nextOpen);
      }}
    >
      <DialogContent finalFocus={finalFocus} className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Editar suscripción" : "Nueva suscripción"}</DialogTitle>
          <DialogDescription>
            {isEdit
              ? "Cambia los datos de la suscripción. Los pagos ya registrados conservan su importe."
              : "Registra una suscripción o un gasto recurrente. Los importes son en euros."}
          </DialogDescription>
        </DialogHeader>
        <SubscriptionForm
          subscription={subscription}
          categories={categories}
          onSuccess={onSuccess}
          onPendingChange={setPending}
        />
      </DialogContent>
    </Dialog>
  );
}

function initialValues(subscription: SubscriptionItem | undefined, today: string): SubscriptionFormValues {
  if (subscription) {
    return {
      name: subscription.name,
      description: subscription.description ?? "",
      websiteUrl: subscription.websiteUrl ?? "",
      amount: formatAmountInput(subscription.amountCents),
      billingCycle: subscription.billingCycle,
      status: subscription.status,
      categoryId: subscription.category?.id ?? NO_CATEGORY_VALUE,
      startDate: subscription.startDate,
      nextBillingDate: subscription.nextBillingDate,
    };
  }
  return {
    name: "",
    description: "",
    websiteUrl: "",
    amount: "",
    billingCycle: "monthly",
    status: "active",
    categoryId: "",
    startDate: today,
    nextBillingDate: proposeNextBillingDate(today, "monthly", today),
  };
}

function isBillingCycle(value: string): value is BillingCycle {
  return BILLING_CYCLES.some((cycle) => cycle === value);
}

interface SubscriptionFormProps {
  subscription?: SubscriptionItem;
  categories: readonly CategoryOption[];
  onSuccess: (result: SubscriptionMutationData) => void;
  onPendingChange: (pending: boolean) => void;
}

/**
 * Formulario de suscripción: valida en el cliente con el mismo esquema Zod que el
 * servidor, propone la próxima renovación (primera fecha del calendario ≥ hoy) y la
 * recalcula de forma visible si cambian la fecha de inicio o la periodicidad; envía la
 * Server Action sin envíos duplicados y conserva lo escrito ante un error.
 *
 * Al editar, si el estado elegido es distinto del actual, se pide la misma confirmación
 * que en las acciones rápidas (`StatusChangeDialog`, también la elección de fecha al
 * reactivar con la renovación vencida) antes de guardar. Volver no guarda nada y conserva
 * lo escrito.
 */
function SubscriptionForm({ subscription, categories, onSuccess, onPendingChange }: SubscriptionFormProps) {
  const id = useId();
  const router = useRouter();
  const [today] = useState(() => todayInMadrid());
  // Versión de la suscripción que vio el formulario al abrirse (concurrencia optimista,
  // QA-001): no cambia aunque la vista se refresque con el diálogo abierto.
  const [expectedUpdatedAt] = useState(() => subscription?.updatedAt ?? "");
  const [values, setValues] = useState<SubscriptionFormValues>(() => initialValues(subscription, today));
  const [fieldErrors, setFieldErrors] = useState<FieldErrors<SubscriptionFormField>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [recalculated, setRecalculated] = useState<string | null>(null);
  const [statusTarget, setStatusTarget] = useState<StatusChangeTarget | null>(null);
  const [isPending, startTransition] = useTransition();
  const submitting = useRef(false);
  const attempted = useRef(false);
  const formRef = useRef<HTMLFormElement>(null);

  const fieldId = (field: SubscriptionFormField) => `${id}-${field}`;

  function validate(next: SubscriptionFormValues) {
    return validateInput(createSubscriptionSchema, SUBSCRIPTION_FORM_FIELDS, next);
  }

  function update(changes: Partial<SubscriptionFormValues>) {
    let next = { ...values, ...changes };
    // Cambio de fecha de inicio o periodicidad: se recalcula la próxima renovación propuesta
    // y se avisa de forma visible (nunca cambia sin que el usuario lo vea).
    if ((changes.startDate !== undefined || changes.billingCycle !== undefined) && isIsoDate(next.startDate)) {
      const cycle = isBillingCycle(next.billingCycle) ? next.billingCycle : "monthly";
      const proposed = proposeNextBillingDate(next.startDate, cycle, today);
      if (proposed !== next.nextBillingDate) {
        next = { ...next, nextBillingDate: proposed };
        setRecalculated(proposed);
      }
    }
    if (changes.nextBillingDate !== undefined) setRecalculated(null);
    setValues(next);
    if (attempted.current) {
      const result = validate(next);
      setFieldErrors(result.success ? {} : result.fieldErrors);
    }
  }

  function focusFirstError(errors: FieldErrors<SubscriptionFormField>) {
    const first = SUBSCRIPTION_FORM_FIELDS.find((field) => errors[field] !== undefined);
    if (first) formRef.current?.querySelector<HTMLElement>(`#${CSS.escape(fieldId(first))}`)?.focus();
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || isPending) return;
    attempted.current = true;

    const result = validate(values);
    if (!result.success) {
      setFieldErrors(result.fieldErrors);
      setFormError(SUBSCRIPTION_ERROR_MESSAGES.invalidForm);
      focusFirstError(result.fieldErrors);
      return;
    }

    setFieldErrors({});
    setFormError(null);
    const data = result.data;
    if (subscription && data.status !== subscription.status) {
      // Cambio de estado al editar: se confirma antes de guardar (RF-03.4, §11.5), con los
      // datos del formulario (la fecha y el calendario que se van a guardar).
      setStatusTarget({
        subscription: {
          ...subscription,
          name: data.name,
          startDate: data.startDate,
          billingCycle: data.billingCycle,
          nextBillingDate: data.nextBillingDate,
        },
        next: data.status,
      });
      return;
    }
    submit(values);
  }

  /** Tras confirmar el cambio de estado: guarda con la próxima renovación elegida. */
  function confirmStatusChange(nextBillingDate: IsoDate) {
    const next = { ...values, nextBillingDate };
    if (nextBillingDate !== values.nextBillingDate) setRecalculated(null);
    setValues(next);
    setStatusTarget(null);
    submit(next);
  }

  function submit(formValues: SubscriptionFormValues) {
    if (submitting.current) return;
    submitting.current = true;
    onPendingChange(true);
    startTransition(async () => {
      const response = await callAction(() =>
        subscription
          ? updateSubscription({ ...formValues, id: subscription.id, expectedUpdatedAt })
          : createSubscription(formValues),
      );
      submitting.current = false;
      onPendingChange(false);
      if (response.ok) {
        onSuccess(response.data);
        return;
      }
      // Edición obsoleta: no se guardó nada; se refrescan los datos de la página para que, al
      // volver a abrir el formulario, muestre la versión actual.
      if (response.reason === "conflict") router.refresh();
      const serverErrors: FieldErrors<SubscriptionFormField> = {};
      for (const field of SUBSCRIPTION_FORM_FIELDS) {
        const message = response.fieldErrors?.[field];
        if (message) serverErrors[field] = message;
      }
      setFieldErrors(serverErrors);
      setFormError(response.error);
      focusFirstError(serverErrors);
    });
  }

  const busy = isPending;
  const selectedCategory = categories.find((category) => category.id === values.categoryId);
  const swatchColor = values.categoryId === NO_CATEGORY_VALUE ? UNCATEGORIZED_COLOR : (selectedCategory?.color ?? null);

  const fieldProps = (field: SubscriptionFormField, hint?: boolean) => {
    const error = fieldErrors[field];
    const describedBy = [hint ? `${fieldId(field)}-hint` : null, error ? `${fieldId(field)}-error` : null]
      .filter(Boolean)
      .join(" ");
    return {
      id: fieldId(field),
      name: field,
      disabled: busy,
      "aria-invalid": error ? true : undefined,
      "aria-describedby": describedBy || undefined,
    };
  };

  return (
    <>
      <form ref={formRef} noValidate onSubmit={onSubmit} className="flex flex-col gap-4" aria-busy={busy}>
        {formError ? <FormAlert variant="error" message={formError} /> : null}

        <Field id={fieldId("name")} label="Nombre" error={fieldErrors.name}>
          <Input
            {...fieldProps("name")}
            value={values.name}
            onChange={(event) => update({ name: event.target.value })}
            maxLength={SUBSCRIPTION_NAME_MAX_LENGTH * 2}
            autoComplete="off"
            required
          />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            id={fieldId("amount")}
            label="Importe (€)"
            error={fieldErrors.amount}
            hint="Por periodo. Coma o punto decimal, sin separador de miles."
          >
            <Input
              {...fieldProps("amount", true)}
              value={values.amount}
              onChange={(event) => update({ amount: event.target.value })}
              inputMode="decimal"
              placeholder="12,99"
              autoComplete="off"
              required
            />
          </Field>
          <Field id={fieldId("billingCycle")} label="Periodicidad" error={fieldErrors.billingCycle}>
            <NativeSelect
              {...fieldProps("billingCycle")}
              className="w-full"
              value={values.billingCycle}
              onChange={(event) => update({ billingCycle: event.target.value })}
            >
              {BILLING_CYCLES.map((cycle) => (
                <NativeSelectOption key={cycle} value={cycle}>
                  {BILLING_CYCLE_LABELS[cycle]}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </Field>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field id={fieldId("startDate")} label="Fecha de inicio" error={fieldErrors.startDate}>
            <Input
              {...fieldProps("startDate")}
              type="date"
              value={values.startDate}
              onChange={(event) => update({ startDate: event.target.value })}
              required
            />
          </Field>
          <Field
            id={fieldId("nextBillingDate")}
            label="Próxima renovación"
            error={fieldErrors.nextBillingDate}
            hint="Posterior a la fecha de inicio y en el calendario de la periodicidad."
          >
            <Input
              {...fieldProps("nextBillingDate", true)}
              type="date"
              value={values.nextBillingDate}
              onChange={(event) => update({ nextBillingDate: event.target.value })}
              required
            />
          </Field>
        </div>
        {recalculated ? (
          <p role="status" className="flex items-start gap-2 rounded-lg bg-muted px-3 py-2 text-sm">
            <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            <span>
              La próxima renovación se ha recalculado a {formatDate(recalculated)} según la fecha de inicio y la
              periodicidad. Puedes cambiarla antes de guardar.
            </span>
          </p>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            id={fieldId("categoryId")}
            label="Categoría"
            error={fieldErrors.categoryId}
            hint={
              categories.length === 0 ? (
                <>
                  Todavía no tienes categorías. Puedes crearlas en{" "}
                  <Link href="/categories" className="underline underline-offset-3">
                    Categorías
                  </Link>{" "}
                  o elegir «{UNCATEGORIZED_LABEL}».
                </>
              ) : undefined
            }
          >
            <div className="flex items-center gap-2">
              <NativeSelect
                {...fieldProps("categoryId", categories.length === 0)}
                className="w-full"
                value={values.categoryId}
                onChange={(event) => update({ categoryId: event.target.value })}
                required
              >
                <NativeSelectOption value="" disabled>
                  Elige una categoría
                </NativeSelectOption>
                <NativeSelectOption value={NO_CATEGORY_VALUE}>{UNCATEGORIZED_LABEL}</NativeSelectOption>
                {categories.map((category) => (
                  <NativeSelectOption key={category.id} value={category.id}>
                    {category.name}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
              {swatchColor ? <ColorSwatch color={swatchColor} className="size-5" /> : null}
            </div>
          </Field>
          <Field id={fieldId("status")} label="Estado" error={fieldErrors.status}>
            <NativeSelect
              {...fieldProps("status")}
              className="w-full"
              value={values.status}
              onChange={(event) => update({ status: event.target.value })}
            >
              {SUBSCRIPTION_STATUSES.map((status) => (
                <NativeSelectOption key={status} value={status}>
                  {STATUS_LABELS[status]}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </Field>
        </div>

        <Field
          id={fieldId("websiteUrl")}
          label="Sitio web (opcional)"
          error={fieldErrors.websiteUrl}
          hint="Debe empezar por http:// o https://."
        >
          <Input
            {...fieldProps("websiteUrl", true)}
            type="url"
            inputMode="url"
            value={values.websiteUrl}
            onChange={(event) => update({ websiteUrl: event.target.value })}
            maxLength={SUBSCRIPTION_URL_MAX_LENGTH + 100}
            placeholder="https://"
            autoComplete="off"
          />
        </Field>

        <Field
          id={fieldId("description")}
          label="Descripción (opcional)"
          error={fieldErrors.description}
          hint={`Hasta ${SUBSCRIPTION_DESCRIPTION_MAX_LENGTH} caracteres.`}
        >
          <Textarea
            {...fieldProps("description", true)}
            value={values.description}
            onChange={(event) => update({ description: event.target.value })}
            rows={3}
          />
        </Field>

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
            ) : subscription ? (
              "Guardar cambios"
            ) : (
              "Crear suscripción"
            )}
          </Button>
        </DialogFooter>
      </form>
      {subscription ? (
        <StatusChangeDialog
          target={statusTarget}
          onOpenChange={(nextOpen) => {
            // Volver: no se guarda nada y el formulario conserva lo escrito.
            if (!nextOpen) setStatusTarget(null);
          }}
          onConfirmChoice={confirmStatusChange}
        />
      ) : null}
    </>
  );
}

interface FieldProps {
  id: string;
  label: string;
  error?: string;
  hint?: ReactNode;
  children: ReactNode;
}

/** Campo con etiqueta, ayuda y error asociados al control (`aria-describedby` del control). */
function Field({ id, label, error, hint, children }: FieldProps) {
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {hint ? (
        <p id={`${id}-hint`} className="text-xs text-muted-foreground">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
