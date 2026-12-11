-- =============================================================================
-- SubscriptionHub — Modo demo (etapa 12, pgTAP).
--
-- Migración 20261210120000_demo_mode.sql (ADR-15):
-- - `public.create_demo_data()`: SECURITY DEFINER con search_path vacío, propiedad de
--   postgres y EXECUTE solo para authenticated. Solo actúa sobre auth.uid(), exige un
--   usuario anónimo (claim del JWT Y auth.users.is_anonymous) y es idempotente.
-- - `private.purge_expired_demo_users()`: SECURITY DEFINER con search_path vacío, propiedad
--   de postgres y sin EXECUTE para PUBLIC, anon, authenticated ni service_role. Borra solo
--   los usuarios anónimos de más de 24 h (y sus datos, en cascada).
-- - Tarea de pg_cron `purge-expired-demo-users` (cada hora, como postgres).
-- Se ejecuta como `postgres` en una transacción que se deshace; las llamadas a la RPC se
-- hacen con `set local role` y los claims del JWT de un usuario de prueba. Sin service_role.
-- =============================================================================
begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(40);

-- -----------------------------------------------------------------------------
-- Propiedades de public.create_demo_data()
-- -----------------------------------------------------------------------------
select has_function('public', 'create_demo_data', array[]::text[]);
select is(
  (select prosecdef from pg_proc where oid = 'public.create_demo_data()'::regprocedure),
  true,
  'create_demo_data es SECURITY DEFINER'
);
select ok(
  (select proconfig @> array['search_path=""'] from pg_proc where oid = 'public.create_demo_data()'::regprocedure),
  'create_demo_data tiene search_path vacío'
);
select is(
  (select pg_get_userbyid(proowner)::text from pg_proc where oid = 'public.create_demo_data()'::regprocedure),
  'postgres',
  'create_demo_data pertenece a postgres'
);
select ok(
  has_function_privilege('authenticated', 'public.create_demo_data()', 'execute'),
  'authenticated puede ejecutar create_demo_data'
);
select ok(
  not has_function_privilege('anon', 'public.create_demo_data()', 'execute')
  and not has_function_privilege('service_role', 'public.create_demo_data()', 'execute'),
  'anon y service_role no pueden ejecutar create_demo_data'
);
select is(
  (select count(*) from pg_proc p, lateral aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
   where p.oid = 'public.create_demo_data()'::regprocedure and a.privilege_type = 'EXECUTE' and a.grantee = 0),
  0::bigint,
  'PUBLIC no tiene EXECUTE sobre create_demo_data'
);

-- -----------------------------------------------------------------------------
-- Propiedades de private.purge_expired_demo_users()
-- -----------------------------------------------------------------------------
select has_function('private', 'purge_expired_demo_users', array[]::text[]);
select is(
  (select prosecdef from pg_proc where oid = 'private.purge_expired_demo_users()'::regprocedure),
  true,
  'purge_expired_demo_users es SECURITY DEFINER'
);
select ok(
  (select proconfig @> array['search_path=""'] from pg_proc where oid = 'private.purge_expired_demo_users()'::regprocedure),
  'purge_expired_demo_users tiene search_path vacío'
);
select is(
  (select pg_get_userbyid(proowner)::text from pg_proc where oid = 'private.purge_expired_demo_users()'::regprocedure),
  'postgres',
  'purge_expired_demo_users pertenece a postgres'
);
select ok(
  not has_function_privilege('anon', 'private.purge_expired_demo_users()', 'execute')
  and not has_function_privilege('authenticated', 'private.purge_expired_demo_users()', 'execute')
  and not has_function_privilege('service_role', 'private.purge_expired_demo_users()', 'execute'),
  'anon, authenticated y service_role no pueden ejecutar purge_expired_demo_users'
);
select is(
  (select count(*) from pg_proc p, lateral aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
   where p.oid = 'private.purge_expired_demo_users()'::regprocedure and a.privilege_type = 'EXECUTE' and a.grantee = 0),
  0::bigint,
  'PUBLIC no tiene EXECUTE sobre purge_expired_demo_users'
);

