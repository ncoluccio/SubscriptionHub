-- =============================================================================
-- SubscriptionHub — Etapa 2: esquema inicial, restricciones, índices y RLS.
-- Decisiones D1–D10 documentadas en docs/ARCHITECTURE.md §3 y §9.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Tipos enumerados (D1)
-- -----------------------------------------------------------------------------
create type public.billing_cycle as enum ('monthly', 'quarterly', 'semiannual', 'yearly');
create type public.subscription_status as enum ('active', 'paused', 'cancelled');

-- -----------------------------------------------------------------------------
-- Trigger updated_at (D9). SECURITY INVOKER y search_path vacío: todas las
-- referencias están calificadas y no puede secuestrarse con objetos de otro esquema.
-- -----------------------------------------------------------------------------
create function public.set_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at := pg_catalog.now();
  return new;
end;
$$;

comment on function public.set_updated_at() is
  'Fija updated_at = now() en cada UPDATE (categories, subscriptions). Ignora el valor enviado por el cliente.';

-- Una función de trigger no se invoca directamente: nadie necesita EXECUTE
-- (el privilegio solo se comprueba al crear el trigger).
revoke execute on function public.set_updated_at() from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- categories (D8)
-- -----------------------------------------------------------------------------
create table public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null,
  color text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint categories_name_length check (char_length(trim(name)) between 1 and 50),
  constraint categories_color_hex check (color ~ '^#[0-9a-f]{6}$'),
  -- Destino de la FK compuesta subscriptions(category_id, user_id) (D2).
  constraint categories_id_user_id_key unique (id, user_id)
);

comment on table public.categories is 'Categorías personales de cada usuario.';
comment on column public.categories.color is
  'Hex en minúsculas (#rrggbb). La pertenencia a la paleta (RF-02.6) se valida con Zod.';

-- Nombre único por usuario sin distinguir mayúsculas (RF-02.5). También sirve de
-- índice de soporte de la FK user_id → auth.users (prefijo user_id).
create unique index categories_user_id_lower_name_key on public.categories (user_id, lower(name));

create trigger categories_set_updated_at
  before update on public.categories
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- subscriptions (D2, D4, D5, D6)
-- -----------------------------------------------------------------------------
create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- NULL = "Sin categoría". FK compuesta (MATCH SIMPLE: con category_id NULL no se
  -- comprueba) que obliga a que la categoría sea del MISMO usuario. NO ACTION (no
  -- RESTRICT): una categoría en uso no se puede borrar, pero la cascada al borrar la
  -- cuenta (auth.users) funciona porque la comprobación es al final de la sentencia.
  category_id uuid,
  name text not null,
  description text,
  website_url text,
  amount numeric(10, 2) not null,
  currency char(3) not null default 'EUR',
  billing_cycle public.billing_cycle not null,
  status public.subscription_status not null default 'active',
  start_date date not null,
  billing_anchor_day smallint not null,
  next_billing_date date not null,
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint subscriptions_category_fk foreign key (category_id, user_id)
    references public.categories (id, user_id) on update no action on delete no action,
  -- Destino de la FK compuesta payments(subscription_id, user_id) (D3).
  constraint subscriptions_id_user_id_key unique (id, user_id),
  constraint subscriptions_name_length check (char_length(trim(name)) between 1 and 100),
  constraint subscriptions_description_length check (char_length(description) <= 500),
  constraint subscriptions_website_url_format check (
    char_length(website_url) <= 2048 and website_url ~* '^https?://[^[:space:]/?#]+[^[:space:]]*$'
  ),
  constraint subscriptions_amount_range check (amount > 0 and amount <= 99999.99),
  constraint subscriptions_currency_eur check (currency = 'EUR'),
  -- RN-09: cancelled_at existe si y solo si la suscripción está cancelada.
  constraint subscriptions_cancelled_at_matches_status check ((status = 'cancelled') = (cancelled_at is not null)),
  -- D5: el ancla es el día del mes de la fecha de inicio.
  constraint subscriptions_anchor_day_range check (billing_anchor_day between 1 and 31),
  constraint subscriptions_anchor_day_matches_start check (billing_anchor_day = extract(day from start_date)),
  -- D5: la próxima renovación nunca es anterior al inicio.
  constraint subscriptions_next_billing_after_start check (next_billing_date >= start_date),
  -- D5/RN-06: el día de la próxima renovación es el ancla o, si el mes es más corto,
  -- su último día (31 → 28/29 feb, 30 abr). El ancla permite volver al 31 después.
  constraint subscriptions_next_billing_day_matches_anchor check (
    extract(day from next_billing_date) = least(
      billing_anchor_day::numeric,
      extract(day from (date_trunc('month', next_billing_date::timestamp) + interval '1 month - 1 day'))
    )
  ),
  -- D5: la próxima renovación cae en un mes del calendario de la periodicidad
  -- (n × 1, 3, 6 o 12 meses desde el inicio).
  constraint subscriptions_next_billing_on_cycle check (
    mod(
      (extract(year from next_billing_date) * 12 + extract(month from next_billing_date))
        - (extract(year from start_date) * 12 + extract(month from start_date)),
      case billing_cycle
        when 'monthly' then 1
        when 'quarterly' then 3
        when 'semiannual' then 6
        when 'yearly' then 12
      end
    ) = 0
  )
);

