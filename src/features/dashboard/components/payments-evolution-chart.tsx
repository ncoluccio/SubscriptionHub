"use client";

import { useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { EVOLUTION_PERIODS, type EvolutionPeriod } from "@/lib/domain/dashboard";
import { formatEUR } from "@/lib/domain/money";
import { Button } from "@/components/ui/button";

import type { EvolutionView, MonthBarView } from "../model";

import type { ChartTooltipProps } from "./chart-tooltip";
import { DashboardSection } from "./dashboard-section";

const CHART_HEIGHT = 240;

function isMonthBar(value: unknown): value is MonthBarView {
  return typeof value === "object" && value !== null && "key" in value && "long" in value && "amount" in value;
}

function MonthTooltip({ active, payload }: ChartTooltipProps) {
  const month = payload?.[0]?.payload;
  if (!active || !isMonthBar(month)) return null;
  return (
    <div className="rounded-lg bg-popover px-3 py-2 text-xs text-popover-foreground shadow-md ring-1 ring-foreground/10">
      <p className="font-medium first-letter:uppercase">{month.long}</p>
      <p className="tabular-nums">
        {month.amount} · {month.payments}
      </p>
    </div>
  );
}

/**
 * Evolución de los pagos REALES registrados por mes natural (importe histórico, de
 * suscripciones en cualquier estado): barras de Recharts de los últimos 6 o 12 meses, con 0
 * en los meses sin pagos y el mes actual rotulado «en curso». No proyecta nada futuro. El
 * selector es estado de cliente y no cambia los indicadores. La tabla (solo para lectores de
 * pantalla) tiene los mismos datos que el gráfico, que es decorativo (`aria-hidden`).
 */
export function PaymentsEvolutionChart({ data }: { data: EvolutionView }) {
  const [period, setPeriod] = useState<EvolutionPeriod>(6);
  const months = data.periods[period];
  const chartData = months.map((month) => ({
    ...month,
    fill: month.current ? "var(--chart-highlight)" : "var(--chart-muted)",
  }));
  const current = months.find((month) => month.current);

  return (
    <DashboardSection
      id="dashboard-evolution"
      title="Evolución de pagos registrados"
      description={`Pagos reales por mes, según su fecha de pago. Total de los últimos ${period} meses: ${data.totals[period]}.`}
      action={
        <div role="group" aria-label="Periodo de la evolución" className="flex gap-1 rounded-lg bg-muted p-1">
          {EVOLUTION_PERIODS.map((option) => (
            <Button
              key={option}
              type="button"
              size="sm"
              variant={option === period ? "default" : "ghost"}
              aria-pressed={option === period}
              onClick={() => setPeriod(option)}
              className="min-h-8 px-3"
            >
              {option} meses
            </Button>
          ))}
        </div>
      }
    >
      <div aria-hidden="true" className="w-full min-w-0" style={{ height: CHART_HEIGHT }}>
        <ResponsiveContainer width="100%" height={CHART_HEIGHT}>
          <BarChart data={chartData} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} accessibilityLayer={false}>
            <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="var(--border)" />
            <XAxis
              dataKey="short"
              tickLine={false}
              axisLine={false}
              interval={0}
              tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
              height={period === 12 ? 44 : 24}
              angle={period === 12 ? -45 : 0}
              textAnchor={period === 12 ? "end" : "middle"}
            />
            <YAxis
              tickLine={false}
              axisLine={false}
              width={72}
              tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
              tickFormatter={(value: number) => formatEUR(value)}
              allowDecimals={false}
            />
            <Tooltip content={MonthTooltip} cursor={{ fill: "var(--muted)" }} />
            <Bar dataKey="value" radius={[4, 4, 0, 0]} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      {current ? (
        <p className="text-xs text-muted-foreground">
          La barra resaltada es {current.long}: sus pagos pueden aumentar hasta fin de mes.
        </p>
      ) : null}
      {/* Las tablas no respetan la anchura de 1 px de `sr-only`: se oculta su contenedor. */}
      <div className="sr-only">
        <table>
          <caption>Pagos registrados por mes (últimos {period} meses)</caption>
          <thead>
            <tr>
              <th scope="col">Mes</th>
              <th scope="col">Pagado</th>
              <th scope="col">Pagos</th>
            </tr>
          </thead>
          <tbody>
            {months.map((month) => (
              <tr key={month.key}>
                <th scope="row">{month.long}</th>
                <td>{month.amount}</td>
                <td>{month.payments}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </DashboardSection>
  );
}
