"use client";

import { CircleCheckIcon, InfoIcon, Loader2Icon, OctagonXIcon, TriangleAlertIcon } from "lucide-react";
import { useTheme } from "next-themes";
import type { CSSProperties } from "react";
import { Toaster as Sonner, type ToasterProps } from "sonner";

/** Variables CSS de Sonner enlazadas a los tokens de diseño. */
const TOASTER_STYLE: CSSProperties & Record<`--${string}`, string> = {
  "--normal-bg": "var(--popover)",
  "--normal-text": "var(--popover-foreground)",
  "--normal-border": "var(--border)",
  "--border-radius": "var(--radius)",
};

const THEMES: Readonly<Record<string, ToasterProps["theme"]>> = { light: "light", dark: "dark", system: "system" };

/**
 * Contenedor de notificaciones (Sonner, componente de shadcn/ui adaptado): sigue el tema de
 * la aplicación y usa los tokens de diseño. Un único `<Toaster>` en el layout raíz.
 */
function Toaster(props: ToasterProps) {
  const { theme } = useTheme();

  return (
    <Sonner
      theme={THEMES[theme ?? "system"] ?? "system"}
      className="toaster group"
      icons={{
        success: <CircleCheckIcon aria-hidden="true" className="size-4 text-success" />,
        info: <InfoIcon aria-hidden="true" className="size-4 text-info" />,
        warning: <TriangleAlertIcon aria-hidden="true" className="size-4 text-warning" />,
        error: <OctagonXIcon aria-hidden="true" className="size-4 text-destructive" />,
        loading: <Loader2Icon aria-hidden="true" className="size-4 animate-spin" />,
      }}
      style={TOASTER_STYLE}
      toastOptions={{ classNames: { toast: "cn-toast shadow-lg" }, closeButtonAriaLabel: "Cerrar notificación" }}
      {...props}
    />
  );
}

export { Toaster };
