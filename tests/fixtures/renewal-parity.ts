/**
 * Fixture compartido de la PARIDAD TS/SQL del avance de la renovación tras un pago
 * (etapa 6, ARCHITECTURE §12.10).
 *
 * La próxima renovación tras registrar un pago la decide la BD
 * (`private.add_billing_period`, dentro de `register_subscription_payment`) y el cliente
 * la previsualiza con `nextBillingDateAfter` (`src/lib/domain/billing.ts`). Ambas deben dar
 * siempre el mismo resultado. Este fixture es la única fuente de los casos:
 *
 * - `tests/unit/domain-renewal-after-payment.test.ts` comprueba la función de TypeScript
 *   (casos explícitos y cadenas contra el calendario `getRenewalDate`).
 * - `tests/integration/payments-renewal-parity.test.ts` evalúa la función SQL en el
 *   Supabase LOCAL (`supabase db query`, con la guardia) con los mismos casos y cadenas y
 *   exige el mismo resultado que TypeScript.
 *
 * Si cambia una de las dos funciones, los dos tests usan estos mismos datos: cualquier
 * divergencia hace fallar la integración.
 */
import { BILLING_CYCLES, getAnchorDay, nextBillingDateAfter, type BillingCycle } from "@/lib/domain/billing";
import { daysInMonth, type IsoDate } from "@/lib/domain/dates";

export interface RenewalParityCase {
  /** Renovación abonada (periodo del pago). */
  period: IsoDate;
  cycle: BillingCycle;
  anchorDay: number;
  /** Renovación siguiente esperada. */
  expected: IsoDate;
}

/**
 * Casos explícitos (valor esperado escrito a mano): días 28–31, febrero en años bisiestos
 * (2024, 2028, 2000) y no bisiestos (2026, 2100), cambios de año y las 4 periodicidades.
 */
export const RENEWAL_PARITY_EXPECTED: readonly RenewalParityCase[] = [
  // Mensual, ancla 31: 31/01 → 28/02 → 31/03 (no se queda en 28).
  { period: "2026-01-31", cycle: "monthly", anchorDay: 31, expected: "2026-02-28" },
  { period: "2026-02-28", cycle: "monthly", anchorDay: 31, expected: "2026-03-31" },
  { period: "2026-03-31", cycle: "monthly", anchorDay: 31, expected: "2026-04-30" },
  { period: "2026-04-30", cycle: "monthly", anchorDay: 31, expected: "2026-05-31" },
  // Bisiesto: 31/01/2028 → 29/02/2028 → 31/03/2028.
  { period: "2028-01-31", cycle: "monthly", anchorDay: 31, expected: "2028-02-29" },
  { period: "2028-02-29", cycle: "monthly", anchorDay: 31, expected: "2028-03-31" },
  { period: "2028-01-30", cycle: "monthly", anchorDay: 30, expected: "2028-02-29" },
  { period: "2028-01-29", cycle: "monthly", anchorDay: 29, expected: "2028-02-29" },
  { period: "2026-01-29", cycle: "monthly", anchorDay: 29, expected: "2026-02-28" },
  { period: "2026-02-28", cycle: "monthly", anchorDay: 29, expected: "2026-03-29" },
  { period: "2026-01-28", cycle: "monthly", anchorDay: 28, expected: "2026-02-28" },
  { period: "2026-02-28", cycle: "monthly", anchorDay: 28, expected: "2026-03-28" },
  // 2000 es bisiesto (divisible entre 400); 2100 no (divisible entre 100).
  { period: "2000-01-31", cycle: "monthly", anchorDay: 31, expected: "2000-02-29" },
  { period: "2100-01-31", cycle: "monthly", anchorDay: 31, expected: "2100-02-28" },
  // Cambio de año.
  { period: "2026-12-31", cycle: "monthly", anchorDay: 31, expected: "2027-01-31" },
  { period: "2026-12-15", cycle: "monthly", anchorDay: 15, expected: "2027-01-15" },
  { period: "2026-11-30", cycle: "quarterly", anchorDay: 30, expected: "2027-02-28" },
  { period: "2027-11-30", cycle: "quarterly", anchorDay: 31, expected: "2028-02-29" },
  { period: "2026-12-31", cycle: "quarterly", anchorDay: 31, expected: "2027-03-31" },
  { period: "2026-08-31", cycle: "semiannual", anchorDay: 31, expected: "2027-02-28" },
  { period: "2027-02-28", cycle: "semiannual", anchorDay: 31, expected: "2027-08-31" },
  { period: "2026-12-31", cycle: "semiannual", anchorDay: 31, expected: "2027-06-30" },
  // Anual desde un 29/02.
  { period: "2024-02-29", cycle: "yearly", anchorDay: 29, expected: "2025-02-28" },
  { period: "2027-02-28", cycle: "yearly", anchorDay: 29, expected: "2028-02-29" },
  { period: "2026-12-31", cycle: "yearly", anchorDay: 31, expected: "2027-12-31" },
  { period: "2099-02-28", cycle: "yearly", anchorDay: 29, expected: "2100-02-28" },
  // Día intermedio: el ancla coincide con el día del periodo.
  { period: "2026-05-10", cycle: "quarterly", anchorDay: 10, expected: "2026-08-10" },
];

