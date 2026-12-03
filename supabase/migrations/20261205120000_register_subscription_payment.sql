-- =============================================================================
-- SubscriptionHub — Etapa 6: registro atómico de pagos (ARCHITECTURE §12, D17, D18).
--
-- 1. `private.add_billing_period(date, billing_cycle, smallint)`: siguiente renovación
--    del calendario desde una renovación dada (+1/3/6/12 meses con el día ancla
--    limitado al último día del mes, RN-06). Pura e inmutable; coherente con la check
--    D5 y con `nextBillingDateAfter` de `src/lib/domain/billing.ts` (test de paridad
--    TS/SQL: tests/integration/payments-renewal-parity.test.ts).
-- 2. `public.register_subscription_payment(...)`: única vía de escritura de pagos.
--    En UNA transacción bloquea la suscripción (`for update`), comprueba que el periodo
--    pagado es exactamente la renovación pendiente, inserta el pago y avanza
--    `next_billing_date` un periodo desde el periodo abonado. Cualquier error revierte
--    todo. SECURITY DEFINER (segunda excepción a D9, ver D17): con SECURITY INVOKER el
--    usuario necesitaría INSERT en `payments` y UPDATE de `next_billing_date`, y la API
--    permitiría registrar pagos sin avanzar la renovación.
-- 3. `payments`: `authenticated` se queda solo con SELECT (sin INSERT, UPDATE ni
--    DELETE: los pagos no se editan ni se eliminan en el MVP, D18). Las políticas RLS de
--    insert/update/delete se conservan como defensa en profundidad (si alguien volviera
--    a conceder el privilegio por error, seguirían exigiendo la propiedad).
--
-- Errores de la función: `raise exception using errcode = 'P0001'` con un mensaje que es
-- un código estable en inglés (p. ej. `period_already_paid`); la aplicación los traduce
-- en `src/features/payments/errors.ts` y nunca muestra el texto interno.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Cálculo de la siguiente renovación (esquema no expuesto `private`)
-- -----------------------------------------------------------------------------
create function private.add_billing_period(
  p_date date,
  p_cycle public.billing_cycle,
  p_anchor_day smallint
)
returns date
language sql
immutable
strict
security invoker
set search_path = ''
as $$
  select pg_catalog.make_date(
    target.year,
    target.month,
    least(
      p_anchor_day::integer,
      extract(day from (pg_catalog.make_date(target.year, target.month, 1) + interval '1 month - 1 day'))::integer
    )
  )
  from (
    select
      (month_index / 12)::integer as year,
      (month_index % 12 + 1)::integer as month
    from (
      select
        extract(year from p_date)::integer * 12
          + extract(month from p_date)::integer - 1
          + case p_cycle
              when 'monthly' then 1
              when 'quarterly' then 3
              when 'semiannual' then 6
              when 'yearly' then 12
            end as month_index
    ) as source
  ) as target
$$;

comment on function private.add_billing_period(date, public.billing_cycle, smallint) is
  'Renovación siguiente a p_date: +1/3/6/12 meses con el día least(ancla, último día del mes) (RN-06, D5). Paridad con nextBillingDateAfter (billing.ts).';

revoke all on function private.add_billing_period(date, public.billing_cycle, smallint)
  from public, anon, authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 2. Registro atómico de un pago (RPC)
-- -----------------------------------------------------------------------------
create function public.register_subscription_payment(
  p_subscription_id uuid,
  p_billing_period date,
  p_amount numeric,
  p_payment_date date,
  p_notes text default null
)
returns table (
  payment_id uuid,
  subscription_id uuid,
  subscription_name text,
  amount numeric,
  payment_date date,
  billing_period date,
  notes text,
  created_at timestamptz,
  next_billing_date date
)
language plpgsql
volatile
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_user_id uuid := auth.uid();
  v_subscription public.subscriptions%rowtype;
  v_today date := (pg_catalog.timezone('Europe/Madrid', pg_catalog.now()))::date;
  v_notes text;
  v_payment_id uuid;
  v_next date;
