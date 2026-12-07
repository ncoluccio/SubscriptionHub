-- =============================================================================
-- SubscriptionHub — Datos de DEMOSTRACIÓN para UNA cuenta concreta (etapa 10).
--
-- NO es el seed de desarrollo (supabase/seed.sql) ni una migración: no lo aplica
-- `supabase db reset` ni `supabase db push`. Se ejecuta a mano, una vez, como `postgres`
-- (SQL Editor del panel de Supabase o psql). Guía completa: docs/DEPLOYMENT.md §9.
--
-- Uso (la cuenta demo YA debe existir en Authentication → Users y estar confirmada):
--
--   SQL Editor: pega primero esta línea con el email de la cuenta demo y, debajo, todo
--   el contenido de este archivo; después pulsa «Run» (el texto completo se ejecuta como
--   una sola transacción implícita, así que `set local` vale para todo el script; si el
--   resultado es «demo: falta el email…», usa psql):
--     set local subscriptionhub.demo_email = 'demo@ejemplo.com';
--
--   psql (cadena de conexión del panel, «Connect»; nunca la versiones). `--single-transaction`
--   envuelve el `-c` y el `-f` en una sola transacción (BEGIN/COMMIT):
--     psql "<cadena de conexión>" -v ON_ERROR_STOP=1 --single-transaction \
--       -c "set local subscriptionhub.demo_email = 'demo@ejemplo.com'" \
--       -f supabase/demo/seed-demo.sql
--
--   Alcance del email: con `set local` solo existe dentro de esa transacción. Si el script
--   falla, la transacción se deshace y el email desaparece con ella; si termina bien,
--   desaparece al confirmarse. No uses `set` sin `local` en una sesión que vaya a seguir
--   abierta (psql interactivo o una conexión del pooler en modo transacción): ese valor es
--   de sesión, se confirma por separado y, si el script falla, nada lo borra hasta que la
--   sesión se cierra (en una ejecución correcta, el propio script lo vacía).
--
-- Garantías:
--   - Solo toca la cuenta indicada. Falla de forma explícita si el email falta, si no
--     existe ninguna cuenta con ese email, si hay más de una o si no está confirmada.
--   - Idempotente: si la cuenta ya tiene alguna suscripción no crea ni modifica nada y lo
--     indica en el resultado («omitido»). Nunca borra datos.
--   - Todo ocurre en UNA sentencia (`select … from pg_temp.subscriptionhub_seed_demo(…)`),
--     es decir, en una sola transacción: si algo falla, no queda nada a medias.
--   - No desactiva RLS, triggers ni restricciones. `postgres` tiene BYPASSRLS en Supabase
--     (igual que las migraciones); las restricciones, los triggers (incluido
--     `subscriptions_guard_paid_periods`) y las claves foráneas siguen activos.
--   - Fechas relativas a HOY (Europe/Madrid) en el momento de ejecutarlo. Las fechas de
--     renovación se calculan con `private.add_billing_period` y los pagos se registran
--     con la propia función de la aplicación, `public.register_subscription_payment`
--     (un pago por periodo, fecha de pago no futura y no anterior al inicio, y la
--     renovación avanza un periodo tras cada pago).
--   - La función es temporal (`pg_temp`): desaparece al cerrar la sesión y no deja
--     objetos en la base de datos.
--
-- Resultado: 9 suscripciones (4 periodicidades; 7 activas, 1 pausada y 1 cancelada),
-- una renovación en los próximos 7 días, otras dentro de 30 días, una vencida y pagos
-- en cada uno de los últimos 6 meses (incluidos los de la pausada y la cancelada, y
-- algunos con un importe distinto del precio actual).
-- =============================================================================

create or replace function pg_temp.subscriptionhub_seed_demo(p_email text)
returns table (
  estado text,
  detalle text,
  categorias_creadas integer,
  suscripciones integer,
  pagos integer
)
language plpgsql
volatile
set search_path = ''
as $fn$
declare
  v_email text := pg_catalog.lower(pg_catalog.btrim(coalesce(p_email, '')));
  v_matches integer;
  v_user_id uuid;
  v_confirmed_at timestamptz;
  -- Mismo «hoy» que usa register_subscription_payment (RN-08).
  v_today date := (pg_catalog.timezone('Europe/Madrid', pg_catalog.now()))::date;
  v_existing integer;
  v_categories_added integer := 0;
  v_spec record;
  v_category_id uuid;
  v_subscription_id uuid;
  v_anchor smallint;
  v_period date;
  v_paid integer;
  v_last_paid date;
  v_subscriptions integer;
  v_payments integer;
