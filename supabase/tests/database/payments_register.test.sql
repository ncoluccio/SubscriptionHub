-- =============================================================================
-- SubscriptionHub — Registro atómico de pagos (etapa 6, pgTAP).
--
-- Migración 20261205120000_register_subscription_payment.sql (ARCHITECTURE §12, D17, D18):
-- - `public.register_subscription_payment`: SECURITY DEFINER con search_path vacío,
--   propiedad de postgres y EXECUTE solo para authenticated.
-- - `private.add_billing_period`: SECURITY INVOKER, inmutable y sin EXECUTE para los roles
--   de la API.
-- - `payments`: authenticated solo tiene SELECT (sin INSERT, UPDATE ni DELETE); RLS, FORCE
--   y las cuatro políticas se conservan.
-- - Atomicidad: un fallo provocado en la actualización de la renovación (trigger temporal
--   creado en ESTA transacción, que se deshace) revierte también la inserción del pago. No
--   hay código de sabotaje en ninguna migración.
-- Se ejecuta como `postgres` en una transacción que se deshace; las llamadas a la función
-- se hacen con `set local role` y los claims del JWT de un usuario de prueba. Sin
-- service_role.
-- =============================================================================
begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(31);

-- -----------------------------------------------------------------------------
-- Propiedades de la función (D17)
-- -----------------------------------------------------------------------------
select has_function('public', 'register_subscription_payment', array['uuid', 'date', 'numeric', 'date', 'text']);
select is(
  (select prosecdef from pg_proc where oid = 'public.register_subscription_payment(uuid, date, numeric, date, text)'::regprocedure),
  true,
  'register_subscription_payment es SECURITY DEFINER'
);
select ok(
  (select proconfig @> array['search_path=""'] from pg_proc
   where oid = 'public.register_subscription_payment(uuid, date, numeric, date, text)'::regprocedure),
  'register_subscription_payment tiene search_path vacío'
);
select is(
  (select pg_get_userbyid(proowner)::text from pg_proc
   where oid = 'public.register_subscription_payment(uuid, date, numeric, date, text)'::regprocedure),
  'postgres',
  'register_subscription_payment pertenece a postgres'
);
select ok(
  has_function_privilege('authenticated', 'public.register_subscription_payment(uuid, date, numeric, date, text)', 'execute'),
  'authenticated puede ejecutar register_subscription_payment'
);
select ok(
  not has_function_privilege('anon', 'public.register_subscription_payment(uuid, date, numeric, date, text)', 'execute')
  and not has_function_privilege('service_role', 'public.register_subscription_payment(uuid, date, numeric, date, text)', 'execute'),
  'anon y service_role no pueden ejecutar register_subscription_payment'
);
select is(
  (select count(*) from pg_proc p, lateral aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
   where p.oid = 'public.register_subscription_payment(uuid, date, numeric, date, text)'::regprocedure
     and a.privilege_type = 'EXECUTE' and a.grantee = 0),
  0::bigint,
  'PUBLIC no tiene EXECUTE sobre register_subscription_payment'
);
select is(
  (select array_agg(pg_get_userbyid(a.grantee)::text order by 1) from pg_proc p,
     lateral aclexplode(p.proacl) a
   where p.oid = 'public.register_subscription_payment(uuid, date, numeric, date, text)'::regprocedure
     and a.privilege_type = 'EXECUTE' and a.grantee <> p.proowner),
  array['authenticated']::text[],
  'solo authenticated (además del propietario) tiene EXECUTE'
);

