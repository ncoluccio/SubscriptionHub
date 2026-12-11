import { AppShell } from "@/components/layout/app-shell";
import { LogoutButton } from "@/features/auth/components/logout-button";
import { UserMenu } from "@/features/auth/components/user-menu";
import { requireUser } from "@/features/auth/session";
import { DemoNotice } from "@/features/demo/components/demo-notice";
import { getUserDisplayLabel } from "@/features/demo/messages";

/**
 * La identidad se verifica en el servidor ANTES de renderizar nada privado (el proxy
 * no es la única barrera). Por eso el segmento puede bloquear la navegación
 * (`instant = false`, Cache Components): no se prerenderiza ni se cachea ningún
 * contenido privado, y sin sesión válida se redirige a `/login`.
 *
 * En una sesión demo (usuario anónimo, etapa 12) se muestra «Usuario demo» en lugar del
 * email y el aviso de modo demo bajo la cabecera.
 */
export const instant = false;

export default async function AuthenticatedLayout({ children }: LayoutProps<"/">) {
  const user = await requireUser();
  const userLabel = getUserDisplayLabel(user);

  return (
    <AppShell
      userLabel={userLabel}
      userMenu={<UserMenu label={userLabel} isDemo={user.isAnonymous} />}
      logout={<LogoutButton />}
      notice={user.isAnonymous ? <DemoNotice /> : null}
    >
      {children}
    </AppShell>
  );
}
