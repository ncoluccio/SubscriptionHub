import type { Metadata } from "next";
import { Suspense } from "react";

import { requireUser } from "@/features/auth/session";
import { DashboardError } from "@/features/dashboard/components/dashboard-error";
import { DashboardHeader } from "@/features/dashboard/components/dashboard-header";
import { DashboardSkeleton } from "@/features/dashboard/components/dashboard-skeleton";
import { DashboardView } from "@/features/dashboard/components/dashboard-view";
import { DASHBOARD_PATH, greetingName } from "@/features/dashboard/labels";
import { buildDashboardModel } from "@/features/dashboard/model";
import { getDashboardData } from "@/features/dashboard/queries";
import { formatLongDate, todayInMadrid, type IsoDate } from "@/lib/domain/dates";

export const metadata: Metadata = { title: "Dashboard · SubscriptionHub" };

/**
 * Ruta bloqueante, como el layout `(app)`: la página verifica la identidad en el servidor
 * (`requireUser`) antes de renderizar nada privado, así que ni se prerenderiza ni es
 * instantánea. El `instant = false` del layout solo cubre las navegaciones que entran en
 * `(app)` desde fuera; las navegaciones entre páginas hermanas (barra lateral) se validan
 * por separado y necesitan la declaración en cada página (issue #9, ARCHITECTURE §4.5).
 * Es dinámica por petición (sesión en cookies): no hay caché compartida entre usuarios.
 */
export const instant = false;

interface HeaderInfo {
  greeting: string | null;
  todayLabel: string;
  today: IsoDate;
}

/**
 * Dashboard (RF-05, ARCHITECTURE §13). La identidad se verifica en el servidor antes de
 * renderizar nada; los datos se leen en un Server Component con la sesión del usuario (RLS)
 * y se transforman en el servidor (`buildDashboardModel`); mientras llegan, un esqueleto con
 * las mismas dimensiones.
 */
export default async function DashboardPage() {
  // Verificación en el servidor también en la página (el layout y el proxy no son la única barrera).
  const user = await requireUser(DASHBOARD_PATH);
  // «Hoy» en Europe/Madrid (RN-08), una sola vez por petición y tras leer la sesión.
  const today = todayInMadrid();
  // En una sesión demo (anónima, sin email) el saludo es solo «Hola.».
  const greeting = user.isAnonymous ? null : greetingName(user.email);
  const header: HeaderInfo = { greeting, todayLabel: formatLongDate(today), today };

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <Suspense
        fallback={<DashboardSkeleton greeting={header.greeting} todayLabel={header.todayLabel} todayIso={today} />}
      >
        <DashboardContent userId={user.id} header={header} />
      </Suspense>
    </div>
  );
}

async function DashboardContent({ userId, header }: { userId: string; header: HeaderInfo }) {
  const result = await getDashboardData(userId, header.today);
  if (!result.ok) {
    return (
      <div className="flex flex-col gap-6">
        <DashboardHeader
          greeting={header.greeting}
          todayLabel={header.todayLabel}
          todayIso={header.today}
          action={null}
        />
        <DashboardError message={result.error} />
      </div>
    );
  }
  return (
    <DashboardView
      model={buildDashboardModel(result.data, header.today)}
      greeting={header.greeting}
      todayLabel={header.todayLabel}
      today={header.today}
    />
  );
}
