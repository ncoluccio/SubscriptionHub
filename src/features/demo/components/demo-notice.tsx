import { FlaskConical, UserPlus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { SIGN_OUT_NEXT_PARAM, SIGN_OUT_TO_REGISTER, SIGN_OUT_PATH } from "@/features/auth/routes";

import { DEMO_NOTICE } from "../messages";

/**
 * Aviso de modo demo (etapa 12, ADR-15) bajo la cabecera de todas las páginas privadas
 * cuando la sesión es anónima. Es una región con nombre («Modo demo») para que se encuentre
 * con el lector de pantalla; el significado no depende del color (icono y texto).
 *
 * «Crear una cuenta» es un formulario HTML normal (`POST /auth/signout`, como el cierre de
 * sesión): cierra la sesión demo con una navegación completa y lleva al registro.
 */
export function DemoNotice() {
  return (
    <section aria-label="Modo demo" className="border-b border-info/30 bg-info/10 text-info-foreground">
      <div className="flex flex-col gap-2 px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
        <p className="flex min-w-0 items-start gap-2 text-sm">
          <FlaskConical aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <span>
            <strong className="font-semibold">{DEMO_NOTICE.title}</strong> {DEMO_NOTICE.message}{" "}
            {DEMO_NOTICE.createAccountHint}
          </span>
        </p>
        <form method="post" action={SIGN_OUT_PATH} className="shrink-0">
          <input type="hidden" name={SIGN_OUT_NEXT_PARAM} value={SIGN_OUT_TO_REGISTER} />
          <Button type="submit" variant="outline" size="sm" className="w-full sm:w-auto">
            <UserPlus aria-hidden="true" />
            {DEMO_NOTICE.createAccount}
          </Button>
        </form>
      </div>
    </section>
  );
}
