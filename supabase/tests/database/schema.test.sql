-- =============================================================================
-- SubscriptionHub — Tests de esquema con pgTAP (`npm run test:db` = `supabase test db`).
--
-- Se ejecutan contra el Supabase LOCAL como `postgres`, dentro de una transacción
-- que se deshace al final (no deja datos). Cubren lo que no puede verificarse con los
-- clientes de usuario de tests/integration/: catálogo (RLS, políticas, privilegios,
-- índices) y el borrado de una cuenta de auth.users con todos sus datos (D3).
-- Sin service_role.
-- =============================================================================
begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(34);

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
select table_privs_are('public', 'categories', 'authenticated', array['SELECT', 'INSERT', 'UPDATE', 'DELETE']);
select table_privs_are('public', 'subscriptions', 'authenticated', array['SELECT', 'INSERT', 'UPDATE', 'DELETE']);
select table_privs_are('public', 'payments', 'authenticated', array['SELECT', 'INSERT', 'UPDATE', 'DELETE']);
select is(
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.prosecdef),
  0::bigint,
  'no hay funciones SECURITY DEFINER en public'
);
select ok(
  (select proconfig @> array['search_path=""'] from pg_proc where oid = 'public.set_updated_at()'::regprocedure),
  'set_updated_at tiene search_path fijado'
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
insert into public.categories (id, user_id, name, color)
values ('c3333333-0000-4000-8000-000000000001', 'c3333333-3333-4333-8333-333333333333', 'Pgtap', '#ef4444');
insert into public.subscriptions (id, user_id, category_id, name, amount, billing_cycle, start_date,
                                  billing_anchor_day, next_billing_date)
values ('c3333333-0000-4000-8000-000000000002', 'c3333333-3333-4333-8333-333333333333',
        'c3333333-0000-4000-8000-000000000001', 'Pgtap', 10, 'monthly', '2026-01-31', 31, '2026-02-28');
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
