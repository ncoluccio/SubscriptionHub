import { Construction } from "lucide-react";

import { EmptyState } from "./empty-state";

interface PlaceholderPageProps {
  title: string;
  stage: number;
  description: string;
}

/** Página provisional, claramente identificada, de una sección aún no implementada. */
export function PlaceholderPage({ title, stage, description }: PlaceholderPageProps) {
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        <p className="text-sm text-muted-foreground">{description}</p>
      </header>
      <EmptyState
        icon={Construction}
        title="Página provisional"
        description={`Esta sección está en construcción y estará disponible en la etapa ${stage}.`}
      />
    </div>
  );
}
