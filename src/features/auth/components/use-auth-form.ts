"use client";

import {
  startTransition,
  useActionState,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
} from "react";
import type { z } from "zod";

import type { AuthActionResult, AuthFormState } from "../actions";
import { formDataToObject, validateInput, type FieldErrors } from "../schemas";

import { callAction } from "@/lib/call-action";

const subscribeNoop = () => () => undefined;
const getClientSnapshot = () => true;
const getServerSnapshot = () => false;

type AuthAction<TField extends string> = (
  previous: AuthFormState<TField>,
  formData: FormData,
) => Promise<AuthActionResult<TField>>;

/**
 * Estado común de los formularios de autenticación:
 * - valida en el cliente con el mismo esquema Zod que el servidor antes de enviar y,
 *   tras el primer intento, en cada cambio (validación en línea);
 * - envía la Server Action dentro de una transición (sin el reseteo automático del
 *   formulario de React, para conservar lo escrito si hay errores);
 * - la llama a través de `callAction` (issue #47): si no llega a responder (red caída,
 *   petición abortada, excepción inesperada), el formulario muestra en línea el mensaje
 *   genérico «No se pudo completar la operación. Inténtalo nuevamente.», conserva lo
 *   escrito y se puede reenviar, sin pasar por el error boundary; `redirect()` se relanza,
 *   así que el login y el cambio de contraseña correctos siguen redirigiendo;
 * - impide envíos duplicados mientras hay uno en curso;
 * - mueve el foco al primer campo inválido;
 * - expone `hydrated`: hasta que React hidrata el formulario el botón de envío queda
 *   desactivado, para que un envío nativo del navegador no se adelante a la validación.
 */
export function useAuthForm<TOutput, TField extends string>(
  schema: z.ZodType<TOutput>,
  fields: readonly TField[],
  action: AuthAction<TField>,
) {
  const [state, dispatch, isPending] = useActionState(
    (previous: AuthFormState<TField>, formData: FormData): Promise<AuthFormState<TField>> =>
      callAction(() => action(previous, formData)),
    null,
  );
  const hydrated = useSyncExternalStore(subscribeNoop, getClientSnapshot, getServerSnapshot);
  const [clientErrors, setClientErrors] = useState<FieldErrors<TField> | null>(null);
  const attempted = useRef(false);
  const submitting = useRef(false);

  // Libera el bloqueo de envío cuando termina la Server Action.
  useEffect(() => {
    if (!isPending) submitting.current = false;
  }, [isPending]);

  function validate(form: HTMLFormElement) {
    const formData = new FormData(form);
    return { formData, result: validateInput(schema, fields, formDataToObject(formData)) };
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isPending || submitting.current) return;
    attempted.current = true;

    const form = event.currentTarget;
    const { formData, result } = validate(form);
    if (!result.success) {
      setClientErrors(result.fieldErrors);
      const firstInvalid = fields.find((field) => result.fieldErrors[field] !== undefined);
      if (firstInvalid) form.querySelector<HTMLElement>(`[name="${firstInvalid}"]`)?.focus();
      return;
    }

    setClientErrors(null);
    submitting.current = true;
    startTransition(() => dispatch(formData));
  }

  function onChange(event: FormEvent<HTMLFormElement>) {
    if (!attempted.current) return;
    const { result } = validate(event.currentTarget);
    setClientErrors(result.success ? {} : result.fieldErrors);
  }

  const serverFieldErrors = state && !state.ok ? state.fieldErrors : undefined;
  const fieldErrors: FieldErrors<TField> = clientErrors ?? serverFieldErrors ?? {};
  const formError = state && !state.ok && clientErrors === null ? state.error : null;
  const successMessage = state && state.ok ? state.data.message : null;

  return { state, isPending, hydrated, fieldErrors, formError, successMessage, onSubmit, onChange };
}
