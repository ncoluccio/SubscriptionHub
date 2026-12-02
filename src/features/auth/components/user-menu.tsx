"use client";

import { CircleUser, LogOut } from "lucide-react";
import { useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

import { SIGN_OUT_PATH } from "../routes";

/** Menú de usuario de la cabecera: identidad de la sesión y cierre de sesión. */
export function UserMenu({ email }: { email: string }) {
  const formRef = useRef<HTMLFormElement>(null);
  const [pending, setPending] = useState(false);

  return (
    <>
      {/* Formulario fuera del menú (el menú se desmonta al cerrarse). */}
      <form ref={formRef} method="post" action={SIGN_OUT_PATH} hidden />
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="ghost" size="icon" aria-label="Menú de usuario" />}>
          <CircleUser aria-hidden="true" className="size-5" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-64">
          <DropdownMenuGroup>
            <DropdownMenuLabel>
              <span className="block text-xs text-muted-foreground">Sesión iniciada como</span>
              <span className="block truncate text-sm font-medium text-foreground">{email}</span>
            </DropdownMenuLabel>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            disabled={pending}
            onClick={() => {
              if (pending) return;
              setPending(true);
              formRef.current?.requestSubmit();
            }}
          >
            <LogOut aria-hidden="true" />
            {pending ? "Cerrando sesión…" : "Cerrar sesión"}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
}
