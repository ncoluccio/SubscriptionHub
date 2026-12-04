import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";

import { ThemeProvider } from "@/components/layout/theme-provider";
import { Toaster } from "@/components/ui/sonner";

import "./globals.css";

const geistSans = Geist({
  variable: "--font-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const DESCRIPTION =
  "Gestiona tus suscripciones personales y gastos recurrentes: gasto mensual y anual, próximas renovaciones, categorías e historial de pagos.";

/**
 * Metadata común (marca y enlaces compartidos). Solo textos genéricos del producto: las
 * páginas privadas no exponen datos financieros ni personales en su metadata y no se
 * indexan (`robots` del layout `(app)`). El icono es `src/app/icon.svg`.
 */
export const metadata: Metadata = {
  title: "SubscriptionHub",
  description: DESCRIPTION,
  applicationName: "SubscriptionHub",
  openGraph: {
    type: "website",
    siteName: "SubscriptionHub",
    title: "SubscriptionHub",
    description: DESCRIPTION,
    locale: "es_ES",
  },
  twitter: { card: "summary", title: "SubscriptionHub", description: DESCRIPTION },
};

/** Color de la barra del navegador en móvil según el tema del sistema (fondo de cada tema). */
export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f5f6fa" },
    { media: "(prefers-color-scheme: dark)", color: "#0b1120" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="es"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
          {children}
          <Toaster position="bottom-right" closeButton containerAriaLabel="Notificaciones" />
        </ThemeProvider>
      </body>
    </html>
  );
}
