import { Brand } from "@/components/layout/brand";
import { ThemeToggle } from "@/components/layout/theme-toggle";

/** Layout de las pantallas públicas de acceso: marca, selector de tema y contenido centrado. */
export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="relative flex flex-1 flex-col items-center justify-center gap-6 px-4 py-10 sm:px-6">
      <div className="absolute top-3 right-3 sm:top-4 sm:right-4">
        <ThemeToggle />
      </div>
      <p className="text-lg">
        <Brand />
      </p>
      <main className="flex w-full justify-center">{children}</main>
      <p className="text-center text-xs text-muted-foreground">
        Tus suscripciones, gastos recurrentes y renovaciones en un solo lugar.
      </p>
    </div>
  );
}