begin
  -- ---------------------------------------------------------------------------
  -- Comprobaciones previas
  -- ---------------------------------------------------------------------------
  if v_email = '' then
    raise exception using
      errcode = 'P0001',
      message = 'demo: falta el email de la cuenta demo.',
      hint = 'Antes del script ejecuta: set subscriptionhub.demo_email = ''<email de la cuenta demo>'';';
  end if;

  if not exists (
    select 1 from pg_catalog.pg_roles as r where r.rolname = current_user and r.rolbypassrls
  ) then
    raise exception using
      errcode = 'P0001',
      message = pg_catalog.format('demo: el rol %s no puede crear los datos; ejecuta el script como postgres (SQL Editor o psql).', current_user);
  end if;

  select pg_catalog.count(*)::integer
    into v_matches
    from auth.users as u
   where pg_catalog.lower(u.email) = v_email;

  if v_matches = 0 then
    raise exception using
      errcode = 'P0001',
      message = pg_catalog.format('demo: no existe ninguna cuenta con el email %s.', v_email),
      hint = 'Crea la cuenta en Authentication → Users (marcando la confirmación automática) y vuelve a ejecutar el script.';
  elsif v_matches > 1 then
    raise exception using
      errcode = 'P0001',
      message = pg_catalog.format('demo: hay %s cuentas con el email %s; no se toca ninguna.', v_matches, v_email);
  end if;

  select u.id, u.email_confirmed_at
    into v_user_id, v_confirmed_at
    from auth.users as u
   where pg_catalog.lower(u.email) = v_email;

  if v_confirmed_at is null then
    raise exception using
      errcode = 'P0001',
      message = pg_catalog.format('demo: la cuenta %s no está confirmada.', v_email),
      hint = 'Confírmala en Authentication → Users antes de crear los datos de demostración.';
  end if;

  -- Dos ejecuciones simultáneas sobre la misma cuenta se serializan: la segunda espera
  -- y, al ver las suscripciones de la primera, no hace nada.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('subscriptionhub-demo:' || v_user_id::text, 0));

  -- ---------------------------------------------------------------------------
  -- Idempotencia: una cuenta con suscripciones no se toca.
  -- ---------------------------------------------------------------------------
  select pg_catalog.count(*)::integer into v_existing from public.subscriptions as s where s.user_id = v_user_id;

  if v_existing > 0 then
    select pg_catalog.count(*)::integer into v_payments from public.payments as p where p.user_id = v_user_id;
    perform pg_catalog.set_config('subscriptionhub.demo_email', '', false);
    return query
      select
        'omitido'::text,
        pg_catalog.format(
          'La cuenta %s ya tiene %s suscripciones: no se ha creado ni modificado nada.',
          v_email,
          v_existing
        ),
        0,
        v_existing,
        v_payments;
    return;
  end if;

  -- ---------------------------------------------------------------------------
  -- Categorías: se reutilizan las predeterminadas que crea el trigger de alta (D16)
  -- y solo se añaden las que falten (p. ej. si se borraron), sin duplicados. Colores
  -- de private.create_default_categories.
  -- ---------------------------------------------------------------------------
  with needed (name, color) as (
    values
      ('Entretenimiento', '#ef4444'),
      ('Música', '#ec4899'),
      ('Inteligencia artificial', '#8b5cf6'),
      ('Productividad', '#3b82f6'),
      ('Software', '#14b8a6'),
      ('Almacenamiento', '#64748b'),
      ('Gaming', '#f97316')
  ),
  inserted as (
    insert into public.categories (user_id, name, color)
    select v_user_id, n.name, n.color
      from needed as n
    on conflict (user_id, pg_catalog.lower(name)) do nothing
    returning 1
  )
  select pg_catalog.count(*)::integer into v_categories_added from inserted;

  -- ---------------------------------------------------------------------------
  -- Suscripciones y pagos. Cada fila define la fecha de inicio respecto a hoy y cuántos
  -- periodos se pagan (`max_paid`; null = todos los vencidos hasta hoy). Las fechas
  -- relativas usan aritmética de meses de PostgreSQL (fin de mes ajustado); la
  -- renovación y los periodos salen del calendario del ancla (private.add_billing_period),
  -- así que las cifras exactas varían con el día, pero no los grupos:
  --   Netflix          → renovación dentro de 1–4 días (próximos 7 días).
  --   Spotify Premium  → dentro de 9–12 días; Microsoft 365 → dentro de 19–20 días.
  --   ChatGPT Plus     → renovación vencida (unos 10 días) con 3 pagos anteriores.
  --   GitHub Copilot   → un pago en el mes en curso (hoy o pocos días antes).
  --   Disney+ (pausada) y Xbox Game Pass (cancelada) → pagos históricos.
  --   Netflix, Spotify Premium, Disney+ y Microsoft 365 → pagos con el precio anterior.
  -- ---------------------------------------------------------------------------
  perform pg_catalog.set_config('request.jwt.claim.sub', v_user_id::text, true);
  perform pg_catalog.set_config(
    'request.jwt.claims',
    pg_catalog.json_build_object('sub', v_user_id, 'role', 'authenticated')::text,
    true
  );

  for v_spec in
    select *
      from (
        values
          (1, 'Netflix', 'Entretenimiento', 'Plan Estándar.', 'https://www.netflix.com',
           13.99, 'monthly', 'active', ((v_today + 4) - interval '8 months')::date, null::integer, 12.99, 3),
          (2, 'Spotify Premium', 'Música', 'Plan individual.', 'https://www.spotify.com',
           11.99, 'monthly', 'active', ((v_today + 12) - interval '7 months')::date, null::integer, 10.99, 2),
          (3, 'ChatGPT Plus', 'Inteligencia artificial', null, 'https://chatgpt.com',
           23.00, 'monthly', 'active', ((v_today - 10) - interval '4 months')::date, 3, null::numeric, 0),
          (4, 'GitHub Copilot', 'Software', 'Plan individual.', 'https://github.com/features/copilot',
           10.00, 'monthly', 'active', (v_today - interval '4 months')::date, null::integer, null::numeric, 0),
          (5, 'Microsoft 365 Personal', 'Productividad', 'Word, Excel, Outlook y 1 TB en OneDrive.', 'https://www.microsoft.com/microsoft-365',
           99.00, 'yearly', 'active', ((v_today + 20) - interval '2 years')::date, null::integer, 69.00, 1),
          (6, 'Google One 2 TB', 'Almacenamiento', 'Almacenamiento compartido en familia.', 'https://one.google.com',
           29.97, 'quarterly', 'active', ((v_today + 45) - interval '9 months')::date, null::integer, null::numeric, 0),
          (7, 'NordVPN', 'Software', null, 'https://nordvpn.com',
           41.94, 'semiannual', 'active', ((v_today + 75) - interval '12 months')::date, null::integer, null::numeric, 0),
          (8, 'Disney+', 'Entretenimiento', 'Pausada hasta que salga la próxima temporada.', 'https://www.disneyplus.com',
           9.99, 'monthly', 'paused', ((v_today - 5) - interval '7 months')::date, 4, 8.99, 2),
          (9, 'Xbox Game Pass Ultimate', 'Gaming', null, 'https://www.xbox.com/xbox-game-pass',
           14.99, 'monthly', 'cancelled', ((v_today - 12) - interval '9 months')::date, 5, null::numeric, 0)
      ) as s (ord, name, category, description, website_url, amount, cycle, status, start_date, max_paid, old_amount, old_count)
     order by s.ord
  loop
    select c.id
      into v_category_id
      from public.categories as c
     where c.user_id = v_user_id
       and pg_catalog.lower(c.name) = pg_catalog.lower(v_spec.category);

    v_anchor := extract(day from v_spec.start_date)::smallint;
    -- Primera renovación: inicio + 1 periodo (estrictamente posterior al inicio).
    v_period := private.add_billing_period(v_spec.start_date, v_spec.cycle::public.billing_cycle, v_anchor);

    -- Se crea activa (solo se pueden registrar pagos de suscripciones activas) y se
    -- pausa o cancela después de registrar su historial.
    insert into public.subscriptions (
      user_id, category_id, name, description, website_url, amount, billing_cycle, status,
      start_date, billing_anchor_day, next_billing_date, cancelled_at
    )
    values (
      v_user_id, v_category_id, v_spec.name, v_spec.description, v_spec.website_url, v_spec.amount,
      v_spec.cycle::public.billing_cycle, 'active', v_spec.start_date, v_anchor, v_period, null
    )
    returning id into v_subscription_id;

    v_paid := 0;
    v_last_paid := null;
    while v_period <= v_today and (v_spec.max_paid is null or v_paid < v_spec.max_paid) loop
      -- Pago de la renovación pendiente, con fecha de pago = fecha de la renovación (≤ hoy).
      -- La función comprueba el periodo, la fecha y el importe y avanza next_billing_date.
      perform 1
        from public.register_subscription_payment(
          v_subscription_id,
          v_period,
          case when v_paid < v_spec.old_count then v_spec.old_amount else v_spec.amount end,
          v_period,
          case when v_paid < v_spec.old_count then 'Precio anterior a la subida.' end
        );
      v_last_paid := v_period;
      v_paid := v_paid + 1;
      select s.next_billing_date into v_period from public.subscriptions as s where s.id = v_subscription_id;
    end loop;

    if v_spec.status = 'paused' then
      update public.subscriptions as s set status = 'paused' where s.id = v_subscription_id;
    elsif v_spec.status = 'cancelled' then
      update public.subscriptions as s
         set status = 'cancelled',
             cancelled_at = least(
               pg_catalog.now(),
               pg_catalog.timezone('Europe/Madrid', (coalesce(v_last_paid, v_spec.start_date) + 3)::timestamp + interval '10 hours')
             )
       where s.id = v_subscription_id;
    end if;
  end loop;

  perform pg_catalog.set_config('request.jwt.claims', '', true);
  perform pg_catalog.set_config('request.jwt.claim.sub', '', true);

  -- ---------------------------------------------------------------------------
  -- Autocomprobación: si algo no cuadra, la sentencia falla y no queda nada.
  -- ---------------------------------------------------------------------------
  if exists (
    select 1 from public.subscriptions as s
     where s.user_id = v_user_id and s.next_billing_date <= s.start_date
  ) then
    raise exception using errcode = 'P0001', message = 'demo: una renovación no es posterior al inicio.';
  end if;

  if exists (
    select 1
      from public.payments as p
      join public.subscriptions as s on s.id = p.subscription_id
     where s.user_id = v_user_id
       and (p.billing_period >= s.next_billing_date
            or p.payment_date > v_today
            or p.payment_date < s.start_date
            or p.user_id <> s.user_id)
  ) then
    raise exception using errcode = 'P0001', message = 'demo: hay pagos incoherentes con su suscripción.';
  end if;

  if not exists (
    select 1 from public.subscriptions as s
     where s.user_id = v_user_id and s.status = 'active' and s.next_billing_date between v_today and v_today + 7
  ) or not exists (
    select 1 from public.subscriptions as s
     where s.user_id = v_user_id and s.status = 'active' and s.next_billing_date between v_today + 8 and v_today + 30
  ) or not exists (
    select 1 from public.subscriptions as s
     where s.user_id = v_user_id and s.status = 'active' and s.next_billing_date < v_today
  ) then
    raise exception using errcode = 'P0001', message = 'demo: faltan renovaciones próximas o vencidas.';
  end if;

  if (
    select pg_catalog.count(distinct pg_catalog.date_trunc('month', p.payment_date))
      from public.payments as p
     where p.user_id = v_user_id
       and p.payment_date >= (pg_catalog.date_trunc('month', v_today) - interval '5 months')::date
  ) < 6 then
    raise exception using errcode = 'P0001', message = 'demo: faltan pagos en alguno de los últimos 6 meses.';
  end if;

  select pg_catalog.count(*)::integer into v_subscriptions from public.subscriptions as s where s.user_id = v_user_id;
  select pg_catalog.count(*)::integer into v_payments from public.payments as p where p.user_id = v_user_id;

  perform pg_catalog.set_config('subscriptionhub.demo_email', '', false);

  return query
    select
      'creado'::text,
      pg_catalog.format(
        'Datos de demostración creados para %s a fecha %s (Europe/Madrid).',
        v_email,
        pg_catalog.to_char(v_today, 'DD/MM/YYYY')
      ),
      v_categories_added,
      v_subscriptions,
      v_payments;
end;
$fn$;

select * from pg_temp.subscriptionhub_seed_demo(current_setting('subscriptionhub.demo_email', true));
