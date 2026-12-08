-- =============================================================================
-- SubscriptionHub — Datos de ejemplo SOLO para desarrollo y pruebas locales.
--
-- Lo aplica `npx supabase db reset` (config.jsonc → db.seed) sobre el Supabase LOCAL.
-- Nunca se aplica en producción: `supabase db push` no ejecuta el seed salvo con
-- `--include-seed`, que está prohibido en este proyecto (docs/ARCHITECTURE.md §9).
--
-- Usuarios ficticios (contraseña común documentada en docs/LOCAL_DEVELOPMENT.md):
--   ana@example.test    / subscriptionhub-demo
--   bruno@example.test  / subscriptionhub-demo
--
-- Los usuarios se crean directamente en auth.users + auth.identities (con la
-- contraseña cifrada con bcrypt mediante pgcrypto), igual que los crea Supabase Auth.
-- Así el seed es reproducible y no necesita la API ni la clave service_role.
-- Las fechas son fijas (reproducibles); la aplicación avanza next_billing_date al
-- mostrar si la almacenada es anterior a hoy (RN-05, etapa 5).
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Usuarios
-- -----------------------------------------------------------------------------
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change,
  email_change_token_current, phone_change, phone_change_token, reauthentication_token,
  is_sso_user, is_anonymous
)
select
  '00000000-0000-0000-0000-000000000000', u.id, 'authenticated', 'authenticated', u.email,
  extensions.crypt('subscriptionhub-demo', extensions.gen_salt('bf')), now(),
  '{"provider": "email", "providers": ["email"]}'::jsonb, '{}'::jsonb, now(), now(),
  '', '', '', '', '', '', '', '',
  false, false
from (
  values
    ('a1111111-1111-4111-8111-111111111111'::uuid, 'ana@example.test'),
    ('b2222222-2222-4222-8222-222222222222'::uuid, 'bruno@example.test')
) as u (id, email);

insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
select
  gen_random_uuid(), u.id, u.id::text,
  jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true, 'phone_verified', false),
  'email', now(), now(), now()
from auth.users u
where u.id in ('a1111111-1111-4111-8111-111111111111', 'b2222222-2222-4222-8222-222222222222');

-- -----------------------------------------------------------------------------
-- Categorías: NO se insertan aquí. Desde la etapa 4, el trigger
-- on_auth_user_created_default_categories (migración 20261202120000) crea las 10
-- categorías predeterminadas de cada cuenta al insertarla en auth.users, también
-- para ana y bruno (mismos nombres en usuarios distintos). Las suscripciones de
-- abajo usan 4 de ellas: Entretenimiento, Música, Productividad e Inteligencia
-- artificial. Resultado del seed: 2 cuentas, 20 categorías, 13 suscripciones y
-- 13 pagos.
-- -----------------------------------------------------------------------------

-- -----------------------------------------------------------------------------
-- Suscripciones: 4 periodicidades, 3 estados, fin de mes (ancla 31 → 28 feb / 30 abr)
-- billing_anchor_day = día de start_date; next_billing_date coherente con las checks.
-- -----------------------------------------------------------------------------
insert into public.subscriptions (
  user_id, category_id, name, description, website_url, amount, billing_cycle, status,
  start_date, billing_anchor_day, next_billing_date, cancelled_at
)
select
  s.user_id,
  (select c.id from public.categories c where c.user_id = s.user_id and c.name = s.category_name),
  s.name, s.description, s.website_url, s.amount, s.billing_cycle::public.billing_cycle,
  s.status::public.subscription_status, s.start_date, extract(day from s.start_date)::smallint,
  s.next_billing_date, s.cancelled_at
