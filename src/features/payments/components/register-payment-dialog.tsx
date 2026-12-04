"use client";

import { Info, Loader2, TriangleAlert } from "lucide-react";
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
import { nextBillingDateAfter } from "@/lib/domain/billing";
import { formatDate, type IsoDate } from "@/lib/domain/dates";
import { formatAmountInput, formatEUR } from "@/lib/domain/money";
import { validateInput, type FieldErrors } from "@/lib/validation";
import { callAction } from "@/lib/call-action";

import { registerPayment, type RegisterPaymentData } from "../actions";
import { PAYMENT_ERROR_MESSAGES } from "../errors";
import {
  PAYMENT_NOTES_MAX_LENGTH,
  REGISTER_PAYMENT_FIELDS,
  registerPaymentSchema,
  type RegisterPaymentField,
  type RegisterPaymentInput,
  type RegisterPaymentValues,
} from "../schemas";
import type { PayableSubscription } from "../types";

interface RegisterPaymentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /**
   * Suscripciones activas entre las que elegir. Con una sola y `fixed`, el formulario
   * muestra su nombre sin selector (acción rápida del listado y del detalle).
   */
  subscriptions: readonly PayableSubscription[];
  /** Suscripción preseleccionada (acción rápida). */
  subscriptionId?: string;
  onSuccess: (result: RegisterPaymentData) => void;
  finalFocus?: RefObject<HTMLElement | null>;
  /**
   * Hoy en Europe/Madrid calculado en el SERVIDOR (H6 etapa 6): fecha de pago por defecto y
   * límite `max`. No se usa el reloj del navegador, que puede estar mal puesto.
   */
  today: IsoDate;
}

/**
 * Diálogo «Registrar pago» (RF-04.1, ARCHITECTURE §12.7), reutilizado desde el listado y
 * el detalle de suscripciones y desde el historial de pagos. Dos pasos:
 *
 * 1. Formulario: importe (por defecto el actual de la suscripción), fecha de pago (por
 *    defecto hoy en Europe/Madrid), la renovación que se abona (la pendiente almacenada,
 *    solo lectura) y observaciones. Valida con el mismo esquema Zod que el servidor.
 * 2. Confirmación: suscripción, importe, renovación abonada, fecha de pago y la nueva
 *    renovación resultante (previsualizada con `billing.ts`; la decide la BD). Avisa si el
 *    importe difiere del habitual (el precio de la suscripción no cambia).
 *
 * El contenido solo se monta mientras está abierto: cada apertura empieza de cero.
 */
export function RegisterPaymentDialog({
  open,
  onOpenChange,
  subscriptions,
  subscriptionId,
  onSuccess,
  finalFocus,
  today,
}: RegisterPaymentDialogProps) {
  const [pending, setPending] = useState(false);

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        // Sin cierres a mitad de un registro: el resultado se mostraría en un diálogo cerrado.
        if (pending && !nextOpen) return;
        onOpenChange(nextOpen);
      }}
    >
      <DialogContent finalFocus={finalFocus} className="sm:max-w-lg">
        <RegisterPaymentFlow
          subscriptions={subscriptions}
          subscriptionId={subscriptionId}
          onSuccess={onSuccess}
          onPendingChange={setPending}
          today={today}
        />
      </DialogContent>
    </Dialog>
  );
}

interface RegisterPaymentFlowProps {
  subscriptions: readonly PayableSubscription[];
  subscriptionId?: string;
  onSuccess: (result: RegisterPaymentData) => void;
  onPendingChange: (pending: boolean) => void;
  today: IsoDate;
}

function initialValues(subscription: PayableSubscription | undefined, today: IsoDate): RegisterPaymentValues {
  return {
    subscriptionId: subscription?.id ?? "",
    billingPeriod: subscription?.nextBillingDate ?? "",
    amount: subscription ? formatAmountInput(subscription.amountCents) : "",
    paymentDate: today,
    notes: "",
  };
}

