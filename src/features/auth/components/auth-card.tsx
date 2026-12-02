import type { ReactNode } from "react";

import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";

interface AuthCardProps {
  title: string;
  description: string;
  children: ReactNode;
}

/** Tarjeta común de las pantallas de acceso; el título es el `h1` de la página. */
export function AuthCard({ title, description, children }: AuthCardProps) {
  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <h1 className="font-heading text-xl leading-snug font-semibold">{title}</h1>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

/** Marcador de posición mientras se carga el formulario (mismo alto aproximado). */
export function AuthFormSkeleton() {
  return <div aria-hidden="true" className="h-72 animate-pulse rounded-lg bg-muted/50" />;
}
