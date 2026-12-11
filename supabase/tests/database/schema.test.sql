-- =============================================================================
-- SubscriptionHub — Tests de esquema con pgTAP (`npm run test:db` = `supabase test db`).
--
-- Se ejecutan contra el Supabase LOCAL como `postgres`, dentro de una transacción
-- que se deshace al final (no deja datos). Cubren lo que no puede verificarse con los
-- clientes de usuario de tests/integration/: catálogo (RLS, políticas, privilegios,
-- índices) y el borrado de una cuenta de auth.users con todos sus datos (D3). Desde
-- la etapa 4, también las categorías predeterminadas (D16): la función SECURITY
-- DEFINER del trigger (única excepción), sus privilegios y la reejecución idempotente
-- de la inicialización, que requiere privilegios de `postgres`. Desde la etapa 6, la
-- segunda excepción (D17): `public.register_subscription_payment`, la única vía de
-- escritura de pagos (detalle en payments_register.test.sql).
-- Sin service_role.
-- =============================================================================
begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(60);

-- -----------------------------------------------------------------------------
-- Tablas, RLS y FORCE RLS
-- -----------------------------------------------------------------------------
select tables_are('public', array['categories', 'subscriptions', 'payments'], 'public solo contiene las 3 tablas del modelo');

select ok(
  (select bool_and(c.relrowsecurity) from pg_class c
   where c.oid in ('public.categories'::regclass, 'public.subscriptions'::regclass, 'public.payments'::regclass)),
  'RLS habilitado en las 3 tablas'
);
select ok(
  (select bool_and(c.relforcerowsecurity) from pg_class c
   where c.oid in ('public.categories'::regclass, 'public.subscriptions'::regclass, 'public.payments'::regclass)),
  'FORCE ROW LEVEL SECURITY en las 3 tablas'
);

-- -----------------------------------------------------------------------------
-- Políticas: una por operación y tabla, solo para authenticated
-- -----------------------------------------------------------------------------
select policies_are('public', 'categories',
  array['categories_select_own', 'categories_insert_own', 'categories_update_own', 'categories_delete_own']);
select policies_are('public', 'subscriptions',
  array['subscriptions_select_own', 'subscriptions_insert_own', 'subscriptions_update_own', 'subscriptions_delete_own']);
select policies_are('public', 'payments',
  array['payments_select_own', 'payments_insert_own', 'payments_update_own', 'payments_delete_own']);

select is(
  (select count(*) from pg_policies where schemaname = 'public' and roles <> array['authenticated']::name[]),
  0::bigint,
  'todas las políticas se aplican solo al rol authenticated'
);
select is(
  (select count(*) from pg_policies where schemaname = 'public' and permissive <> 'PERMISSIVE'),
  0::bigint,
  'no hay políticas restrictivas inesperadas'
);
select is(
  (select array_agg(cmd order by cmd) from pg_policies where schemaname = 'public' and tablename = 'payments'),
  array['DELETE', 'INSERT', 'SELECT', 'UPDATE']::text[],
  'payments tiene una política por operación'
);
select ok(
  (select bool_and(with_check is not null) from pg_policies where schemaname = 'public' and cmd in ('INSERT', 'UPDATE')),
  'todas las políticas de insert y update tienen WITH CHECK'
);
select ok(
  (select bool_and(qual is not null) from pg_policies where schemaname = 'public' and cmd in ('SELECT', 'UPDATE', 'DELETE')),
  'todas las políticas de select, update y delete tienen USING'
);