function RegisterPaymentFlow({
  subscriptions,
  subscriptionId,
  onSuccess,
  onPendingChange,
  today,
}: RegisterPaymentFlowProps) {
  const id = useId();
  const fixed = subscriptionId !== undefined;
  const [values, setValues] = useState<RegisterPaymentValues>(() =>
    initialValues(subscriptions.find((subscription) => subscription.id === subscriptionId) ?? subscriptions[0], today),
  );
  const [fieldErrors, setFieldErrors] = useState<FieldErrors<RegisterPaymentField>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<RegisterPaymentInput | null>(null);
  // Conflicto o suscripción desaparecida/inactiva: solo se puede cerrar y volver a abrir.
  const [blocked, setBlocked] = useState(false);
  const [isPending, startTransition] = useTransition();
  const submitting = useRef(false);
  const attempted = useRef(false);
  const formRef = useRef<HTMLFormElement>(null);

  const selected = subscriptions.find((subscription) => subscription.id === values.subscriptionId);
  const fieldId = (field: RegisterPaymentField) => `${id}-${field}`;

  if (subscriptions.length === 0) {
    return (
      <>
        <DialogHeader>
          <DialogTitle>Registrar pago</DialogTitle>
          <DialogDescription>
            No tienes suscripciones activas. Solo se pueden registrar pagos de suscripciones activas: crea una o
            reactiva una pausada o cancelada en Suscripciones.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose render={<Button type="button" variant="outline" />}>Entendido</DialogClose>
        </DialogFooter>
      </>
    );
  }

  function validate(next: RegisterPaymentValues) {
    const schema = registerPaymentSchema({
      today,
      startDate: subscriptions.find((subscription) => subscription.id === next.subscriptionId)?.startDate,
    });
    return validateInput(schema, REGISTER_PAYMENT_FIELDS, next);
  }

  function update(changes: Partial<RegisterPaymentValues>) {
    let next = { ...values, ...changes };
    if (changes.subscriptionId !== undefined) {
      // Otra suscripción: su importe actual y su renovación pendiente.
      const subscription = subscriptions.find((item) => item.id === changes.subscriptionId);
      next = {
        ...next,
        billingPeriod: subscription?.nextBillingDate ?? "",
        amount: subscription ? formatAmountInput(subscription.amountCents) : "",
      };
    }
    setValues(next);
    if (attempted.current) {
      const result = validate(next);
      setFieldErrors(result.success ? {} : result.fieldErrors);
    }
  }

  function focusFirstError(errors: FieldErrors<RegisterPaymentField>) {
    const first = REGISTER_PAYMENT_FIELDS.find((field) => errors[field] !== undefined);
    if (first) formRef.current?.querySelector<HTMLElement>(`#${CSS.escape(fieldId(first))}`)?.focus();
  }

  function onContinue(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    attempted.current = true;
    const result = validate(values);
    if (!result.success) {
      setFieldErrors(result.fieldErrors);
      setFormError(PAYMENT_ERROR_MESSAGES.invalidForm);
      focusFirstError(result.fieldErrors);
      return;
    }
    setFieldErrors({});
    setFormError(null);
    setConfirming(result.data);
  }

  function onConfirm() {
    if (submitting.current || isPending || !confirming) return;
    submitting.current = true;
    onPendingChange(true);
    setFormError(null);
    startTransition(async () => {
      // Se envía el periodo que el usuario confirmó; la nueva renovación la decide la BD.
      const response = await callAction(() => registerPayment(values));
      submitting.current = false;
      onPendingChange(false);
      if (response.ok) {
        onSuccess(response.data);
        return;
      }
      setFormError(response.error);
      if (response.reason) {
        setBlocked(true);
        return;
      }
      // Error de un campo (validación en el servidor): vuelve al formulario con lo escrito.
      if (response.fieldErrors && Object.keys(response.fieldErrors).length > 0) {
        setFieldErrors(response.fieldErrors);
        setConfirming(null);
      }
    });
  }

  if (confirming && selected) {
    const nextRenewal = nextBillingDateAfter(
      selected.nextBillingDate,
      selected.billingCycle,
      selected.billingAnchorDay,
    );
    const differs = confirming.amount !== selected.amountCents;
    return (
      <>
        <DialogHeader>
          <DialogTitle>Confirmar pago</DialogTitle>
          <DialogDescription>Revisa los datos antes de registrar el pago.</DialogDescription>
        </DialogHeader>
        <dl className="grid gap-x-4 gap-y-2 text-sm sm:grid-cols-2">
          <Summary label="Suscripción">{selected.name}</Summary>
          <Summary label="Importe">{formatEUR(confirming.amount)}</Summary>
          <Summary label="Renovación que se abona">{formatDate(confirming.billingPeriod)}</Summary>
          <Summary label="Fecha de pago">{formatDate(confirming.paymentDate)}</Summary>
          <Summary label="Nueva próxima renovación">{formatDate(nextRenewal)}</Summary>
          {confirming.notes ? (
            <Summary label="Observaciones" wide>
              <span className="whitespace-pre-line">{confirming.notes}</span>
            </Summary>
          ) : null}
        </dl>
        {differs ? (
          <p role="note" className="flex items-start gap-2 rounded-lg bg-muted px-3 py-2 text-sm">
            <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            <span>
              El importe difiere del precio habitual ({formatEUR(selected.amountCents)}). Se guarda solo en este pago:
              el precio habitual no cambia.
            </span>
          </p>
        ) : null}
        {formError ? <FormAlert variant="error" message={formError} /> : null}
        <DialogFooter>
          {blocked ? (
            <DialogClose render={<Button type="button" variant="outline" />}>Entendido</DialogClose>
          ) : (
            <>
              <Button type="button" variant="outline" disabled={isPending} onClick={() => setConfirming(null)}>
                Volver
              </Button>
              <Button type="button" disabled={isPending} onClick={onConfirm}>
                {isPending ? (
                  <>
                    <Loader2 aria-hidden="true" className="animate-spin" />
                    <span>Registrando…</span>
                  </>
                ) : (
                  "Confirmar pago"
                )}
              </Button>
            </>
          )}
        </DialogFooter>
      </>
    );
  }

  const fieldProps = (field: RegisterPaymentField, hint?: boolean) => {
    const error = fieldErrors[field];
    const describedBy = [hint ? `${fieldId(field)}-hint` : null, error ? `${fieldId(field)}-error` : null]
      .filter(Boolean)
      .join(" ");
    return {
      id: fieldId(field),
      name: field,
      "aria-invalid": error ? true : undefined,
      "aria-describedby": describedBy || undefined,
    };
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>Registrar pago</DialogTitle>
        <DialogDescription>
          Registra el pago de la próxima renovación pendiente. Después podrás revisarlo antes de confirmarlo.
        </DialogDescription>
      </DialogHeader>
      <form ref={formRef} noValidate onSubmit={onContinue} className="flex flex-col gap-4">
        {formError ? <FormAlert variant="error" message={formError} /> : null}

        {fixed && selected ? (
          <dl className="text-sm">
            <Summary label="Suscripción">{selected.name}</Summary>
          </dl>
        ) : (
          <Field id={fieldId("subscriptionId")} label="Suscripción" error={fieldErrors.subscriptionId}>
            <NativeSelect
              {...fieldProps("subscriptionId")}
              className="w-full"
              value={values.subscriptionId}
              onChange={(event) => update({ subscriptionId: event.target.value })}
              required
            >
              {subscriptions.map((subscription) => (
                <NativeSelectOption key={subscription.id} value={subscription.id}>
                  {subscription.name}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </Field>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            id={fieldId("amount")}
            label="Importe (€)"
            error={fieldErrors.amount}
            hint={
              selected
                ? `Precio habitual: ${formatEUR(selected.amountCents)}. Coma o punto decimal.`
                : "Coma o punto decimal."
            }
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
          <Field id={fieldId("paymentDate")} label="Fecha de pago" error={fieldErrors.paymentDate}>
            <Input
              {...fieldProps("paymentDate")}
              type="date"
              value={values.paymentDate}
              max={today}
              min={selected?.startDate}
              onChange={(event) => update({ paymentDate: event.target.value })}
              required
            />
          </Field>
        </div>

        <Field
          id={fieldId("billingPeriod")}
          label="Renovación que se abona"
          error={fieldErrors.billingPeriod}
          hint="Es la próxima renovación pendiente de la suscripción; no se puede cambiar."
        >
          <Input
            {...fieldProps("billingPeriod", true)}
            value={values.billingPeriod ? formatDate(values.billingPeriod) : ""}
            readOnly
            className="bg-muted/50"
          />
        </Field>
        {selected ? (
          <p className="flex items-start gap-2 rounded-lg bg-muted px-3 py-2 text-sm">
            <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            <span>
              Tras registrarlo, la próxima renovación pasará al{" "}
              {formatDate(
                nextBillingDateAfter(selected.nextBillingDate, selected.billingCycle, selected.billingAnchorDay),
              )}
              .
            </span>
          </p>
        ) : null}

        <Field
          id={fieldId("notes")}
          label="Observaciones (opcional)"
          error={fieldErrors.notes}
          hint={`Hasta ${PAYMENT_NOTES_MAX_LENGTH} caracteres.`}
        >
          <Textarea
            {...fieldProps("notes", true)}
            value={values.notes}
            onChange={(event) => update({ notes: event.target.value })}
            rows={3}
          />
        </Field>

        <DialogFooter>
          <DialogClose render={<Button type="button" variant="outline" />}>Cancelar</DialogClose>
          <Button type="submit">Continuar</Button>
        </DialogFooter>
      </form>
    </>
  );
}

function Summary({ label, wide = false, children }: { label: string; wide?: boolean; children: ReactNode }) {
  return (
    <div className={wide ? "flex min-w-0 flex-col gap-0.5 sm:col-span-2" : "flex min-w-0 flex-col gap-0.5"}>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="min-w-0 font-medium break-words">{children}</dd>
    </div>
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
