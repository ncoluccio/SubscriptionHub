/**
 * Testing, etapa 10 (iteración 1): verificación independiente del script de datos de
 * demostración (`supabase/demo/seed-demo.sql`) contra el Supabase LOCAL, como `postgres` con
 * el psql del contenedor (igual que `demo-seed.test.ts`, con sus mismas guardias de destino).
 *
 * 1. Concurrencia: varias ejecuciones simultáneas sobre la misma cuenta crean los datos una
 *    sola vez (una «creado», el resto «omitido») y sin duplicados.
 * 2. Robustez ante la fecha de ejecución: el script se evalúa con distintos «hoy» (bisiesto,
 *    fines de mes, cambio de año). Para simularlo se sustituye SOLO la línea que calcula
 *    `v_today` por un parámetro (el resto del script es el real); cada fecha corre en una
 *    subtransacción con una cuenta confirmada temporal que se deshace al terminar. Las
 *    fechas son pasadas, así que `register_subscription_payment` (que usa el hoy real para
 *    rechazar pagos futuros) se comporta igual que en una ejecución real de ese día. Se
 *    comprueban las invariantes del modelo y del dashboard, la autocomprobación del script y
 *    que `request.jwt.claims` no queda fijado.
 * 3. Sin objetos permanentes: el número de funciones de la BD no cambia y, en la misma sesión,
 *    `request.jwt.claims`/`request.jwt.claim.sub` no quedan fijados al terminar.
 */
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  DEMO_SEED_SCRIPT_PATH,
  assertLocalDemoTarget,
  buildDemoEmailStatement,
  findLocalDbContainer,
  parseDemoSeedResult,
  type DemoSeedResult,
} from "./helpers/demo-seed";
import { createTestUser, deleteAllUserData, testEnv, type TestUser } from "./helpers/supabase";

const TODAY_LINE = "  v_today date := (pg_catalog.timezone('Europe/Madrid', pg_catalog.now()))::date;";

