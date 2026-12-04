import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import { requireUser } from "@/features/auth/session";
import { PaymentCategoryLabel } from "@/features/payments/components/payment-list";
import { PaymentsError } from "@/features/payments/components/payments-error";
import { PAYMENTS_PATH, paymentPath } from "@/features/payments/filters";
import { getPaymentDetail } from "@/features/payments/queries";
import { formatDate, todayInMadrid } from "@/lib/domain/dates";
import { formatEUR } from "@/lib/domain/money";

export const metadata: Metadata = { title: "Detalle del pago · SubscriptionHub" };

/** Ruta bloqueante: verifica la sesión antes de renderizar (ver dashboard/page.tsx, issue #9). */
export const instant = false;

const registeredAtFormatter = new Intl.DateTimeFormat("es-ES", {
  timeZone: "Europe/Madrid",
  hour: "2-digit",
  minute: "2-digit",
});

/** Fecha y hora de registro en Europe/Madrid (`dd/mm/aaaa, hh:mm`). */
function formatRegisteredAt(createdAt: string): string {
  const date = new Date(createdAt);
  return `${formatDate(todayInMadrid(date))}, ${registeredAtFormatter.format(date)}`;
}

/**
 * Detalle de un pago propio (RF-04). Una id inexistente, mal formada o de otro usuario
 * (RLS lo oculta) responde igual con `notFound()`: «Pago no encontrado», sin revelar si
 * existe (con streaming, HTTP 200 + `noindex`, como el detalle de suscripción, §11.8).
 */
export default async function PaymentDetailPage({ params }: PageProps<"/payments/[id]">) {
  const { id } = await params;
  // Verificación en el servidor también en la página (el layout y el proxy no son la única barrera).
  const user = await requireUser(paymentPath(id));
  const result = await getPaymentDetail(user.id, id);
  if (!result.ok) {
    return (
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
        <h1 className="text-2xl font-semibold tracking-tight">Pago</h1>
        <PaymentsError message={result.error} />
      </div>
    );
  }
  if (!result.data) notFound();

  const payment = result.data;

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <Link
        href={PAYMENTS_PATH}
        className="inline-flex items-center gap-1.5 self-start text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft aria-hidden="true" className="size-4" />
        Volver al historial de pagos
      </Link>
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight break-words">Pago de {payment.subscription.name}</h1>
        <p className="text-sm text-muted-foreground">
          {formatEUR(payment.amountCents)} pagados el {formatDate(payment.paymentDate)}.
        </p>
      </header>

      <section
        aria-labelledby="payment-data-heading"
        className="rounded-xl bg-card p-4 text-card-foreground shadow-card ring-1 ring-foreground/10"
      >
        <h2 id="payment-data-heading" className="mb-3 font-medium">
          Datos del pago
        </h2>
        <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
          <Item label="Suscripción">
            <Link
              href={`/subscriptions/${payment.subscription.id}`}
              className="break-words underline underline-offset-3"
            >
              {payment.subscription.name}
            </Link>
          </Item>
          <Item label="Categoría actual">
            <PaymentCategoryLabel category={payment.subscription.category} />
          </Item>
          <Item label="Importe pagado">{formatEUR(payment.amountCents)}</Item>
          <Item label="Fecha de pago">{formatDate(payment.paymentDate)}</Item>
          <Item label="Renovación abonada">{formatDate(payment.billingPeriod)}</Item>
          <Item label="Registrado el">{formatRegisteredAt(payment.createdAt)}</Item>
          <Item label="Observaciones" wide>
            <span className="whitespace-pre-line">{payment.notes ?? "—"}</span>
          </Item>
        </dl>
      </section>
    </div>
  );
}

function Item({ label, wide = false, children }: { label: string; wide?: boolean; children: ReactNode }) {
  return (
    <div className={wide ? "flex min-w-0 flex-col gap-0.5 sm:col-span-2" : "flex min-w-0 flex-col gap-0.5"}>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words">{children}</dd>
    </div>
  );
}