-- -----------------------------------------------------------------------------
-- Privilegios: nada para anon ni service_role; CRUD para authenticated
-- -----------------------------------------------------------------------------
select is(
  (select count(*) from information_schema.role_table_grants
   where table_schema = 'public' and grantee in ('anon', 'service_role', 'PUBLIC')),
  0::bigint,
  'anon, service_role y PUBLIC no tienen privilegios sobre las tablas'
);
-- H3 etapa 4: en categories, UPDATE solo de las columnas name y color (privilegios de
-- columna); id, user_id, created_at y updated_at no se pueden modificar por la API.
-- H4 (issue #12): INSERT solo de user_id, name y color; id, created_at y updated_at
-- toman siempre su valor por defecto. Ni INSERT ni UPDATE de tabla.
select table_privs_are('public', 'categories', 'authenticated', array['SELECT', 'DELETE']);
select column_privs_are('public', 'categories', 'name', 'authenticated', array['SELECT', 'INSERT', 'UPDATE']);
select column_privs_are('public', 'categories', 'color', 'authenticated', array['SELECT', 'INSERT', 'UPDATE']);
select column_privs_are('public', 'categories', 'user_id', 'authenticated', array['SELECT', 'INSERT']);
select column_privs_are('public', 'categories', 'id', 'authenticated', array['SELECT']);
select column_privs_are('public', 'categories', 'created_at', 'authenticated', array['SELECT']);
select column_privs_are('public', 'categories', 'updated_at', 'authenticated', array['SELECT']);
select is(
  (select count(*) from information_schema.role_column_grants
   where table_schema = 'public' and grantee in ('anon', 'service_role', 'PUBLIC')),
  0::bigint,
  'anon, service_role y PUBLIC no tienen privilegios de columna'
);
-- Etapa 5: en subscriptions, INSERT y UPDATE solo por columnas (detalle en
-- subscriptions_privileges.test.sql).
select table_privs_are('public', 'subscriptions', 'authenticated', array['SELECT', 'DELETE']);
-- Etapa 6 (D18): en payments, authenticated solo lee; los pagos se escriben con
-- register_subscription_payment (detalle en payments_register.test.sql).
select table_privs_are('public', 'payments', 'authenticated', array['SELECT']);
-- D17 (etapa 6) y ADR-15 (etapa 12): las únicas funciones SECURITY DEFINER de public son
-- register_subscription_payment y create_demo_data (detalle en demo_mode.test.sql).
select is(
  (select array_agg(p.proname::text order by p.proname) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.prosecdef),
  array['create_demo_data', 'register_subscription_payment']::text[],
  'las únicas funciones SECURITY DEFINER de public son register_subscription_payment (D17) y create_demo_data (ADR-15)'
);
-- D16 (etapa 4), D17 (etapa 6) y ADR-15 (etapa 12): las únicas funciones SECURITY DEFINER del
-- proyecto son la del trigger de categorías predeterminadas y la limpieza de usuarios demo
-- (esquema no expuesto `private`), el registro de pagos y la carga de datos de la demo.
select is(
  (select array_agg(n.nspname || '.' || p.proname order by n.nspname, p.proname) from pg_proc p
   join pg_namespace n on n.oid = p.pronamespace
   where n.nspname in ('public', 'private') and p.prosecdef),
  array['private.handle_new_user_default_categories', 'private.purge_expired_demo_users',
        'public.create_demo_data', 'public.register_subscription_payment']::text[],
  'las únicas funciones SECURITY DEFINER de public/private son las de D16, D17 y ADR-15'
);
select ok(
  (select proconfig @> array['search_path=""'] from pg_proc where oid = 'public.set_updated_at()'::regprocedure),
  'set_updated_at tiene search_path fijado'
);

-- -----------------------------------------------------------------------------
-- Categorías predeterminadas (D16, etapa 4): esquema private, funciones y trigger
-- -----------------------------------------------------------------------------
select functions_are('private',
  array['add_billing_period', 'create_default_categories', 'guard_subscription_paid_periods', 'handle_new_user_default_categories',
        'purge_expired_demo_users'],
  'private solo contiene las funciones de categorías predeterminadas, el cálculo de la renovación (etapa 6), la guarda de periodos abonados (etapa 9) y la limpieza de usuarios demo (etapa 12)');
select ok(
  (select bool_and(proconfig @> array['search_path=""']) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'private'),
  'las funciones de private tienen search_path vacío'
);
select is(
  (select array_agg(distinct pg_get_userbyid(p.proowner)::text) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'private'),
  array['postgres']::text[],
  'las funciones de private pertenecen a postgres'
);
select is(
  (select prosecdef from pg_proc where oid = 'private.create_default_categories(uuid)'::regprocedure),
  false,
  'create_default_categories es SECURITY INVOKER'
);
select ok(
  not has_function_privilege('anon', 'private.handle_new_user_default_categories()', 'execute')
  and not has_function_privilege('authenticated', 'private.handle_new_user_default_categories()', 'execute')
  and not has_function_privilege('service_role', 'private.handle_new_user_default_categories()', 'execute'),
  'anon, authenticated y service_role no pueden ejecutar la función del trigger'
);
select ok(
  not has_function_privilege('anon', 'private.create_default_categories(uuid)', 'execute')
  and not has_function_privilege('authenticated', 'private.create_default_categories(uuid)', 'execute')
  and not has_function_privilege('service_role', 'private.create_default_categories(uuid)', 'execute'),
  'anon, authenticated y service_role no pueden ejecutar create_default_categories'
);
select is(
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace,
     lateral aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
   where n.nspname = 'private' and a.privilege_type = 'EXECUTE' and a.grantee = 0),
  0::bigint,
  'PUBLIC no tiene EXECUTE sobre las funciones de private'
);
select ok(
  not has_schema_privilege('anon', 'private', 'usage')
  and not has_schema_privilege('authenticated', 'private', 'usage')
  and not has_schema_privilege('service_role', 'private', 'usage'),
  'anon, authenticated y service_role no tienen USAGE sobre el esquema private'
);
select has_trigger('auth', 'users', 'on_auth_user_created_default_categories',
  'auth.users tiene el trigger de categorías predeterminadas');