comment on table public.subscriptions is 'Suscripciones y gastos recurrentes de cada usuario.';
comment on column public.subscriptions.amount is
  'Importe por periodo en EUR, precisión exacta. El dominio trabaja en céntimos enteros (amount × 100, RN-04).';
comment on column public.subscriptions.billing_anchor_day is
  'Día del mes de start_date (1–31). Referencia para calcular renovaciones sin acumular desfase (RN-06).';
comment on column public.subscriptions.next_billing_date is
  'Próxima renovación almacenada (D5). La mantiene la aplicación; para paused/cancelled no se muestra (RN-07).';

create index subscriptions_user_id_status_idx on public.subscriptions (user_id, status);
-- También índice de soporte de la FK compuesta (category_id, user_id).
create index subscriptions_user_id_category_id_idx on public.subscriptions (user_id, category_id);
create index subscriptions_user_id_next_billing_date_idx on public.subscriptions (user_id, next_billing_date);

create trigger subscriptions_set_updated_at
  before update on public.subscriptions
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- payments (D3, D7)
-- -----------------------------------------------------------------------------
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- FK compuesta NO ACTION: una suscripción con pagos no se puede borrar (D3) y el
  -- pago siempre pertenece al mismo usuario que su suscripción.
  subscription_id uuid not null,
  -- Importe histórico propio: no cambia si cambia el precio de la suscripción.
  amount numeric(10, 2) not null,
  payment_date date not null,
  -- Fecha de la renovación a la que corresponde el pago.
  billing_period date not null,
  notes text,
  created_at timestamptz not null default now(),
  constraint payments_subscription_fk foreign key (subscription_id, user_id)
    references public.subscriptions (id, user_id) on update no action on delete no action,
  -- Un solo pago por renovación (también índice de soporte de la FK compuesta).
  constraint payments_subscription_id_billing_period_key unique (subscription_id, billing_period),
  constraint payments_amount_range check (amount > 0 and amount <= 99999.99),
  constraint payments_notes_length check (char_length(notes) <= 500)
);

comment on table public.payments is
  'Pagos registrados manualmente. RN-10 (fecha no futura en Europe/Madrid) se valida con Zod, no en BD.';

create index payments_user_id_payment_date_idx on public.payments (user_id, payment_date desc);

-- -----------------------------------------------------------------------------
-- Privilegios (D9, mínimo privilegio): nada para anon ni para service_role;
-- CRUD para authenticated, siempre filtrado por RLS.
-- -----------------------------------------------------------------------------
revoke all on table public.categories, public.subscriptions, public.payments
  from public, anon, authenticated, service_role;
grant select, insert, update, delete on table public.categories, public.subscriptions, public.payments
  to authenticated;

-- -----------------------------------------------------------------------------
-- Row Level Security (D9, RN-12)
-- -----------------------------------------------------------------------------
alter table public.categories enable row level security;
alter table public.subscriptions enable row level security;
alter table public.payments enable row level security;

-- FORCE: el propietario de las tablas (postgres) también queda sujeto a RLS salvo que
-- tenga BYPASSRLS. Defensa en profundidad; no afecta a migraciones ni al seed, que
-- se ejecutan con roles con BYPASSRLS, ni a las comprobaciones de FK.
alter table public.categories force row level security;
alter table public.subscriptions force row level security;
alter table public.payments force row level security;

-- categories -----------------------------------------------------------------
create policy categories_select_own on public.categories
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy categories_insert_own on public.categories
  for insert to authenticated
  with check (user_id = (select auth.uid()));

-- with check impide transferir la propiedad (cambiar user_id a otro usuario).
create policy categories_update_own on public.categories
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy categories_delete_own on public.categories
  for delete to authenticated
  using (user_id = (select auth.uid()));

-- subscriptions --------------------------------------------------------------
create policy subscriptions_select_own on public.subscriptions
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy subscriptions_insert_own on public.subscriptions
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and (
      category_id is null
      or exists (
        select 1 from public.categories c
        where c.id = subscriptions.category_id and c.user_id = (select auth.uid())
      )
    )
  );

create policy subscriptions_update_own on public.subscriptions
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and (
      category_id is null
      or exists (
        select 1 from public.categories c
        where c.id = subscriptions.category_id and c.user_id = (select auth.uid())
      )
    )
  );

create policy subscriptions_delete_own on public.subscriptions
  for delete to authenticated
  using (user_id = (select auth.uid()));

-- payments -------------------------------------------------------------------
create policy payments_select_own on public.payments
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy payments_insert_own on public.payments
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.subscriptions s
      where s.id = payments.subscription_id and s.user_id = (select auth.uid())
    )
  );

create policy payments_update_own on public.payments
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.subscriptions s
      where s.id = payments.subscription_id and s.user_id = (select auth.uid())
    )
  );

create policy payments_delete_own on public.payments
  for delete to authenticated
  using (user_id = (select auth.uid()));