/** Iteraciones encadenadas desde cada fecha de inicio (renovaciones n = 1…14). */
export const RENEWAL_PARITY_ITERATIONS = 14;

/**
 * Fechas de inicio de las cadenas: días 28–31 de enero, febrero, agosto, noviembre y
 * diciembre en años no bisiestos (2026, 2099), bisiestos (2024, 2028) y en 1999 (la
 * cadena cruza el 29/02/2000). Con las 4 periodicidades y 14 iteraciones cubren fines de
 * mes, febreros bisiestos y no bisiestos y cambios de año.
 */
export const RENEWAL_PARITY_START_DATES: readonly IsoDate[] = buildStartDates();

function buildStartDates(): IsoDate[] {
  const dates: IsoDate[] = [];
  for (const year of [1999, 2024, 2026, 2028, 2099]) {
    for (const month of [1, 2, 8, 11, 12]) {
      for (const day of [28, 29, 30, 31]) {
        if (day <= daysInMonth(year, month)) {
          dates.push(`${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`);
        }
      }
    }
  }
  return dates;
}

export interface RenewalChainStep {
  startDate: IsoDate;
  cycle: BillingCycle;
  /** Número de renovación (1…RENEWAL_PARITY_ITERATIONS). */
  n: number;
  period: IsoDate;
}

/**
 * Cadenas con TypeScript: desde cada inicio, aplica `nextBillingDateAfter` con el ancla
 * (día del inicio) tantas veces como `RENEWAL_PARITY_ITERATIONS`, como hace la BD con cada
 * pago registrado.
 */
export function buildTsRenewalChains(): RenewalChainStep[] {
  const steps: RenewalChainStep[] = [];
  for (const startDate of RENEWAL_PARITY_START_DATES) {
    const anchorDay = getAnchorDay(startDate);
    for (const cycle of BILLING_CYCLES) {
      let period = startDate;
      for (let n = 1; n <= RENEWAL_PARITY_ITERATIONS; n += 1) {
        period = nextBillingDateAfter(period, cycle, anchorDay);
        steps.push({ startDate, cycle, n, period });
      }
    }
  }
  return steps;
}

/** Clave estable de un paso de cadena (para comparar TS y SQL). */
export function chainKey(step: Pick<RenewalChainStep, "startDate" | "cycle" | "n">): string {
  return `${step.startDate}|${step.cycle}|${step.n}`;
}

/**
 * SQL (constante, sin datos del usuario) que calcula las mismas cadenas con
 * `private.add_billing_period` y los casos explícitos. Solo se ejecuta como `postgres` en
 * el Supabase local (pgTAP/CLI), nunca con la API. Devuelve filas
 * `{ kind, start_date, cycle, n, period }` con las fechas como texto `YYYY-MM-DD`.
 */
export function buildSqlRenewalParityQuery(): string {
  const starts = RENEWAL_PARITY_START_DATES.map((date) => `('${date}'::date)`).join(", ");
  const explicit = RENEWAL_PARITY_EXPECTED.map(
    (item, index) => `(${index}, '${item.period}'::date, '${item.cycle}'::public.billing_cycle, ${item.anchorDay})`,
  ).join(", ");
  return [
    "with recursive",
    `starts (start_date) as (values ${starts}),`,
    "cycles (cycle) as (select unnest(enum_range(null::public.billing_cycle))),",
    "chain (start_date, cycle, n, period) as (",
    "  select s.start_date, c.cycle, 0, s.start_date from starts s cross join cycles c",
    "  union all",
    "  select ch.start_date, ch.cycle, ch.n + 1,",
    "         private.add_billing_period(ch.period, ch.cycle, extract(day from ch.start_date)::smallint)",
    `  from chain ch where ch.n < ${RENEWAL_PARITY_ITERATIONS}`,
    "),",
    `explicit (idx, period, cycle, anchor_day) as (values ${explicit})`,
    "select 'chain' as kind, start_date::text as start_date, cycle::text as cycle, n, period::text as period",
    "  from chain where n > 0",
    "union all",
    "select 'explicit', period::text, cycle::text, idx,",
    "       private.add_billing_period(period, cycle, anchor_day::smallint)::text",
    "  from explicit",
  ].join("\n");
}
