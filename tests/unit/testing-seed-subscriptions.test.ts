/**
 * Regresión H1 etapa 5 (Testing, iteración 1): las suscripciones del seed deben cumplir
 * la regla de la aplicación desde la etapa 5 (RN-05 «Etapa 5», ARCHITECTURE §11.3,
 * decisión 2 del Orchestrator): la próxima renovación es POSTERIOR a la fecha de inicio
 * (n ≥ 1) y está en el calendario de su periodicidad. Si no, el formulario de edición las
 * rechaza aunque el usuario solo cambie el nombre (la BD admite n = 0, la app no).
 */
import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { updateSubscriptionSchema } from "@/features/subscriptions/schemas";
import { BILLING_CYCLES, isOnBillingCalendar, type BillingCycle } from "@/lib/domain/billing";

const SEED_PATH = path.resolve(__dirname, "../../supabase/seed.sql");

interface SeedSubscription {
  name: string;
  cycle: BillingCycle;
  startDate: string;
  nextBillingDate: string;
}

/** Filas de `values` de las suscripciones del seed (nombre, periodicidad, inicio y próxima renovación). */
function readSeedSubscriptions(): SeedSubscription[] {
  const sql = readFileSync(SEED_PATH, "utf8");
  const pattern =
    /'([^']+)',\s*(?:null|'(?:[^']|'')*'),\s*(?:null|'[^']*'),\s*[\d.]+,\s*'(monthly|quarterly|semiannual|yearly)',\s*'(?:active|paused|cancelled)',\s*'(\d{4}-\d{2}-\d{2})'::date,\s*'(\d{4}-\d{2}-\d{2})'::date/g;
  return [...sql.matchAll(pattern)].map((match) => ({
    name: match[1],
    cycle: BILLING_CYCLES.find((cycle) => cycle === match[2]) ?? "monthly",
    startDate: match[3],
    nextBillingDate: match[4],
  }));
}

describe("Testing etapa 5: datos del seed coherentes con las reglas de la aplicación", () => {
  const rows = readSeedSubscriptions();

  it("lee todas las suscripciones del seed (8 de Ana y 5 de Bruno)", () => {
    expect(rows).toHaveLength(13);
  });

  it("toda próxima renovación del seed es posterior al inicio y está en su calendario (n ≥ 1)", () => {
    const invalid = rows
      .filter((row) => !isOnBillingCalendar(row.startDate, row.cycle, row.nextBillingDate))
      .map((row) => `${row.name}: inicio ${row.startDate}, próxima ${row.nextBillingDate}`);
    expect(invalid).toEqual([]);
  });

  it("toda suscripción del seed se puede guardar sin cambios con el esquema de edición", () => {
    const rejected = rows
      .filter(
        (row) =>
          !updateSubscriptionSchema.safeParse({
            id: "00000000-0000-4000-8000-000000000000",
            name: row.name,
            description: "",
            websiteUrl: "",
            amount: "10,00",
            billingCycle: row.cycle,
            status: "active",
            categoryId: "none",
            startDate: row.startDate,
            nextBillingDate: row.nextBillingDate,
          }).success,
      )
      .map((row) => row.name);
    expect(rejected).toEqual([]);
  });
});
