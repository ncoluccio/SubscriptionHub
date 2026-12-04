"use client";

import { ThemeProvider as NextThemesProvider } from "next-themes";
import type { ComponentProps } from "react";

/**
 * `next-themes` aplica el tema antes del primer pintado con un `<script>` en línea. Solo
 * sirve en el HTML del servidor: un `<script>` creado por React en el cliente nunca se
 * ejecuta (en el cliente el tema lo aplica el propio proveedor), y React 19 lo avisa con
 * «Encountered a script tag while rendering React component» cada vez que lo crea.
 *
 * Ocurre cuando el árbol se renderiza en el cliente sin hidratar: en `next dev`, un
 * `notFound()` antes de enviar la respuesta devuelve el documento de recuperación de Next
 * (`<html id="__next_error__">`, HTTP 404) y el cliente lo pinta con `createRoot` (issue
 * #23; next-themes #385 y #397). Por eso el script se declara como bloque de datos
 * (`type="text/plain"`) solo en el cliente, que es lo que React no avisa: en el servidor
 * sigue siendo ejecutable y la hidratación no cambia (el script ya lleva
 * `suppressHydrationWarning`).
 */
const THEME_SCRIPT_PROPS: ComponentProps<typeof NextThemesProvider>["scriptProps"] =
  typeof window === "undefined" ? undefined : { type: "text/plain" };

export function ThemeProvider(props: ComponentProps<typeof NextThemesProvider>) {
  return <NextThemesProvider scriptProps={THEME_SCRIPT_PROPS} {...props} />;
}
