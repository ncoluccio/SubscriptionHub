import { WalletCards } from "lucide-react";

/** Layout de las pantallas públicas de acceso: marca y contenido centrado. */
export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-6 px-4 py-10 sm:px-6">
      <p className="flex items-center gap-2 text-lg font-semibold tracking-tight">
        <WalletCards aria-hidden="true" className="size-6 text-primary" />
        SubscriptionHub
      </p>
      <main className="flex w-full justify-center">{children}</main>
    </div>
  );
}