select trigger_is('auth', 'users', 'on_auth_user_created_default_categories',
  'private', 'handle_new_user_default_categories', 'el trigger llama a private.handle_new_user_default_categories');
select ok(
  (select (t.tgtype & 1) = 1 and (t.tgtype & 2) = 0 and (t.tgtype & 4) = 4 and (t.tgtype & 16) = 0
   from pg_trigger t where t.tgname = 'on_auth_user_created_default_categories'),
  'el trigger es AFTER INSERT FOR EACH ROW (no se dispara en UPDATE)'
);

-- -----------------------------------------------------------------------------
-- Índices (D10)
-- -----------------------------------------------------------------------------
select has_index('public', 'categories', 'categories_user_id_lower_name_key', 'índice único (user_id, lower(name))');
select has_index('public', 'categories', 'categories_id_user_id_key', array['id', 'user_id']);
select has_index('public', 'subscriptions', 'subscriptions_user_id_status_idx', array['user_id', 'status']);
select has_index('public', 'subscriptions', 'subscriptions_user_id_category_id_idx', array['user_id', 'category_id']);
select has_index('public', 'subscriptions', 'subscriptions_user_id_next_billing_date_idx', array['user_id', 'next_billing_date']);
select has_index('public', 'subscriptions', 'subscriptions_id_user_id_key', array['id', 'user_id']);
select has_index('public', 'payments', 'payments_user_id_payment_date_idx', 'índice (user_id, payment_date desc)');
select has_index('public', 'payments', 'payments_subscription_id_billing_period_key', array['subscription_id', 'billing_period']);

-- -----------------------------------------------------------------------------
-- Tipos y columnas clave (D1, D4, D5, D7)
-- -----------------------------------------------------------------------------
select enum_has_labels('public', 'billing_cycle', array['monthly', 'quarterly', 'semiannual', 'yearly']);
select enum_has_labels('public', 'subscription_status', array['active', 'paused', 'cancelled']);
select col_type_is('public', 'subscriptions', 'amount', 'numeric(10,2)', 'subscriptions.amount es numeric(10,2)');
select col_type_is('public', 'subscriptions', 'next_billing_date', 'date', 'subscriptions.next_billing_date es date');
select col_type_is('public', 'payments', 'billing_period', 'date', 'payments.billing_period es date');

-- -----------------------------------------------------------------------------
-- Borrados (D2, D3): datos propios de este test, creados como postgres
-- -----------------------------------------------------------------------------
insert into auth.users (id, aud, role, email, instance_id)
values ('c3333333-3333-4333-8333-333333333333', 'authenticated', 'authenticated', 'pgtap@example.test',
        '00000000-0000-0000-0000-000000000000');
