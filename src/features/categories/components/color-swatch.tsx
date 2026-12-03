import { cn } from "cn";

interface ColorSwatchProps {
  color: string;
  className?: string;
}

/**
 * Muestra de color decorativa (`aria-hidden`): el color nunca es el único identificador,
 * siempre va acompañado del nombre de la categoría o del color.
 */
export function ColorSwatch({ color, className }: ColorSwatchProps) {
  return (
    <span
      aria-hidden="true"
      className={cn("inline-block size-4 shrink-0 rounded-full ring-1 ring-foreground/15", className)}
      style={{ backgroundColor: color }}
    />
  );
}