begin
  -- 1. Identidad: solo un usuario autenticado (anon ni siquiera tiene EXECUTE).
  if v_user_id is null then
    raise exception using errcode = 'P0001', message = 'not_authenticated';
  end if;

  -- 2. Suscripción propia, bloqueada hasta el final de la transacción: las peticiones
  --    simultáneas del mismo periodo esperan aquí y, al continuar, ven la renovación ya
  --    avanzada. Inexistente o ajena: mismo error (no se revela si existe).
  select s.*
    into v_subscription
    from public.subscriptions as s
   where s.id = p_subscription_id
     and s.user_id = v_user_id
     for update;
  if not found then
    raise exception using errcode = 'P0001', message = 'subscription_not_found';
  end if;

  -- 3. Solo suscripciones activas.
  if v_subscription.status <> 'active' then
    raise exception using errcode = 'P0001', message = 'subscription_not_active';
  end if;

  -- 4. El periodo pagado es exactamente la renovación pendiente almacenada: una petición
  --    obsoleta o repetida nunca abona la renovación siguiente ni se recalcula.
  if p_billing_period is null or p_billing_period <> v_subscription.next_billing_date then
    raise exception using errcode = 'P0001', message = 'period_not_pending';
  end if;

  -- 5. Un solo pago por renovación (p. ej. si la renovación se editó hacia atrás).
  if exists (
    select 1
      from public.payments as p
     where p.subscription_id = v_subscription.id
       and p.billing_period = p_billing_period
  ) then
    raise exception using errcode = 'P0001', message = 'period_already_paid';
  end if;

  -- 6. Validaciones (también las hace Zod en la Server Action).
  if p_amount is null
     or p_amount = 'NaN'::numeric
     or p_amount <= 0
     or p_amount > 99999.99
     or p_amount <> pg_catalog.round(p_amount, 2) then
    raise exception using errcode = 'P0001', message = 'invalid_amount';
  end if;
  if p_payment_date is null then
    raise exception using errcode = 'P0001', message = 'invalid_payment_date';
  end if;
  if p_payment_date > v_today then
    raise exception using errcode = 'P0001', message = 'payment_date_in_future';
  end if;
  if p_payment_date < v_subscription.start_date then
    raise exception using errcode = 'P0001', message = 'payment_date_before_start';
  end if;
  -- Mismo recorte que `String.prototype.trim()` de JS (Zod, H5 etapa 6): espacios y saltos
  -- ASCII (U+0009–U+000D, U+0020) y los espacios Unicode que JS considera blancos (NBSP,
  -- U+1680, U+2000–U+200A, U+2028, U+2029, U+202F, U+205F, U+3000 y U+FEFF).
  v_notes := nullif(
    pg_catalog.regexp_replace(
      p_notes,
      '^[\u0009-\u000d    -     　﻿]+|[\u0009-\u000d    -     　﻿]+$',
      '',
      'g'
    ),
    ''
  );
  if v_notes is not null and pg_catalog.char_length(v_notes) > 500 then
    raise exception using errcode = 'P0001', message = 'notes_too_long';
  end if;

  -- 7. Pago con el user_id de la suscripción (nunca uno enviado por el cliente).
  begin
    insert into public.payments (user_id, subscription_id, amount, payment_date, billing_period, notes)
    values (v_subscription.user_id, v_subscription.id, p_amount, p_payment_date, p_billing_period, v_notes)
    returning id into v_payment_id;
  exception
    when unique_violation then
      raise exception using errcode = 'P0001', message = 'period_already_paid';
  end;

  -- 8. Siguiente renovación desde el periodo abonado (no desde la fecha de pago), con el
  --    ancla: atrasada o anticipada, se avanza exactamente un periodo.
  v_next := private.add_billing_period(p_billing_period, v_subscription.billing_cycle, v_subscription.billing_anchor_day);

  -- 9. Solo cambia next_billing_date (updated_at lo fija su trigger).
  update public.subscriptions as s
     set next_billing_date = v_next
   where s.id = v_subscription.id;

  -- 10. Resultado.
  return query
    select p.id, p.subscription_id, v_subscription.name, p.amount, p.payment_date, p.billing_period, p.notes,
           p.created_at, v_next
      from public.payments as p
     where p.id = v_payment_id;
end;
$$;

comment on function public.register_subscription_payment(uuid, date, numeric, date, text) is
  'Registra el pago de la renovación pendiente y avanza next_billing_date en una sola transacción (ARCHITECTURE §12, D17).';

alter function public.register_subscription_payment(uuid, date, numeric, date, text) owner to postgres;
alter function private.add_billing_period(date, public.billing_cycle, smallint) owner to postgres;

-- Solo usuarios autenticados (los privilegios por defecto de Supabase la darían a anon y
-- service_role).
revoke all on function public.register_subscription_payment(uuid, date, numeric, date, text)
  from public, anon, authenticated, service_role;
grant execute on function public.register_subscription_payment(uuid, date, numeric, date, text) to authenticated;

-- -----------------------------------------------------------------------------
-- 3. payments: solo lectura para authenticated (D18)
-- -----------------------------------------------------------------------------
revoke insert, update, delete on table public.payments from authenticated;
