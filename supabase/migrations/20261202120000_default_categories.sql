-- =============================================================================
-- SubscriptionHub — Etapa 4: categorías predeterminadas por usuario.
-- Decisión D16 documentada en docs/ARCHITECTURE.md §9.6 (excepción acotada a D9).
--
-- Al crearse una cuenta (INSERT en auth.users, lo hace Supabase Auth en el registro),
-- un trigger crea las 10 categorías predeterminadas del nuevo usuario:
--   - son filas propias del usuario (user_id = id de la cuenta), editables y
--     eliminables con las políticas RLS de siempre; no hay registros compartidos;
--   - solo se ejecuta al crear la cuenta: una categoría eliminada nunca se recrea
--     (ni al iniciar sesión, ni al actualizar la cuenta);
--   - `on conflict do nothing` sobre el índice único (user_id, lower(name)): sin
--     duplicados aunque se ejecute dos veces o en paralelo (idempotente).
--
-- La lista de nombres y colores debe coincidir con DEFAULT_CATEGORIES de
-- src/features/categories/defaults.ts (lo comprueba tests/unit/category-defaults.test.ts).
-- =============================================================================

-- Esquema NO expuesto por la API (config.jsonc → api.schemas = public, graphql_public):
-- ni anon ni authenticated pueden ver ni ejecutar nada de aquí.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated, service_role;

-- -----------------------------------------------------------------------------
-- Inserción idempotente de las categorías predeterminadas de un usuario.
-- SECURITY INVOKER: solo la invoca la función del trigger (que se ejecuta como su
-- propietario) o `postgres` en los tests pgTAP. Nadie más tiene EXECUTE.
-- -----------------------------------------------------------------------------
create function private.create_default_categories(target_user_id uuid)
returns void
language sql
security invoker
set search_path = ''
as $$
  insert into public.categories (user_id, name, color)
  select target_user_id, d.name, d.color
  from (
    values
      ('Entretenimiento', '#ef4444'),
      ('Música', '#ec4899'),
      ('Inteligencia artificial', '#8b5cf6'),
      ('Productividad', '#3b82f6'),
      ('Software', '#14b8a6'),
      ('Educación', '#eab308'),
      ('Almacenamiento', '#64748b'),
      ('Gaming', '#f97316'),
      ('Salud y bienestar', '#22c55e'),
      ('Otros', '#64748b')
  ) as d (name, color)
  on conflict (user_id, pg_catalog.lower(name)) do nothing;
$$;

comment on function private.create_default_categories(uuid) is
  'Crea las categorías predeterminadas de un usuario. Idempotente (on conflict do nothing sobre (user_id, lower(name))).';

revoke execute on function private.create_default_categories(uuid) from public, anon, authenticated, service_role;

-- -----------------------------------------------------------------------------
-- Función del trigger. SECURITY DEFINER (única excepción a D9): el INSERT en
-- auth.users lo hace el rol de Supabase Auth (supabase_auth_admin), que no tiene
-- privilegios sobre public.categories; la función se ejecuta como su propietario
-- (postgres). Endurecida: search_path vacío y referencias calificadas, en un esquema
-- no expuesto, sin EXECUTE para nadie (un trigger no necesita EXECUTE para dispararse)
-- y solo inserta filas del usuario recién creado (NEW.id), nunca datos del cliente.
-- -----------------------------------------------------------------------------
create function private.handle_new_user_default_categories()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.create_default_categories(new.id);
  return new;
end;
$$;

alter function private.handle_new_user_default_categories() owner to postgres;
alter function private.create_default_categories(uuid) owner to postgres;

comment on function private.handle_new_user_default_categories() is
  'Trigger after insert on auth.users: crea las categorías predeterminadas del nuevo usuario (D16).';

revoke execute on function private.handle_new_user_default_categories() from public, anon, authenticated, service_role;

create trigger on_auth_user_created_default_categories
  after insert on auth.users
  for each row execute function private.handle_new_user_default_categories();
