"use client";

import { Loader2, LogOut } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import { SIGN_OUT_PATH } from "../routes";

/**
 * Botón de cierre de sesión: formulario HTML normal (`POST /auth/signout`), que termina
 * en una navegación completa a `/login` y descarta todo el estado del cliente. Funciona
 * también sin JavaScript. Se desactiva tras el primer clic (sin envíos duplicados).
 */
export function LogoutButton({ className }: { className?: string }) {
  const [pending, setPending] = useState(false);

  return (
    <form
      method="post"
      action={SIGN_OUT_PATH}
      onSubmit={(event) => {
        if (pending) event.preventDefault();
        else setPending(true);
      }}
    >
      <Button type="submit" variant="outline" className={cn("w-full justify-start", className)} disabled={pending}>
        {pending ? <Loader2 aria-hidden="true" className="animate-spin" /> : <LogOut aria-hidden="true" />}
        {pending ? "Cerrando sesión…" : "Cerrar sesión"}
      </Button>
    </form>
  );
}