/** Ejecuta SQL con psql en el contenedor local (asíncrono, para lanzar varias a la vez). */
function psql(container: string, input: string, settings: readonly string[] = []): Promise<string> {
  return new Promise((resolve, reject) => {
    const args = ["exec", "-i", container, "psql", "-U", "postgres", "-d", "postgres", "-X", "-q", "-A", "-t"];
    args.push("-v", "ON_ERROR_STOP=1");
    for (const setting of settings) args.push("-c", setting);
    args.push("-f", "-");
    const child = spawn("docker", args, { stdio: ["pipe", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk: Buffer) => (stdout += chunk.toString("utf8")));
    child.stderr.on("data", (chunk: Buffer) => (stderr += chunk.toString("utf8")));
    child.on("error", reject);
    child.on("close", (code) => (code === 0 ? resolve(stdout) : reject(new Error(stderr.trim() || `psql ${code}`))));
    child.stdin.end(input);
  });
}

/** Script con `v_today` como parámetro (`pg_temp.seed_at(email, today)`) y sin la llamada final. */
function scriptWithSimulatedToday(script: string): string {
  expect(script).toContain(TODAY_LINE);
  expect(script).toContain("create or replace function pg_temp.subscriptionhub_seed_demo(p_email text)");
  return script
    .replace(
      "create or replace function pg_temp.subscriptionhub_seed_demo(p_email text)",
      "create or replace function pg_temp.seed_at(p_email text, p_today date)",
    )
    .replace(TODAY_LINE, "  v_today date := p_today;")
    .replace(/\nselect \* from pg_temp\.subscriptionhub_seed_demo\([^\n]*\);\s*$/, "\n");
}

/** Fechas de ejecución simuladas: febrero bisiesto, fines de mes y cambio de año. */
function simulatedDates(): string[] {
  const dates = new Set<string>();
  const addRange = (from: string, to: string) => {
    for (let day = new Date(`${from}T00:00:00Z`); day <= new Date(`${to}T00:00:00Z`);) {
      dates.add(day.toISOString().slice(0, 10));
      day = new Date(day.getTime() + 86_400_000);
    }
  };
  addRange("2024-02-01", "2024-03-10"); // febrero bisiesto
  addRange("2025-02-20", "2025-03-05"); // febrero no bisiesto
  addRange("2024-12-20", "2025-01-12"); // cambio de año
  addRange("2025-12-20", "2026-01-12"); // cambio de año
  for (let month = 0; month < 24; month += 1) {
    const lastDay = new Date(Date.UTC(2024, month + 1, 0)); // último día de cada mes de 2024-2025
    dates.add(lastDay.toISOString().slice(0, 10));
  }
  return [...dates].sort();
}

/** Bloque que evalúa el script en cada fecha (deshaciendo cada una) y devuelve los fallos. */
function simulationBlock(dates: readonly string[]): string {
  const list = dates.map((date) => `'${date}'`).join(",");
  return `
create temp table testing_results (d date, ok boolean, info text);
do $$
declare
  d date;
  uid uuid;
  r record;
  bad text;
begin
  foreach d in array array[${list}]::date[] loop
    begin
      uid := gen_random_uuid();
      insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at, created_at, updated_at,
                              raw_app_meta_data, raw_user_meta_data)
      values (uid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
              'testing-demo-sim-' || uid || '@example.test', now(), now(), now(), '{}'::jsonb, '{}'::jsonb);
      select * into r from pg_temp.seed_at('testing-demo-sim-' || uid || '@example.test', d);
      bad := '';
      if r.estado <> 'creado' then bad := bad || ' estado'; end if;
      if (select count(*) from public.subscriptions where user_id = uid) <> 9
         or (select count(*) from public.subscriptions where user_id = uid and status = 'active') <> 7
         or (select count(*) from public.subscriptions where user_id = uid and status = 'paused') <> 1
         or (select count(*) from public.subscriptions where user_id = uid and status = 'cancelled') <> 1
         or (select count(distinct billing_cycle) from public.subscriptions where user_id = uid) <> 4 then
        bad := bad || ' suscripciones';
      end if;
      -- Calendario: n pagos = periodos 1..n desde el inicio y la renovación es el periodo n + 1.
      if exists (
        select 1
          from public.subscriptions s
          cross join lateral (select count(*)::int as n from public.payments p where p.subscription_id = s.id) c
         where s.user_id = uid
           and (s.billing_anchor_day <> extract(day from s.start_date)
                or s.next_billing_date <> (
                  with recursive cal (i, dt) as (
                    select 1, private.add_billing_period(s.start_date, s.billing_cycle, s.billing_anchor_day)
                    union all
                    select i + 1, private.add_billing_period(dt, s.billing_cycle, s.billing_anchor_day)
                      from cal where i < c.n + 1
                  )
                  select dt from cal where i = c.n + 1))
      ) then
        bad := bad || ' calendario';
      end if;
      if exists (
        select 1
          from public.payments p
          join public.subscriptions s on s.id = p.subscription_id
         where s.user_id = uid
           and (p.payment_date > d or p.payment_date < s.start_date or p.billing_period <= s.start_date
                or p.billing_period >= s.next_billing_date or p.amount <= 0 or p.amount > 99999.99
                or p.user_id <> uid)
      ) then
        bad := bad || ' pagos';
      end if;
      if exists (
        select 1 from public.payments p join public.subscriptions s on s.id = p.subscription_id
         where s.user_id = uid and s.status = 'paused'
      ) is not true or exists (
        select 1 from public.payments p join public.subscriptions s on s.id = p.subscription_id
         where s.user_id = uid and s.status = 'cancelled'
      ) is not true then
        bad := bad || ' historial';
      end if;
      if exists (
        select 1 from public.subscriptions s
         where s.user_id = uid and s.status = 'cancelled'
           and (timezone('Europe/Madrid', s.cancelled_at)::date > d
                or timezone('Europe/Madrid', s.cancelled_at)::date < s.start_date)
      ) then
        bad := bad || ' cancelled_at';
      end if;
      if (select count(*) from public.categories where user_id = uid)
         <> (select count(distinct lower(name)) from public.categories where user_id = uid)
         or exists (select 1 from public.subscriptions where user_id = uid and category_id is null) then
        bad := bad || ' categorias';
      end if;
      if coalesce(current_setting('request.jwt.claims', true), '') <> ''
         or coalesce(current_setting('request.jwt.claim.sub', true), '') <> '' then
        bad := bad || ' claims';
      end if;
      raise exception 'TESTING_ROLLBACK|%', bad;
    exception when others then
      if sqlerrm like 'TESTING_ROLLBACK|%' then
        insert into testing_results values (d, split_part(sqlerrm, '|', 2) = '', sqlerrm);
      else
        insert into testing_results values (d, false, sqlerrm);
      end if;
    end;
  end loop;
end $$;
select d || ' ' || info from testing_results where not ok order by d;
select 'TOTAL ' || count(*) from testing_results;
`;
}

describe("Testing: robustez del script de datos de demostración", () => {
  let container: string;
  let script: string;
  let demo: TestUser;

  beforeAll(async () => {
    assertLocalDemoTarget(testEnv);
    container = findLocalDbContainer();
    script = readFileSync(DEMO_SEED_SCRIPT_PATH, "utf8");
    demo = await createTestUser("testing-demo-conc");
  });

  afterAll(async () => {
    await deleteAllUserData(demo);
  });

  it("tres ejecuciones simultáneas sobre la misma cuenta crean los datos una sola vez", async () => {
    const runs = await Promise.all([1, 2, 3].map(() => psql(container, script, [buildDemoEmailStatement(demo.email)])));
    const results: DemoSeedResult[] = runs.map((stdout) => parseDemoSeedResult(stdout));

    expect(results.filter((result) => result.status === "creado")).toHaveLength(1);
    expect(results.filter((result) => result.status === "omitido")).toHaveLength(2);
    const [subscriptions, payments] = await Promise.all([
      demo.client.from("subscriptions").select("id, name"),
      demo.client.from("payments").select("subscription_id, billing_period"),
    ]);
    expect(subscriptions.data).toHaveLength(9);
    expect(new Set(subscriptions.data?.map((row) => row.name)).size).toBe(9);
    const periods = payments.data?.map((row) => `${row.subscription_id}|${row.billing_period}`) ?? [];
    expect(periods.length).toBeGreaterThan(0);
    expect(new Set(periods).size).toBe(periods.length);
    for (const result of results) expect(result.payments).toBe(periods.length);
  });

  it("no deja funciones ni request.jwt.claims fijados en la sesión al terminar", async () => {
    const countFunctions =
      "select count(*) from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace " +
      "where n.nspname not like 'pg_temp%' and n.nspname not like 'pg_toast%';";
    const fresh = await createTestUser("testing-demo-session");
    try {
      const before = (await psql(container, countFunctions)).trim();
      // Cuenta nueva (sin suscripciones): el script crea los datos y, en la MISMA sesión, se
      // leen los ajustes después de confirmar la transacción.
      const stdout = await psql(
        container,
        `${script}\nselect 'CLAIMS[' || coalesce(current_setting('request.jwt.claims', true), '') || '|' || ` +
          `coalesce(current_setting('request.jwt.claim.sub', true), '') || ']';`,
        [buildDemoEmailStatement(fresh.email)],
      );
      expect(stdout).toContain("creado|");
      expect(stdout).toContain("CLAIMS[|]");
      expect((await psql(container, countFunctions)).trim()).toBe(before);
    } finally {
      await deleteAllUserData(fresh);
    }
  });

  it("con cualquier fecha de ejecución (bisiesto, fin de mes, cambio de año) cumple las invariantes", async () => {
    const dates = simulatedDates();
    const stdout = await psql(container, `${scriptWithSimulatedToday(script)}\n${simulationBlock(dates)}`);
    const lines = stdout
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
    expect(lines.at(-1)).toBe(`TOTAL ${dates.length}`);
    expect(lines.slice(0, -1)).toEqual([]);
  }, 120_000);
});