-- -----------------------------------------------------------------------------
-- pg_cron: extensión y tarea horaria
-- -----------------------------------------------------------------------------
select ok(
  exists (select 1 from pg_extension where extname = 'pg_cron'),
  'la extensión pg_cron está instalada'
);
select results_eq(
  $$select schedule, command, username, active from cron.job where jobname = 'purge-expired-demo-users'$$,
  $$values ('17 * * * *'::text, 'select private.purge_expired_demo_users()'::text, 'postgres'::text, true)$$,
  'la tarea purge-expired-demo-users existe, es horaria, se ejecuta como postgres y está activa'
);

-- -----------------------------------------------------------------------------
-- Datos de prueba (como postgres): cuentas registradas y anónimas con distintas edades.
--   e1… registrada creada hace 48 h (con datos)  → se conserva
--   e2… anónima creada hace 48 h (con datos)     → se borra con sus datos
--   e3… anónima creada hace 1 h                  → se conserva
--   e4… anónima creada hace 23 h 59 min          → se conserva
--   e5… anónima creada hace 24 h y 1 min         → se borra
--   e6… anónima recién creada (para la RPC)
--   e7… registrada recién creada (para la RPC)
-- -----------------------------------------------------------------------------
insert into auth.users (id, aud, role, email, is_anonymous, created_at, instance_id)
values
  ('e1111111-1111-4111-8111-111111111111', 'authenticated', 'authenticated', 'pgtap-demo-registered@example.test', false,
   now() - interval '48 hours', '00000000-0000-0000-0000-000000000000'),
  ('e2222222-2222-4222-8222-222222222222', 'authenticated', 'authenticated', null, true,
   now() - interval '48 hours', '00000000-0000-0000-0000-000000000000'),
  ('e3333333-3333-4333-8333-333333333333', 'authenticated', 'authenticated', null, true,
   now() - interval '1 hour', '00000000-0000-0000-0000-000000000000'),
  ('e4444444-4444-4444-8444-444444444444', 'authenticated', 'authenticated', null, true,
   now() - interval '23 hours 59 minutes', '00000000-0000-0000-0000-000000000000'),
  ('e5555555-5555-4555-8555-555555555555', 'authenticated', 'authenticated', null, true,
   now() - interval '24 hours 1 minute', '00000000-0000-0000-0000-000000000000'),
  ('e6666666-6666-4666-8666-666666666666', 'authenticated', 'authenticated', null, true,
   now(), '00000000-0000-0000-0000-000000000000'),
  ('e7777777-7777-4777-8777-777777777777', 'authenticated', 'authenticated', 'pgtap-demo-registered2@example.test', false,
   now(), '00000000-0000-0000-0000-000000000000');

select is(
  (select count(*) from public.categories where user_id = 'e6666666-6666-4666-8666-666666666666'),
  10::bigint,
  'un usuario anónimo también recibe las 10 categorías predeterminadas (trigger D16)'
);

-- -----------------------------------------------------------------------------
-- create_demo_data: rechazos
-- -----------------------------------------------------------------------------
-- Sin sesión (rol anon): sin EXECUTE.
set local role anon;
select throws_ok($$select public.create_demo_data()$$, '42501', null, 'anon no puede ejecutar create_demo_data');
reset role;

-- Cuenta registrada (claim is_anonymous = false).
select set_config('request.jwt.claims',
  '{"sub": "e7777777-7777-4777-8777-777777777777", "role": "authenticated", "is_anonymous": false}', true);
set local role authenticated;
select throws_ok($$select public.create_demo_data()$$, 'P0001', 'not_anonymous',
  'una cuenta registrada no puede cargar datos de ejemplo');
reset role;

-- Claim is_anonymous = true pero la cuenta NO es anónima en auth.users: también se rechaza.
select set_config('request.jwt.claims',
  '{"sub": "e7777777-7777-4777-8777-777777777777", "role": "authenticated", "is_anonymous": true}', true);
