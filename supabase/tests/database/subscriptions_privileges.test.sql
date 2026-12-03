-- =============================================================================
-- SubscriptionHub — Privilegios de columna de subscriptions (etapa 5, pgTAP).
--
-- Migración 20261204120000_subscriptions_columns.sql: `authenticated` no tiene INSERT ni
-- UPDATE de tabla; solo INSERT de user_id y de los datos de la suscripción, y UPDATE de
-- los datos de la suscripción. id, created_at, updated_at y currency nunca se indican ni
-- se modifican; user_id no se modifica. Patrón de categories (ARCHITECTURE §10.6).
-- Se ejecuta como `postgres` en una transacción que se deshace. Sin service_role.
-- =============================================================================
begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(20);

select table_privs_are('public', 'subscriptions', 'authenticated', array['SELECT', 'DELETE'],
  'authenticated no tiene INSERT ni UPDATE de tabla en subscriptions');

-- Columnas que el usuario puede indicar al crear y modificar después.
select column_privs_are('public', 'subscriptions', 'category_id', 'authenticated', array['SELECT', 'INSERT', 'UPDATE']);
select column_privs_are('public', 'subscriptions', 'name', 'authenticated', array['SELECT', 'INSERT', 'UPDATE']);
select column_privs_are('public', 'subscriptions', 'description', 'authenticated', array['SELECT', 'INSERT', 'UPDATE']);
select column_privs_are('public', 'subscriptions', 'website_url', 'authenticated', array['SELECT', 'INSERT', 'UPDATE']);
select column_privs_are('public', 'subscriptions', 'amount', 'authenticated', array['SELECT', 'INSERT', 'UPDATE']);
select column_privs_are('public', 'subscriptions', 'billing_cycle', 'authenticated', array['SELECT', 'INSERT', 'UPDATE']);
select column_privs_are('public', 'subscriptions', 'status', 'authenticated', array['SELECT', 'INSERT', 'UPDATE']);
select column_privs_are('public', 'subscriptions', 'start_date', 'authenticated', array['SELECT', 'INSERT', 'UPDATE']);
select column_privs_are('public', 'subscriptions', 'billing_anchor_day', 'authenticated', array['SELECT', 'INSERT', 'UPDATE']);
select column_privs_are('public', 'subscriptions', 'next_billing_date', 'authenticated', array['SELECT', 'INSERT', 'UPDATE']);
select column_privs_are('public', 'subscriptions', 'cancelled_at', 'authenticated', array['SELECT', 'INSERT', 'UPDATE']);

-- user_id: insertable (default auth.uid(), RLS rechaza otro valor) pero no modificable.
select column_privs_are('public', 'subscriptions', 'user_id', 'authenticated', array['SELECT', 'INSERT']);

-- Columnas protegidas: solo lectura.
select column_privs_are('public', 'subscriptions', 'id', 'authenticated', array['SELECT']);
select column_privs_are('public', 'subscriptions', 'created_at', 'authenticated', array['SELECT']);
select column_privs_are('public', 'subscriptions', 'updated_at', 'authenticated', array['SELECT']);
select column_privs_are('public', 'subscriptions', 'currency', 'authenticated', array['SELECT']);

-- Sin privilegios de columna para anon, service_role ni PUBLIC.
select is(
  (select count(*) from information_schema.role_column_grants
   where table_schema = 'public' and table_name = 'subscriptions' and grantee in ('anon', 'service_role', 'PUBLIC')),
  0::bigint,
  'anon, service_role y PUBLIC no tienen privilegios de columna en subscriptions'
);

-- RLS sigue activado (y forzado) en subscriptions.
select ok(
  (select relrowsecurity and relforcerowsecurity from pg_class where oid = 'public.subscriptions'::regclass),
  'subscriptions mantiene RLS y FORCE RLS'
);

-- Las cuatro políticas de subscriptions no cambian.
select policies_are('public', 'subscriptions',
  array['subscriptions_select_own', 'subscriptions_insert_own', 'subscriptions_update_own', 'subscriptions_delete_own']);

select * from finish();
rollback;