-- add_billing_period: privada, inmutable, SECURITY INVOKER y sin EXECUTE para la API.
select is(
  (select prosecdef from pg_proc where oid = 'private.add_billing_period(date, public.billing_cycle, smallint)'::regprocedure),
  false,
  'add_billing_period es SECURITY INVOKER'
);
select is(
  (select provolatile::text from pg_proc where oid = 'private.add_billing_period(date, public.billing_cycle, smallint)'::regprocedure),
  'i',
  'add_billing_period es inmutable'
);
select ok(
  not has_function_privilege('anon', 'private.add_billing_period(date, public.billing_cycle, smallint)', 'execute')
  and not has_function_privilege('authenticated', 'private.add_billing_period(date, public.billing_cycle, smallint)', 'execute')
  and not has_function_privilege('service_role', 'private.add_billing_period(date, public.billing_cycle, smallint)', 'execute'),
  'anon, authenticated y service_role no pueden ejecutar add_billing_period'
);
select is(
  private.add_billing_period('2026-01-31', 'monthly', 31::smallint),
  '2026-02-28'::date,
  'add_billing_period: 31/01 → 28/02 con ancla 31'
);
select is(
  private.add_billing_period('2026-02-28', 'monthly', 31::smallint),
  '2026-03-31'::date,
  'add_billing_period: 28/02 → 31/03 con ancla 31 (recupera el ancla)'
);

-- -----------------------------------------------------------------------------
-- Privilegios de payments (D18)
-- -----------------------------------------------------------------------------
select table_privs_are('public', 'payments', 'authenticated', array['SELECT'],
  'authenticated solo tiene SELECT en payments');
select ok(
  not has_any_column_privilege('authenticated', 'public.payments', 'INSERT')
  and not has_any_column_privilege('authenticated', 'public.payments', 'UPDATE'),
  'authenticated no tiene INSERT ni UPDATE de ninguna columna de payments'
);
select table_privs_are('public', 'payments', 'anon', array[]::text[], 'anon no tiene privilegios en payments');
select ok(
  (select relrowsecurity and relforcerowsecurity from pg_class where oid = 'public.payments'::regclass),
  'payments mantiene RLS y FORCE RLS'
);
select policies_are('public', 'payments',
  array['payments_select_own', 'payments_insert_own', 'payments_update_own', 'payments_delete_own'],
  'payments conserva sus cuatro políticas (defensa en profundidad)');

-- -----------------------------------------------------------------------------
-- Datos de prueba (como postgres): dos usuarios y una suscripción mensual con ancla 31
-- y renovación pendiente el 28/02/2025.
-- -----------------------------------------------------------------------------
insert into auth.users (id, aud, role, email, instance_id)
values ('d5555555-5555-4555-8555-555555555555', 'authenticated', 'authenticated', 'pgtap-pay@example.test',
        '00000000-0000-0000-0000-000000000000'),
       ('d6666666-6666-4666-8666-666666666666', 'authenticated', 'authenticated', 'pgtap-pay2@example.test',
        '00000000-0000-0000-0000-000000000000');
insert into public.subscriptions (id, user_id, name, amount, billing_cycle, start_date, billing_anchor_day, next_billing_date)
values ('d5555555-0000-4000-8000-000000000001', 'd5555555-5555-4555-8555-555555555555', 'Pgtap pagos', 10, 'monthly',
        '2025-01-31', 31, '2025-02-28');

-- Sesión de la dueña (rol authenticated + claims del JWT, como PostgREST).
select set_config('request.jwt.claims', '{"sub": "d5555555-5555-4555-8555-555555555555", "role": "authenticated"}', true);
set local role authenticated;

select throws_ok(
  $$insert into public.payments (subscription_id, amount, payment_date, billing_period)
    values ('d5555555-0000-4000-8000-000000000001', 10, '2025-02-28', '2025-02-28')$$,
  '42501', null, 'authenticated no puede insertar pagos directamente'
);

-- -----------------------------------------------------------------------------
-- Atomicidad: un fallo en la actualización revierte la inserción
-- -----------------------------------------------------------------------------
reset role;
create function public.pgtap_fail_subscription_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception using errcode = 'P0001', message = 'pgtap_forced_failure';
end;
$$;
create trigger pgtap_fail_subscription_update
  before update on public.subscriptions
  for each row execute function public.pgtap_fail_subscription_update();