set local role authenticated;
select throws_ok($$select public.create_demo_data()$$, 'P0001', 'not_anonymous',
  'el claim is_anonymous no basta si la cuenta no es anónima en auth.users');
reset role;

-- Cuenta anónima en auth.users pero sin el claim is_anonymous en el token: se rechaza.
select set_config('request.jwt.claims',
  '{"sub": "e6666666-6666-4666-8666-666666666666", "role": "authenticated"}', true);
set local role authenticated;
select throws_ok($$select public.create_demo_data()$$, 'P0001', 'not_anonymous',
  'sin el claim is_anonymous se rechaza aunque la cuenta sea anónima');
reset role;

-- Sin sub (authenticated sin usuario).
select set_config('request.jwt.claims', '{"role": "authenticated", "is_anonymous": true}', true);
set local role authenticated;
select throws_ok($$select public.create_demo_data()$$, 'P0001', 'not_authenticated',
  'sin usuario en el token se rechaza (not_authenticated)');
reset role;

select is(
  (select count(*) from public.subscriptions
   where user_id in ('e6666666-6666-4666-8666-666666666666', 'e7777777-7777-4777-8777-777777777777')),
  0::bigint,
  'los rechazos no crean ninguna suscripción'
);

-- -----------------------------------------------------------------------------
-- create_demo_data: éxito e idempotencia (usuario anónimo e6…)
-- -----------------------------------------------------------------------------
select set_config('request.jwt.claims',
  '{"sub": "e6666666-6666-4666-8666-666666666666", "role": "authenticated", "is_anonymous": true}', true);
set local role authenticated;
select is(public.create_demo_data(), true, 'la primera llamada de un usuario anónimo crea los datos (true)');
select is(public.create_demo_data(), false, 'la segunda llamada no hace nada (false, idempotente)');
reset role;

select is(
  (select count(*) from public.subscriptions where user_id = 'e6666666-6666-4666-8666-666666666666'),
  9::bigint,
  'el usuario demo tiene 9 suscripciones (una sola vez)'
);
select results_eq(
  $$select status::text, count(*) from public.subscriptions
    where user_id = 'e6666666-6666-4666-8666-666666666666' group by status order by status::text$$,
  $$values ('active'::text, 7::bigint), ('cancelled', 1), ('paused', 1)$$,
  'suscripciones activas, pausadas y canceladas'
);
select is(
  (select count(distinct billing_cycle) from public.subscriptions where user_id = 'e6666666-6666-4666-8666-666666666666'),
  4::bigint,
  'las cuatro periodicidades'
);
select ok(
  (select count(*) > 0 from public.payments where user_id = 'e6666666-6666-4666-8666-666666666666'),
  'el usuario demo tiene pagos'
);
select is(
  (select count(*) from public.payments p join public.subscriptions s on s.id = p.subscription_id
   where p.user_id = 'e6666666-6666-4666-8666-666666666666'
     and (p.payment_date > (timezone('Europe/Madrid', now()))::date
          or p.billing_period >= s.next_billing_date
          or s.user_id <> p.user_id)),
  0::bigint,
  'ningún pago es futuro ni posterior a la renovación pendiente, y todos son de la misma cuenta'
);
select is(
  (select count(*) from public.categories where user_id = 'e6666666-6666-4666-8666-666666666666'),
  10::bigint,
  'reutiliza las categorías predeterminadas (no crea categorías nuevas)'
);
select is(
  (select count(*) from public.subscriptions s join public.categories c on c.id = s.category_id
   where s.user_id = 'e6666666-6666-4666-8666-666666666666' and c.user_id = s.user_id),
  9::bigint,
  'todas las suscripciones usan categorías propias'
);
select is(
  (select count(*) from public.subscriptions where user_id <> 'e6666666-6666-4666-8666-666666666666'
   and user_id in ('e1111111-1111-4111-8111-111111111111', 'e7777777-7777-4777-8777-777777777777')),
  0::bigint,
  'create_demo_data no crea datos en otras cuentas'
);

