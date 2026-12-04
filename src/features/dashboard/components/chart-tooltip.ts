/**
 * Lo que leen los tooltips personalizados de los gráficos de Recharts: si está activo y la
 * entrada de datos del elemento señalado (se comprueba su forma con un guard, sin `any`).
 */
export interface ChartTooltipProps {
  active?: boolean;
  payload?: ReadonlyArray<{ payload?: unknown }>;
}
