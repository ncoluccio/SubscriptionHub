-- =============================================================================
-- SubscriptionHub — La edición de una suscripción no contradice sus pagos (etapa 9, pgTAP).
--
-- Migración 20261206120000_subscriptions_paid_periods_guard.sql (QA-002, QA-003,
-- ARCHITECTURE §12.12):
-- - `private.guard_subscription_paid_periods`: SECURITY INVOKER, search_path vacío, propiedad
--   de postgres y sin EXECUTE para los roles de la API; trigger BEFORE UPDATE de
--   `next_billing_date` y `start_date`.
-- - Rechaza (como el usuario dueño, por la API): una renovación igual o anterior a un periodo
--   abonado y una fecha de inicio posterior a un pago o igual/posterior a un periodo abonado.
-- - Permite: renovaciones posteriores, inicios anteriores o iguales al primer pago, editar
--   otras columnas y que `register_subscription_payment` siga avanzando la renovación.
-- Se ejecuta como `postgres` en una transacción que se deshace, con `set local role` y los
-- claims del JWT del usuario de prueba. Sin service_role.
-- =============================================================================
begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(22);

-- -----------------------------------------------------------------------------
-- Propiedades de la función y del trigger
-- -----------------------------------------------------------------------------
select has_function('private', 'guard_subscription_paid_periods', array[]::text[]);
select is(
  (select prosecdef from pg_proc where oid = 'private.guard_subscription_paid_periods()'::regprocedure),
  false,
  'guard_subscription_paid_periods es SECURITY INVOKER'
);
select ok(
  (select proconfig @> array['search_path=""'] from pg_proc
   where oid = 'private.guard_subscription_paid_periods()'::regprocedure),
  'guard_subscription_paid_periods tiene search_path vacío'
);
select is(
  (select pg_get_userbyid(proowner)::text from pg_proc
   where oid = 'private.guard_subscription_paid_periods()'::regprocedure),
  'postgres',
  'guard_subscription_paid_periods pertenece a postgres'
);
select ok(
  not has_function_privilege('anon', 'private.guard_subscription_paid_periods()', 'execute')
  and not has_function_privilege('authenticated', 'private.guard_subscription_paid_periods()', 'execute')
  and not has_function_privilege('service_role', 'private.guard_subscription_paid_periods()', 'execute'),
  'anon, authenticated y service_role no pueden ejecutar guard_subscription_paid_periods'
);
select has_trigger('public', 'subscriptions', 'subscriptions_guard_paid_periods',
  'subscriptions tiene el trigger subscriptions_guard_paid_periods');
select trigger_is('public', 'subscriptions', 'subscriptions_guard_paid_periods',
  'private', 'guard_subscription_paid_periods', 'el trigger ejecuta private.guard_subscription_paid_periods');
select ok(
  (select tgtype & 2 = 2 and tgtype & 16 = 16 from pg_trigger
   where tgrelid = 'public.subscriptions'::regclass and tgname = 'subscriptions_guard_paid_periods'),
  'el trigger es BEFORE UPDATE'
);

-- -----------------------------------------------------------------------------
-- Datos: suscripción mensual (ancla 31) iniciada el 31/01/2025 con la renovación pendiente
-- el 28/02/2025. Los pagos se registran con la RPC, como en la aplicación.
-- -----------------------------------------------------------------------------
insert into auth.users (id, aud, role, email, instance_id)
values ('d7777777-7777-4777-8777-777777777777', 'authenticated', 'authenticated', 'pgtap-guard@example.test',
        '00000000-0000-0000-0000-000000000000');
insert into public.subscriptions (id, user_id, name, amount, billing_cycle, start_date, billing_anchor_day, next_billing_date)
values ('d7777777-0000-4000-8000-000000000001', 'd7777777-7777-4777-8777-777777777777', 'Pgtap guarda', 10, 'monthly',
        '2025-01-31', 31, '2025-02-28');

select set_config('request.jwt.claims', '{"sub": "d7777777-7777-4777-8777-777777777777", "role": "authenticated"}', true);
set local role authenticated;

-- Sin pagos: la renovación y el inicio se pueden cambiar libremente (siempre dentro de D5).
select lives_ok(
  $$update public.subscriptions set next_billing_date = '2025-03-31' where id = 'd7777777-0000-4000-8000-000000000001'$$,
  'sin pagos, la renovación se puede adelantar'
);
select lives_ok(
  $$update public.subscriptions set next_billing_date = '2025-02-28' where id = 'd7777777-0000-4000-8000-000000000001'$$,
  'sin pagos, la renovación se puede retrasar'
);

