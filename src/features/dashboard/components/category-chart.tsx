"use client";

import { PieChart as PieChartIcon } from "lucide-react";
import { Pie, PieChart, Tooltip } from "recharts";

import { ColorSwatch } from "@/features/categories/components/color-swatch";

import type { CategoryChartView, CategorySliceView } from "../model";

import type { ChartTooltipProps } from "./chart-tooltip";
import { DashboardSection } from "./dashboard-section";

const CHART_SIZE = 180;

function isSlice(value: unknown): value is CategorySliceView {
  return typeof value === "object" && value !== null && "key" in value && "monthly" in value && "percent" in value;
}

function SliceTooltip({ active, payload }: ChartTooltipProps) {
  const slice = payload?.[0]?.payload;
  if (!active || !isSlice(slice)) return null;
  return (
    <div className="rounded-lg bg-popover px-3 py-2 text-xs text-popover-foreground shadow-md ring-1 ring-foreground/10">
      <p className="flex items-center gap-1.5 font-medium">
        <ColorSwatch color={slice.color} className="size-3" />
        {slice.name}
      </p>
      <p className="tabular-nums">
        {slice.monthly} / mes · {slice.percent}
      </p>
    </div>
  );
}

/**
 * Gasto mensual estimado por categoría (RF-05.5): dona de Recharts con el color de cada
 * categoría («Sin categoría» en su gris reservado) y, como leyenda y alternativa accesible,
 * una tabla con nombre, importe mensual y porcentaje (el color nunca va solo). El gráfico es
 * decorativo para los lectores de pantalla (`aria-hidden`): la tabla tiene los mismos datos.
 * Tamaño fijo: no depende de medir el contenedor (sin avisos de tamaño 0 de Recharts).
 */
export function CategoryChart({ data }: { data: CategoryChartView }) {
  const chartData = data.slices.map((slice) => ({ ...slice, fill: slice.color }));

  return (
    <DashboardSection
      id="dashboard-categories"
      title="Gasto mensual por categoría"
      description="Estimado con las suscripciones activas: coste anual de cada categoría dividido entre 12."
    >
      {data.slices.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed px-4 py-8 text-center">
          <PieChartIcon aria-hidden="true" className="size-6 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">
            No tienes suscripciones activas: el gasto por categoría aparecerá cuando actives alguna.
          </p>
        </div>
      ) : (
        // Consulta de contenedor: la dona va al lado de la tabla solo si la tarjeta es ancha
        // (≥ 36 rem); en dos columnas (xl) o en móvil se apila y la tabla nunca se recorta.
        <div className="@container">
          <div className="flex flex-col items-center gap-4 @xl:flex-row @xl:items-start">
            <div aria-hidden="true" className="shrink-0" style={{ width: CHART_SIZE, height: CHART_SIZE }}>
              <PieChart width={CHART_SIZE} height={CHART_SIZE} accessibilityLayer={false}>
                <Pie
                  data={chartData}
                  dataKey="value"
                  nameKey="name"
                  innerRadius="55%"
                  outerRadius="95%"
                  paddingAngle={data.slices.length > 1 ? 1 : 0}
                  stroke="var(--card)"
                  isAnimationActive={false}
                  // Gráfico decorativo (`aria-hidden`): sin foco de teclado; la tabla tiene los datos.
                  rootTabIndex={-1}
                />
                <Tooltip content={SliceTooltip} />
              </PieChart>
            </div>
            <div className="w-full min-w-0 overflow-x-auto">
              <table className="w-full text-sm">
                <caption className="sr-only">Gasto mensual estimado por categoría</caption>
                <thead>
                  <tr className="text-left text-xs text-muted-foreground">
                    <th scope="col" className="py-1 pr-2 font-medium">
                      Categoría
                    </th>
                    <th scope="col" className="py-1 pr-2 text-right font-medium">
                      Mensual
                    </th>
                    <th scope="col" className="py-1 pr-2 text-right font-medium">
                      Anual
                    </th>
                    <th scope="col" className="py-1 text-right font-medium">
                      %
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {data.slices.map((slice) => (
                    <tr key={slice.key} className="border-t border-border/60">
                      <th scope="row" className="py-1.5 pr-2 text-left font-normal">
                        <span className="inline-flex min-w-0 items-center gap-1.5">
                          <ColorSwatch color={slice.color} className="size-3" />
                          <span className="break-words">{slice.name}</span>
                        </span>
                      </th>
                      <td className="py-1.5 pr-2 text-right whitespace-nowrap tabular-nums">{slice.monthly}</td>
                      <td className="py-1.5 pr-2 text-right whitespace-nowrap tabular-nums">{slice.annual}</td>
                      <td className="py-1.5 text-right whitespace-nowrap tabular-nums">{slice.percent}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t font-medium">
                    <th scope="row" className="py-1.5 pr-2 text-left">
                      Total
                    </th>
                    <td className="py-1.5 pr-2 text-right whitespace-nowrap tabular-nums">{data.totalMonthly}</td>
                    <td className="py-1.5 pr-2 text-right whitespace-nowrap tabular-nums">{data.totalAnnual}</td>
                    <td className="py-1.5 text-right whitespace-nowrap tabular-nums">{data.totalPercent}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        </div>
      )}
      {data.slices.length > 0 ? (
        <p className="text-xs text-muted-foreground">
          Cada importe y porcentaje se redondea por separado, así que su suma puede diferir ligeramente del total o del
          100 %. El total ({data.totalMonthly} al mes, {data.totalAnnual} al año) es la referencia.
        </p>
      ) : null}
    </DashboardSection>
  );
}