set local role authenticated;
select throws_ok(
  $$select * from public.register_subscription_payment('d5555555-0000-4000-8000-000000000001', '2025-02-28', 10, '2025-03-01')$$,
  'P0001', 'pgtap_forced_failure', 'el fallo provocado en la actualización de la renovación aborta la función'
);
reset role;
select is(
  (select count(*) from public.payments where subscription_id = 'd5555555-0000-4000-8000-000000000001'),
  0::bigint,
  'rollback: el fallo en la actualización revierte la inserción del pago'
);
select is(
  (select next_billing_date from public.subscriptions where id = 'd5555555-0000-4000-8000-000000000001'),
  '2025-02-28'::date,
  'rollback: la renovación no cambia'
);
drop trigger pgtap_fail_subscription_update on public.subscriptions;
drop function public.pgtap_fail_subscription_update();

-- -----------------------------------------------------------------------------
-- Éxito: inserta el pago y avanza la renovación en la misma llamada
-- -----------------------------------------------------------------------------
set local role authenticated;
select results_eq(
  $$select billing_period, next_billing_date, amount, user_id_matches
      from (select r.billing_period, r.next_billing_date, r.amount, true as user_id_matches
              from public.register_subscription_payment('d5555555-0000-4000-8000-000000000001', '2025-02-28', 7.5,
                                                        '2025-03-01', '  Con descuento  ') r) x$$,
  $$values ('2025-02-28'::date, '2025-03-31'::date, 7.50::numeric, true)$$,
  'registra el pago y devuelve la nueva renovación (28/02 → 31/03 con ancla 31)'
);
reset role;
select results_eq(
  $$select user_id, amount, payment_date, billing_period, notes from public.payments
    where subscription_id = 'd5555555-0000-4000-8000-000000000001'$$,
  $$values ('d5555555-5555-4555-8555-555555555555'::uuid, 7.50::numeric, '2025-03-01'::date, '2025-02-28'::date,
            'Con descuento'::text)$$,
  'el pago se guarda con el user_id de la suscripción, su importe, fechas y notas recortadas'
);
select results_eq(
  $$select next_billing_date, amount, billing_anchor_day, status::text from public.subscriptions
    where id = 'd5555555-0000-4000-8000-000000000001'$$,
  $$values ('2025-03-31'::date, 10.00::numeric, 31::smallint, 'active'::text)$$,
  'la renovación avanza un periodo y el precio y el ancla no cambian'
);

-- Petición repetida u obsoleta (el periodo ya no es el pendiente): no abona el siguiente.
set local role authenticated;
select throws_ok(
  $$select * from public.register_subscription_payment('d5555555-0000-4000-8000-000000000001', '2025-02-28', 10, '2025-03-01')$$,
  'P0001', 'period_not_pending', 'repetir el periodo ya abonado se rechaza con period_not_pending'
);
select throws_ok(
  $$select * from public.register_subscription_payment('d5555555-0000-4000-8000-000000000001', '2025-03-31', 10, '2099-01-01')$$,
  'P0001', 'payment_date_in_future', 'una fecha de pago futura se rechaza'
);
select throws_ok(
  $$select * from public.register_subscription_payment('d5555555-0000-4000-8000-000000000001', '2025-03-31', 10.001, '2025-03-31')$$,
  'P0001', 'invalid_amount', 'un importe con más de 2 decimales se rechaza'
);
reset role;
select is(
  (select next_billing_date from public.subscriptions where id = 'd5555555-0000-4000-8000-000000000001'),
  '2025-03-31'::date,
  'los rechazos no cambian la renovación'
);

-- Otro usuario: la suscripción ajena no existe para él.
select set_config('request.jwt.claims', '{"sub": "d6666666-6666-4666-8666-666666666666", "role": "authenticated"}', true);
set local role authenticated;
select throws_ok(
  $$select * from public.register_subscription_payment('d5555555-0000-4000-8000-000000000001', '2025-03-31', 10, '2025-03-31')$$,
  'P0001', 'subscription_not_found', 'una suscripción ajena da subscription_not_found'
);

-- Anónimo: sin EXECUTE.
reset role;
select set_config('request.jwt.claims', '{"role": "anon"}', true);
set local role anon;
select throws_ok(
  $$select * from public.register_subscription_payment('d5555555-0000-4000-8000-000000000001', '2025-03-31', 10, '2025-03-31')$$,
  '42501', null, 'anon no puede ejecutar la función (42501)'
);
reset role;

select * from finish();
rollback;