from (
  values
    -- Ana -------------------------------------------------------------------
    ('a1111111-1111-4111-8111-111111111111'::uuid, 'Entretenimiento', 'Netflix',
      'Plan estándar con anuncios.', 'https://www.netflix.com', 13.99, 'monthly', 'active',
      '2025-01-15'::date, '2026-12-15'::date, null::timestamptz),
    -- Ancla 31, mensual: diciembre tiene 31 días.
    ('a1111111-1111-4111-8111-111111111111'::uuid, 'Música', 'Spotify Premium',
      null, 'https://www.spotify.com', 11.99, 'monthly', 'active',
      '2024-01-31'::date, '2026-12-31'::date, null::timestamptz),
    -- Ancla 30, trimestral: la próxima cae en febrero (28).
    ('a1111111-1111-4111-8111-111111111111'::uuid, 'Productividad', 'Notion Plus',
      'Facturación trimestral.', 'https://www.notion.so', 30.00, 'quarterly', 'active',
      '2025-11-30'::date, '2027-02-28'::date, null::timestamptz),
    -- Ancla 31, semestral: la próxima cae en abril (30).
    ('a1111111-1111-4111-8111-111111111111'::uuid, 'Inteligencia artificial', 'Claude Pro',
      null, 'https://claude.ai', 108.00, 'semiannual', 'active',
      '2025-10-31'::date, '2027-04-30'::date, null::timestamptz),
    -- Ancla 29 (año bisiesto), anual: la próxima cae el 28 de febrero.
    ('a1111111-1111-4111-8111-111111111111'::uuid, 'Productividad', 'Microsoft 365 Personal',
      null, 'https://www.microsoft.com/microsoft-365', 99.00, 'yearly', 'active',
      '2024-02-29'::date, '2027-02-28'::date, null::timestamptz),
    ('a1111111-1111-4111-8111-111111111111'::uuid, 'Inteligencia artificial', 'ChatGPT Plus',
      'Pausada durante las vacaciones.', 'https://chatgpt.com', 23.00, 'monthly', 'paused',
      '2025-03-10'::date, '2026-12-10'::date, null::timestamptz),
    ('a1111111-1111-4111-8111-111111111111'::uuid, 'Entretenimiento', 'HBO Max',
      null, null, 9.99, 'monthly', 'cancelled',
      '2025-06-20'::date, '2026-10-20'::date, '2026-09-20 10:00:00+02'::timestamptz),
    -- Sin categoría y con inicio futuro: la próxima renovación es la primera del calendario
    -- posterior al inicio (n = 1, etapa 5: debe ser posterior a la fecha de inicio).
    ('a1111111-1111-4111-8111-111111111111'::uuid, null, 'Periódico digital',
      'Suscripción anual al diario.', null, 49.00, 'yearly', 'active',
      '2026-12-20'::date, '2027-12-20'::date, null::timestamptz),
    -- Bruno -----------------------------------------------------------------
    ('b2222222-2222-4222-8222-222222222222'::uuid, 'Entretenimiento', 'Netflix',
      null, 'https://www.netflix.com', 19.99, 'monthly', 'active',
      '2024-05-31'::date, '2026-12-31'::date, null::timestamptz),
    ('b2222222-2222-4222-8222-222222222222'::uuid, 'Música', 'Apple Music',
      null, 'https://www.apple.com/apple-music/', 10.99, 'monthly', 'paused',
      '2025-02-05'::date, '2027-01-05'::date, null::timestamptz),
    -- Ancla 31, trimestral: la próxima cae en febrero (28).
    ('b2222222-2222-4222-8222-222222222222'::uuid, 'Productividad', 'Todoist Pro',
      null, 'https://todoist.com', 12.00, 'quarterly', 'active',
      '2025-08-31'::date, '2027-02-28'::date, null::timestamptz),
    ('b2222222-2222-4222-8222-222222222222'::uuid, 'Inteligencia artificial', 'GitHub Copilot',
      'Cancelada al cambiar de equipo.', 'https://github.com/features/copilot', 60.00, 'semiannual', 'cancelled',
      '2025-04-30'::date, '2026-10-30'::date, '2026-10-01 09:30:00+02'::timestamptz),
    ('b2222222-2222-4222-8222-222222222222'::uuid, null, 'Dominio web',
      null, null, 15.00, 'yearly', 'active',
      '2023-03-01'::date, '2027-03-01'::date, null::timestamptz)
) as s (
  user_id, category_name, name, description, website_url, amount, billing_cycle, status,
  start_date, next_billing_date, cancelled_at
);

-- -----------------------------------------------------------------------------
-- Pagos: importe histórico propio (algunos difieren del precio actual)
-- -----------------------------------------------------------------------------
insert into public.payments (user_id, subscription_id, amount, payment_date, billing_period, notes)
select
  p.user_id,
  (select s.id from public.subscriptions s where s.user_id = p.user_id and s.name = p.subscription_name),
  p.amount, p.payment_date, p.billing_period, p.notes
from (
  values
    -- Ana: Netflix subió de 12,99 € a 13,99 € en noviembre.
    ('a1111111-1111-4111-8111-111111111111'::uuid, 'Netflix', 12.99, '2026-10-15'::date, '2026-10-15'::date,
      'Precio anterior a la subida.'),
    ('a1111111-1111-4111-8111-111111111111'::uuid, 'Netflix', 13.99, '2026-11-15'::date, '2026-11-15'::date, null),
    ('a1111111-1111-4111-8111-111111111111'::uuid, 'Spotify Premium', 11.99, '2026-10-31'::date, '2026-10-31'::date, null),
    -- Ancla 31 en noviembre: la renovación fue el 30.
    ('a1111111-1111-4111-8111-111111111111'::uuid, 'Spotify Premium', 11.99, '2026-11-30'::date, '2026-11-30'::date, null),
    ('a1111111-1111-4111-8111-111111111111'::uuid, 'Notion Plus', 30.00, '2026-11-30'::date, '2026-11-30'::date, null),
    ('a1111111-1111-4111-8111-111111111111'::uuid, 'Claude Pro', 108.00, '2026-10-31'::date, '2026-10-31'::date, null),
    -- Microsoft 365: 69,00 € en 2025 (precio antiguo) y 99,00 € en 2026.
    ('a1111111-1111-4111-8111-111111111111'::uuid, 'Microsoft 365 Personal', 69.00, '2025-02-28'::date, '2025-02-28'::date,
      'Precio promocional.'),
    ('a1111111-1111-4111-8111-111111111111'::uuid, 'Microsoft 365 Personal', 99.00, '2026-02-28'::date, '2026-02-28'::date, null),
    -- Pago de una suscripción ya cancelada (histórico, RN-10).
    ('a1111111-1111-4111-8111-111111111111'::uuid, 'HBO Max', 9.99, '2026-09-21'::date, '2026-09-20'::date,
      'Último pago antes de cancelar; cobrado un día tarde.'),
    -- Bruno ------------------------------------------------------------------
    ('b2222222-2222-4222-8222-222222222222'::uuid, 'Netflix', 17.99, '2026-10-31'::date, '2026-10-31'::date,
      'Precio anterior.'),
    ('b2222222-2222-4222-8222-222222222222'::uuid, 'Netflix', 19.99, '2026-11-30'::date, '2026-11-30'::date, null),
    ('b2222222-2222-4222-8222-222222222222'::uuid, 'Todoist Pro', 12.00, '2026-11-30'::date, '2026-11-30'::date, null),
    ('b2222222-2222-4222-8222-222222222222'::uuid, 'GitHub Copilot', 60.00, '2026-04-30'::date, '2026-04-30'::date, null)
) as p (user_id, subscription_name, amount, payment_date, billing_period, notes);