-- D16: crear la cuenta crea sus 10 categorías predeterminadas (nombres y colores).
select results_eq(
  $$select name, color from public.categories where user_id = 'c3333333-3333-4333-8333-333333333333' order by name$$,
  $$values ('Almacenamiento', '#64748b'), ('Educación', '#eab308'), ('Entretenimiento', '#ef4444'),
           ('Gaming', '#f97316'), ('Inteligencia artificial', '#8b5cf6'), ('Música', '#ec4899'),
           ('Otros', '#64748b'), ('Productividad', '#3b82f6'), ('Salud y bienestar', '#22c55e'),
           ('Software', '#14b8a6')$$,
  'una cuenta nueva recibe las 10 categorías predeterminadas'
);
-- Idempotente: reejecutar la inicialización (dos veces) no duplica nada.
select lives_ok(
  $$select private.create_default_categories('c3333333-3333-4333-8333-333333333333');
    select private.create_default_categories('c3333333-3333-4333-8333-333333333333')$$,
  'reejecutar la inicialización no falla'
);
select is(
  (select count(*) from public.categories where user_id = 'c3333333-3333-4333-8333-333333333333'),
  10::bigint,
  'reejecutar la inicialización no duplica categorías (on conflict do nothing)'
);
-- Una categoría eliminada no se recrea al modificar la cuenta (p. ej. al iniciar
-- sesión Auth actualiza last_sign_in_at): el trigger solo se dispara en el INSERT.
delete from public.categories where user_id = 'c3333333-3333-4333-8333-333333333333' and name = 'Otros';
update auth.users set last_sign_in_at = now(), raw_user_meta_data = '{"x": 1}'::jsonb
where id = 'c3333333-3333-4333-8333-333333333333';
select is(
  (select count(*) from public.categories where user_id = 'c3333333-3333-4333-8333-333333333333' and name = 'Otros'),
  0::bigint,
  'una categoría predeterminada eliminada no se recrea al actualizar la cuenta'
);
-- Un nombre equivalente sin distinguir mayúsculas evita el duplicado de la predeterminada.
update public.categories set name = 'MÚSICA'
where user_id = 'c3333333-3333-4333-8333-333333333333' and name = 'Música';
select lives_ok(
  $$select private.create_default_categories('c3333333-3333-4333-8333-333333333333')$$,
  'reinicializar con un nombre equivalente no falla'
);
select is(
  (select count(*) from public.categories
   where user_id = 'c3333333-3333-4333-8333-333333333333' and lower(name) = lower('Música')),
  1::bigint,
  'la inicialización no duplica un nombre que solo difiere en mayúsculas'
);
-- Las cuentas siguientes también reciben las suyas (registros propios, no compartidos).
insert into auth.users (id, aud, role, email, instance_id)
values ('c4444444-4444-4444-8444-444444444444', 'authenticated', 'authenticated', 'pgtap2@example.test',
        '00000000-0000-0000-0000-000000000000');
select is(
  (select count(*) from public.categories where user_id = 'c4444444-4444-4444-8444-444444444444'),
  10::bigint,
  'cada cuenta recibe sus propias 10 categorías'
);

insert into public.categories (id, user_id, name, color)
values ('c3333333-0000-4000-8000-000000000001', 'c3333333-3333-4333-8333-333333333333', 'Pgtap', '#ef4444');
insert into public.subscriptions (id, user_id, category_id, name, amount, billing_cycle, start_date,
                                  billing_anchor_day, next_billing_date)
values ('c3333333-0000-4000-8000-000000000002', 'c3333333-3333-4333-8333-333333333333',
        'c3333333-0000-4000-8000-000000000001', 'Pgtap', 10, 'monthly', '2026-01-31', 31, '2026-02-28');
-- Pago insertado como postgres (los usuarios solo pueden registrarlo con la función, D18).
insert into public.payments (user_id, subscription_id, amount, payment_date, billing_period)
values ('c3333333-3333-4333-8333-333333333333', 'c3333333-0000-4000-8000-000000000002', 10, '2026-01-31', '2026-01-31');

select throws_ok(
  $$delete from public.categories where id = 'c3333333-0000-4000-8000-000000000001'$$,
  '23503', null, 'una categoría en uso no se puede borrar (D2)'
);
select throws_ok(
  $$delete from public.subscriptions where id = 'c3333333-0000-4000-8000-000000000002'$$,
  '23503', null, 'una suscripción con pagos no se puede borrar (D3)'
);
select lives_ok(
  $$delete from auth.users where id = 'c3333333-3333-4333-8333-333333333333'$$,
  'borrar la cuenta borra en cascada categorías, suscripciones y pagos (NO ACTION, no RESTRICT)'
);
select is(
  (select count(*) from public.categories where user_id = 'c3333333-3333-4333-8333-333333333333')
    + (select count(*) from public.subscriptions where user_id = 'c3333333-3333-4333-8333-333333333333')
    + (select count(*) from public.payments where user_id = 'c3333333-3333-4333-8333-333333333333'),
  0::bigint,
  'no quedan datos del usuario borrado'
);

select * from finish();
rollback;
