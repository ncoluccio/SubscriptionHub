"use client";

import { CirclePlay, Loader2 } from "lucide-react";
import { startTransition, useActionState, useEffect, useRef } from "react";

import { FormAlert } from "@/components/shared/form-alert";
import { Button } from "@/components/ui/button";
import { callAction } from "@/lib/call-action";

import { startDemo, type DemoActionState } from "../actions";

/** Llama a la Server Action sin que un fallo de red llegue al error boundary (mensaje en línea). */
async function runStartDemo(): Promise<DemoActionState> {
  return callAction(() => startDemo());
}

/**
 * Acceso a la demo de las pantallas de login y registro (etapa 12, ADR-15). Es un botón (no
 * un formulario: la página de login conserva un único formulario, el de inicio de sesión) que
 * llama a la Server Action `startDemo` dentro de una transición. Mientras se prepara la demo se
 * desactiva (sin envíos duplicados: `isPending` y un bloqueo síncrono contra el doble clic) y
 * anuncia la carga. Los errores se muestran en línea con `role="alert"`.
 *
 * No se desactiva antes de hidratar (a diferencia de los formularios, que deben validar en el
 * cliente antes de enviar): como `type="button"`, sin JavaScript un clic no hace nada, y el
 * cambio de desactivado (opacidad 50 %) a activo durante la hidratación hacía que una auditoría
 * de accesibilidad lanzada en ese instante midiera un contraste insuficiente (CI del PR #46).
 */
export function DemoButton() {
  const [state, dispatch, isPending] = useActionState(runStartDemo, null);
  const starting = useRef(false);

  // Libera el bloqueo de doble clic cuando termina la Server Action (si no ha redirigido).
  useEffect(() => {
    if (!isPending) starting.current = false;
  }, [isPending]);

  function onClick() {
    if (isPending || starting.current) return;
    starting.current = true;
    startTransition(() => dispatch());
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-3 text-xs text-muted-foreground" aria-hidden="true">
        <span className="h-px flex-1 bg-border" />o<span className="h-px flex-1 bg-border" />
      </div>
      {state && !state.ok ? <FormAlert variant="error" message={state.error} /> : null}
      <Button type="button" variant="outline" size="lg" className="w-full" disabled={isPending} onClick={onClick}>
        {isPending ? (
          <>
            <Loader2 aria-hidden="true" className="animate-spin" />
            <span>Preparando la demo…</span>
          </>
        ) : (
          <>
            <CirclePlay aria-hidden="true" />
            Probar demo
          </>
        )}
      </Button>
      <p className="text-center text-xs text-muted-foreground">
        Sin registro: una cuenta temporal con datos de ejemplo que se elimina a las 24 h.
      </p>
    </div>
  );
}
