import { AppShell } from "@/components/layout/app-shell";
import { LogoutButton } from "@/features/auth/components/logout-button";
import { UserMenu } from "@/features/auth/components/user-menu";
import { requireUser } from "@/features/auth/session";

/**
 * La identidad se verifica en el servidor ANTES de renderizar nada privado (el proxy
 * no es la única barrera). Por eso el segmento puede bloquear la navegación
 * (`instant = false`, Cache Components): no se prerenderiza ni se cachea ningún
 * contenido privado, y sin sesión válida se redirige a `/login`.
 */
export const instant = false;

export default async function AuthenticatedLayout({ children }: LayoutProps<"/">) {
  const user = await requireUser();

  return (
    <AppShell email={user.email} userMenu={<UserMenu email={user.email} />} logout={<LogoutButton />}>
      {children}
    </AppShell>
  );
}
