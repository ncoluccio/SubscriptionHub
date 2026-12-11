-- =============================================================================
-- SubscriptionHub — Etapa 12: modo demo con usuarios anónimos (issue #45, ADR-15).
--
-- Un visitante pulsa «Probar demo»: la aplicación abre una sesión ANÓNIMA de Supabase Auth
-- (`signInAnonymously`, rol `authenticated` con el claim `is_anonymous = true`) y llama a
-- `public.create_demo_data()`, que carga datos de ejemplo SOLO en la cuenta de esa sesión.
-- Cada usuario demo es una cuenta propia de `auth.users`: la RLS de siempre (D9) lo aísla
-- del resto. Pasadas 24 h, `private.purge_expired_demo_users()` (programada con pg_cron)
-- borra los usuarios anónimos caducados y sus datos caen en cascada (D3).
--
-- 1. `public.create_demo_data()` (RPC, sin argumentos). SECURITY DEFINER (D19, excepción
--    acotada a D9): la RLS permitiría al usuario crear sus suscripciones y registrar sus pagos
--    (con `register_subscription_payment`, D17), pero la función necesita además leer
--    `auth.users.is_anonymous` (fuente autoritativa, además del claim del JWT) y reponer las
--    categorías con `private.create_default_categories`, que `authenticated` no puede usar a
--    propósito. Las suscripciones pausadas o canceladas se crean activas, se les registra el
--    historial y después se pausan o cancelan, igual que el script
--    `supabase/demo/seed-demo.sql`. Endurecida: search_path
--    vacío y referencias calificadas, propiedad de `postgres`, EXECUTE solo para
--    `authenticated`, sin argumentos (no acepta ningún dato del cliente) y actúa solo
--    sobre `auth.uid()`. Rechaza a todo usuario que no sea anónimo (claim del JWT Y
--    `auth.users.is_anonymous`): nunca escribe en una cuenta registrada.
-- 2. `private.purge_expired_demo_users()`: SECURITY DEFINER en el esquema no expuesto
--    `private`, sin EXECUTE para PUBLIC, anon, authenticated ni service_role. Borra de
--    `auth.users` solo las cuentas con `is_anonymous = true` creadas hace más de 24 h.
-- 3. Tarea horaria de pg_cron `purge-expired-demo-users` (se ejecuta como `postgres`, el
--    propietario de la función). pg_cron está disponible en el Supabase local y en el plan
--    Free (Supabase Cron).
--
-- Errores de la RPC: `P0001` con un código estable en inglés como mensaje
-- (`not_authenticated`, `not_anonymous`). La aplicación no los distingue: la Server Action
-- `startDemo` (`src/features/demo/actions.ts`) muestra cualquier error de la RPC con el mensaje
-- genérico `DEMO_ERROR_MESSAGES.dataFailed` (`src/features/demo/messages.ts`) y nunca el texto interno.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Datos de ejemplo de la sesión demo (RPC)
-- -----------------------------------------------------------------------------
create function public.create_demo_data()
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_jwt_anonymous boolean;
  -- Mismo «hoy» que usa register_subscription_payment y la aplicación (RN-08).
  v_today date := (pg_catalog.timezone('Europe/Madrid', pg_catalog.now()))::date;
  v_spec record;
  v_category_id uuid;
  v_subscription_id uuid;
  v_anchor smallint;
  v_period date;
  v_paid integer;
  v_last_paid date;
begin
  -- 1. Identidad: sesión autenticada (anon ni siquiera tiene EXECUTE).
  if v_user_id is null then
    raise exception using errcode = 'P0001', message = 'not_authenticated';
  end if;

  -- 2. Solo usuarios anónimos: el claim del token Y la cuenta en auth.users. Una cuenta
  --    registrada (o una anónima ya convertida en permanente) nunca recibe datos de ejemplo.
  v_jwt_anonymous := case pg_catalog.lower(coalesce(auth.jwt() ->> 'is_anonymous', ''))
                       when 'true' then true
                       else false
                     end;
  if not v_jwt_anonymous or not exists (
    select 1 from auth.users as u where u.id = v_user_id and u.is_anonymous is true
  ) then
    raise exception using errcode = 'P0001', message = 'not_anonymous';
  end if;

  -- 3. Dos llamadas simultáneas de la misma sesión se serializan: la segunda espera y, al
  --    ver las suscripciones de la primera, no hace nada.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('subscriptionhub-demo:' || v_user_id::text, 0));

  -- 4. Idempotente: si la cuenta ya tiene suscripciones, no crea ni modifica nada.
  if exists (select 1 from public.subscriptions as s where s.user_id = v_user_id) then
    return false;
  end if;

  -- 5. Categorías predeterminadas (D16): las crea el trigger de alta; se reponen las que
  --    falten sin duplicar (on conflict do nothing).
  perform private.create_default_categories(v_user_id);

  -- 6. Suscripciones y pagos con fechas relativas a hoy (mismas especificaciones que
  --    supabase/demo/seed-demo.sql): 9 suscripciones (4 periodicidades; 7 activas, 1 pausada
  --    y 1 cancelada), renovaciones en los próximos 7 y 30 días, una vencida y pagos en los
  --    últimos meses (algunos con el precio anterior). Las renovaciones salen del calendario
  --    del ancla (private.add_billing_period) y los pagos se registran con la función de la
  --    aplicación (un pago por periodo, fecha no futura y la renovación avanza tras cada uno).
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
          (5, 'Microsoft 365 Personal', 'Productividad', 'Word, Excel, Outlook y 1 TB en OneDrive.',
           'https://www.microsoft.com/microsoft-365',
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

    -- Se crea activa (solo se pueden registrar pagos de suscripciones activas) y se pausa o
    -- cancela después de registrar su historial.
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
      -- Pago de la renovación pendiente con fecha de pago = fecha de la renovación (≤ hoy).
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

  return true;
end;
$$;

comment on function public.create_demo_data() is
  'Modo demo (etapa 12, ADR-15): carga datos de ejemplo en la cuenta ANÓNIMA de la sesión (auth.uid()). Idempotente; rechaza cuentas no anónimas (not_anonymous).';

alter function public.create_demo_data() owner to postgres;

-- Solo usuarios autenticados (los privilegios por defecto de Supabase la darían a anon y
-- service_role). Los no anónimos los rechaza la propia función.
revoke all on function public.create_demo_data() from public, anon, authenticated, service_role;
grant execute on function public.create_demo_data() to authenticated;

-- -----------------------------------------------------------------------------
-- 2. Limpieza de los usuarios demo caducados (esquema no expuesto `private`)
-- -----------------------------------------------------------------------------
create function private.purge_expired_demo_users()
returns integer
language sql
volatile
security definer
set search_path = ''
as $$
  with deleted as (
    delete from auth.users as u
     where u.is_anonymous is true
       and u.created_at < pg_catalog.now() - interval '24 hours'
    returning 1
  )
  select pg_catalog.count(*)::integer from deleted;
$$;

comment on function private.purge_expired_demo_users() is
  'Modo demo (etapa 12, ADR-15): borra los usuarios ANÓNIMOS creados hace más de 24 h (sus datos caen en cascada). Nunca toca cuentas registradas. La ejecuta pg_cron cada hora.';

alter function private.purge_expired_demo_users() owner to postgres;

revoke all on function private.purge_expired_demo_users() from public, anon, authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 3. Programación horaria con pg_cron (minuto 17 de cada hora; la tarea se ejecuta como
--    postgres). `cron.schedule` con nombre sustituye la tarea si ya existe.
-- -----------------------------------------------------------------------------
create extension if not exists pg_cron with schema pg_catalog;

select cron.schedule(
  'purge-expired-demo-users',
  '17 * * * *',
  'select private.purge_expired_demo_users()'
);
