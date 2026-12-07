/**
 * Script de datos de demostración (`supabase/demo/seed-demo.sql`, etapa 10) y utilidades puras
 * con las que lo ejecuta la prueba de integración (`tests/integration/helpers/demo-seed.ts`).
 * Sin red, sin Docker y sin base de datos: la ejecución real está en
 * `tests/integration/demo-seed.test.ts`.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import {
  assertLocalDemoTarget,
  buildDemoEmailStatement,
  parseDemoSeedResult,
  quoteSqlLiteral,
  readProjectId,
  selectDbContainer,
} from "../integration/helpers/demo-seed";

const script = readFileSync(join(process.cwd(), "supabase", "demo", "seed-demo.sql"), "utf8");
/** SQL sin comentarios de línea (las prohibiciones se comprueban sobre el código, no sobre la ayuda). */
const code = script
  .split(/\r?\n/)
  .map((line) => line.replace(/--.*$/, ""))
  .join("\n")
  .toLowerCase();

describe("supabase/demo/seed-demo.sql", () => {
  it("documenta el email con `set local` en una sola transacción (no queda en la sesión, H3 etapa 10)", () => {
    expect(script).toContain("set local subscriptionhub.demo_email = ");
    expect(script).toContain("--single-transaction");
    expect(script).not.toMatch(/^--\s+(-c ")?set subscriptionhub\.demo_email/m);
  });

  it("no está en el seed de desarrollo ni en las migraciones", () => {
    const seed = readFileSync(join(process.cwd(), "supabase", "seed.sql"), "utf8");
    expect(seed).not.toContain("seed-demo");
    expect(seed).not.toContain("subscriptionhub_seed_demo");
  });

  it("no desactiva RLS, triggers ni restricciones y no borra datos", () => {
    expect(code).not.toMatch(/disable\s+row\s+level\s+security/);
    expect(code).not.toMatch(/no\s+force\s+row\s+level\s+security/);
    expect(code).not.toMatch(/disable\s+trigger/);
    expect(code).not.toMatch(/session_replication_role/);
    expect(code).not.toMatch(/drop\s+constraint/);
    expect(code).not.toMatch(/\bdelete\s+from\b/);
    expect(code).not.toMatch(/\btruncate\b/);
    expect(code).not.toMatch(/\bdrop\s+table\b/);
  });

  it("no usa service_role ni crea objetos permanentes", () => {
    expect(code).not.toContain("service_role");
    expect(code).toContain("create or replace function pg_temp.subscriptionhub_seed_demo");
    expect(code.match(/create\s+(or\s+replace\s+)?(function|table|view|trigger|schema)/g)).toHaveLength(1);
  });

  it("reutiliza el calendario y el registro de pagos de la aplicación", () => {
    expect(code).toContain("private.add_billing_period(");
    expect(code).toContain("public.register_subscription_payment(");
  });

  it("lee el email del parámetro de sesión y comprueba la cuenta antes de crear nada", () => {
    expect(code).toContain("current_setting('subscriptionhub.demo_email', true)");
    expect(code).toContain("demo: falta el email");
    expect(code).toContain("demo: no existe ninguna cuenta");
    expect(code).toMatch(/demo: hay %s cuentas/);
    expect(code).toContain("no está confirmada");
    expect(code.indexOf("no está confirmada")).toBeLessThan(code.indexOf("insert into public.categories"));
  });

  it("termina con una única sentencia que crea los datos (una sola transacción)", () => {
    const statements = code
      .split(/\$fn\$/)
      .at(-1)
      ?.split(";")
      .map((statement) => statement.trim())
      .filter(Boolean);
    expect(statements).toEqual([
      "select * from pg_temp.subscriptionhub_seed_demo(current_setting('subscriptionhub.demo_email', true))",
    ]);
  });
});

describe("utilidades de la prueba del script de demostración", () => {
  it("escapa las comillas simples de los literales SQL", () => {
    expect(quoteSqlLiteral("demo@example.test")).toBe("'demo@example.test'");
    expect(quoteSqlLiteral("o'brien@example.test")).toBe("'o''brien@example.test'");
    expect(buildDemoEmailStatement("x'@y")).toBe("set subscriptionhub.demo_email = 'x''@y'");
    expect(buildDemoEmailStatement("x'@y", "transaction")).toBe("set local subscriptionhub.demo_email = 'x''@y'");
  });

  it("lee el project_id de config.jsonc y falla si no existe", () => {
    expect(readProjectId('{\n  // comentario\n  "project_id": "subscriptionhub",\n}')).toBe("subscriptionhub");
    expect(() => readProjectId("{}")).toThrow(/project_id/);
    expect(readProjectId(readFileSync(join(process.cwd(), "supabase", "config.jsonc"), "utf8"))).toBe(
      "subscriptionhub",
    );
  });

  it("exige exactamente un contenedor de Postgres", () => {
    expect(selectDbContainer("supabase_db_subscriptionhub\n")).toBe("supabase_db_subscriptionhub");
    expect(selectDbContainer("otro\r\nsupabase_db_subscriptionhub\r\n")).toBe("supabase_db_subscriptionhub");
    expect(() => selectDbContainer("")).toThrow(/hay 0/);
    expect(() => selectDbContainer("supabase_db_a\nsupabase_db_b")).toThrow(/hay 2/);
  });

  it("interpreta la fila de resultado de psql", () => {
    expect(parseDemoSeedResult("\ncreado|Datos creados.|1|9|33\n")).toEqual({
      status: "creado",
      detail: "Datos creados.",
      categoriesAdded: 1,
      subscriptions: 9,
      payments: 33,
    });
    expect(parseDemoSeedResult("omitido|Nada.|0|9|33").status).toBe("omitido");
    expect(() => parseDemoSeedResult("")).toThrow(/inesperado/);
    expect(() => parseDemoSeedResult("otro|x|0|0|0")).toThrow(/Estado inesperado/);
    expect(() => parseDemoSeedResult("creado|x|-1|0|0")).toThrow(/Recuento/);
  });

  it("solo admite el Supabase local del stack de la CLI", () => {
    const local = {
      supabaseUrl: "http://127.0.0.1:54321",
      publishableKey: "clave",
      target: "local",
    } as const;
    expect(() => assertLocalDemoTarget(local, () => ({ ok: true, apiUrl: "http://localhost:54321" }))).not.toThrow();
    expect(() => assertLocalDemoTarget(local, () => ({ ok: true, apiUrl: "http://127.0.0.1:55321" }))).toThrow(
      /no es el destino/,
    );
    expect(() => assertLocalDemoTarget(local, () => ({ ok: false, reason: "sin stack" }))).toThrow(/sin stack/);
    expect(() =>
      assertLocalDemoTarget(
        { ...local, supabaseUrl: "https://abcdefghijklmnopqrst.supabase.co", target: "remote" },
        () => ({
          ok: true,
          apiUrl: "http://127.0.0.1:54321",
        }),
      ),
    ).toThrow(/solo se prueba contra el Supabase local/);
  });
});