-- -----------------------------------------------------------------------------
-- purge_expired_demo_users: solo anónimos de más de 24 h, con sus datos en cascada
-- -----------------------------------------------------------------------------
-- Datos (como postgres) de la registrada antigua e1… y de la anónima antigua e2…, con pagos.
insert into public.subscriptions (id, user_id, name, amount, billing_cycle, start_date, billing_anchor_day, next_billing_date)
values
  ('e1111111-0000-4000-8000-000000000001', 'e1111111-1111-4111-8111-111111111111', 'Pgtap registrada', 10, 'monthly',
   '2025-01-10', 10, '2025-02-10'),
  ('e2222222-0000-4000-8000-000000000001', 'e2222222-2222-4222-8222-222222222222', 'Pgtap anónima', 10, 'monthly',
   '2025-01-10', 10, '2025-02-10');
insert into public.payments (user_id, subscription_id, amount, payment_date, billing_period)
values
  ('e1111111-1111-4111-8111-111111111111', 'e1111111-0000-4000-8000-000000000001', 10, '2025-02-10', '2025-02-10'),
  ('e2222222-2222-4222-8222-222222222222', 'e2222222-0000-4000-8000-000000000001', 10, '2025-02-10', '2025-02-10');

-- Los roles de la API no pueden ejecutarla (ni siquiera ven el esquema private).
set local role anon;
select throws_ok($$select private.purge_expired_demo_users()$$, '42501', null,
  'anon no puede ejecutar purge_expired_demo_users');
reset role;
select set_config('request.jwt.claims',
  '{"sub": "e3333333-3333-4333-8333-333333333333", "role": "authenticated", "is_anonymous": true}', true);
set local role authenticated;
select throws_ok($$select private.purge_expired_demo_users()$$, '42501', null,
  'authenticated (también un usuario demo) no puede ejecutar purge_expired_demo_users');
reset role;
select set_config('request.jwt.claims', '', true);

select ok(private.purge_expired_demo_users() >= 2, 'la limpieza devuelve cuántos usuarios borró (al menos los 2 caducados)');

select is(
  (select array_agg(id::text order by id) from auth.users where id in (
     'e1111111-1111-4111-8111-111111111111', 'e2222222-2222-4222-8222-222222222222',
     'e3333333-3333-4333-8333-333333333333', 'e4444444-4444-4444-8444-444444444444',
     'e5555555-5555-4555-8555-555555555555', 'e6666666-6666-4666-8666-666666666666',
     'e7777777-7777-4777-8777-777777777777')),
  array['e1111111-1111-4111-8111-111111111111', 'e3333333-3333-4333-8333-333333333333',
        'e4444444-4444-4444-8444-444444444444', 'e6666666-6666-4666-8666-666666666666',
        'e7777777-7777-4777-8777-777777777777'],
  'solo se borran los anónimos de más de 24 h; se conservan los registrados y los anónimos recientes'
);
select is(
  (select count(*) from public.categories where user_id = 'e2222222-2222-4222-8222-222222222222')
  + (select count(*) from public.subscriptions where user_id = 'e2222222-2222-4222-8222-222222222222')
  + (select count(*) from public.payments where user_id = 'e2222222-2222-4222-8222-222222222222'),
  0::bigint,
  'los datos del anónimo caducado se borran en cascada (categorías, suscripciones y pagos)'
);
select results_eq(
  $$select (select count(*) from public.categories where user_id = 'e1111111-1111-4111-8111-111111111111'),
           (select count(*) from public.subscriptions where user_id = 'e1111111-1111-4111-8111-111111111111'),
           (select count(*) from public.payments where user_id = 'e1111111-1111-4111-8111-111111111111')$$,
  $$values (10::bigint, 1::bigint, 1::bigint)$$,
  'la cuenta registrada antigua conserva todos sus datos'
);
select is(
  (select count(*) from public.subscriptions where user_id = 'e6666666-6666-4666-8666-666666666666'),
  9::bigint,
  'el usuario demo reciente conserva sus datos'
);
select is(private.purge_expired_demo_users(), 0, 'una segunda limpieza inmediata no borra nada más');

select * from finish();
rollback;