-- La RPC sigue funcionando con el trigger: abona 28/02 (pagado el 01/03) y avanza a 31/03;
-- después abona 31/03 (pagado el 31/03) y avanza a 30/04.
select results_eq(
  $$select r.next_billing_date
      from public.register_subscription_payment('d7777777-0000-4000-8000-000000000001', '2025-02-28', 10, '2025-03-01') r$$,
  $$values ('2025-03-31'::date)$$,
  'register_subscription_payment avanza la renovación con el trigger activo (28/02 → 31/03)'
);
select results_eq(
  $$select r.next_billing_date
      from public.register_subscription_payment('d7777777-0000-4000-8000-000000000001', '2025-03-31', 10, '2025-03-31') r$$,
  $$values ('2025-04-30'::date)$$,
  'un segundo pago también avanza la renovación (31/03 → 30/04)'
);

-- QA-002: la renovación no puede volver a un periodo abonado ni a uno anterior.
select throws_ok(
  $$update public.subscriptions set next_billing_date = '2025-03-31' where id = 'd7777777-0000-4000-8000-000000000001'$$,
  'P0001', 'next_billing_already_paid', 'la renovación no puede ser el último periodo abonado'
);
select throws_ok(
  $$update public.subscriptions set next_billing_date = '2025-02-28' where id = 'd7777777-0000-4000-8000-000000000001'$$,
  'P0001', 'next_billing_already_paid', 'la renovación no puede ser un periodo abonado anterior'
);
select lives_ok(
  $$update public.subscriptions set next_billing_date = '2025-05-31' where id = 'd7777777-0000-4000-8000-000000000001'$$,
  'la renovación se puede mover a un periodo posterior a los abonados'
);

-- QA-003: el inicio no puede quedar después de un pago ni en (o después de) un periodo abonado.
select throws_ok(
  $$update public.subscriptions set start_date = '2025-03-05', billing_anchor_day = 5, next_billing_date = '2025-06-05'
     where id = 'd7777777-0000-4000-8000-000000000001'$$,
  'P0001', 'start_date_after_payments', 'el inicio no puede ser posterior a la fecha del primer pago'
);
select throws_ok(
  $$update public.subscriptions set start_date = '2025-02-28', billing_anchor_day = 28, next_billing_date = '2025-05-28'
     where id = 'd7777777-0000-4000-8000-000000000001'$$,
  'P0001', 'start_date_after_payments', 'el inicio no puede coincidir con un periodo abonado'
);
select lives_ok(
  $$update public.subscriptions set start_date = '2025-01-15', billing_anchor_day = 15, next_billing_date = '2025-06-15'
     where id = 'd7777777-0000-4000-8000-000000000001'$$,
  'el inicio se puede adelantar a antes de los pagos'
);

-- Otras columnas: no se bloquean aunque la fila tenga pagos.
select lives_ok(
  $$update public.subscriptions set name = 'Pgtap renombrada', amount = 12.5 where id = 'd7777777-0000-4000-8000-000000000001'$$,
  'editar el nombre o el importe de una suscripción con pagos funciona'
);

reset role;
select results_eq(
  $$select start_date, next_billing_date, name from public.subscriptions where id = 'd7777777-0000-4000-8000-000000000001'$$,
  $$values ('2025-01-15'::date, '2025-06-15'::date, 'Pgtap renombrada'::text)$$,
  'los rechazos no cambiaron la fila; los cambios permitidos sí se guardaron'
);
select is(
  (select count(*) from public.payments where subscription_id = 'd7777777-0000-4000-8000-000000000001'),
  2::bigint,
  'los dos pagos siguen registrados'
);

-- Tras moverla con el trigger, la RPC sigue abonando la renovación pendiente.
set local role authenticated;
select results_eq(
  $$select r.next_billing_date
      from public.register_subscription_payment('d7777777-0000-4000-8000-000000000001', '2025-06-15', 10, '2025-06-15') r$$,
  $$values ('2025-07-15'::date)$$,
  'la RPC abona la renovación pendiente tras una edición permitida (15/06 → 15/07)'
);
reset role;

select * from finish();
