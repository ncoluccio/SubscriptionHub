import { CalendarClock, ChartPie, CreditCard, Tags, type LucideIcon } from "lucide-react";

const features: { icon: LucideIcon; title: string; description: string }[] = [
  {
    icon: CreditCard,
    title: "Suscripciones",
    description: "Registra tus servicios con su importe, periodicidad y estado.",
  },
  {
    icon: CalendarClock,
    title: "Próximas renovaciones",
    description: "Consulta qué se renueva en los próximos 30 días.",
  },
  {
    icon: Tags,
    title: "Categorías",
    description: "Organiza tus gastos con categorías personalizadas.",
  },
  {
    icon: ChartPie,
    title: "Gasto mensual y anual",
    description: "Visualiza cuánto gastas en total y por categoría.",
  },
];

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center gap-10 px-4 py-16 sm:px-6">
      <header className="flex flex-col gap-4">
        <p className="text-sm font-medium text-muted-foreground">Aplicación en construcción</p>
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">SubscriptionHub</h1>
        <p className="text-lg text-muted-foreground">
          Gestiona tus suscripciones personales y gastos recurrentes en un solo lugar.
        </p>
      </header>
      <section aria-labelledby="features-heading" className="flex flex-col gap-4">
        <h2 id="features-heading" className="text-xl font-semibold">
          Funcionalidades previstas
        </h2>
        <ul className="grid gap-4 sm:grid-cols-2">
          {features.map(({ icon: Icon, title, description }) => (
            <li key={title} className="flex gap-3 rounded-lg border bg-card p-4 text-card-foreground">
              <Icon aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
              <div className="flex flex-col gap-1">
                <h3 className="font-medium">{title}</h3>
                <p className="text-sm text-muted-foreground">{description}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
