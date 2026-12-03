"use client";

import { RotateCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";

import { FormAlert } from "@/components/shared/form-alert";
import { Button } from "@/components/ui/button";

/** Estado de error del historial de pagos: mensaje fijo en español y opción de reintentar. */
export function PaymentsError({ message }: { message: string }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  return (
    <div className="flex flex-col items-start gap-3">
      <FormAlert variant="error" message={message} />
      <Button variant="outline" disabled={isPending} onClick={() => startTransition(() => router.refresh())}>
        <RotateCw aria-hidden="true" className={isPending ? "animate-spin" : undefined} />
        Reintentar
      </Button>
    </div>
  );
}
