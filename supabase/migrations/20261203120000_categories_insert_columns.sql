-- =============================================================================
-- SubscriptionHub — Columnas insertables de categories (H4, issue #12)
--
-- La migración 20261202130000 limitó el UPDATE a `name` y `color`, pero `authenticated`
-- conservaba INSERT sobre toda la tabla: con la API REST directa un usuario podía crear
-- categorías PROPIAS con `id`, `created_at` o `updated_at` elegidos por él (p. ej.
-- `created_at` = 2000-01-01). Con privilegios de columna solo puede indicar `user_id`,
-- `name` y `color`; cualquier otra columna en un INSERT se rechaza con 42501
-- (permission denied) y no se crea ninguna fila.
--
-- - `id`, `created_at` y `updated_at` toman siempre su valor por defecto
--   (`gen_random_uuid()`, `now()`).
-- - `user_id` sigue siendo insertable (su valor por defecto es `auth.uid()`): RLS
--   (`categories_insert_own`, WITH CHECK) rechaza cualquier valor que no sea el de la
--   sesión.
-- - RLS no cambia. SELECT y DELETE no cambian; UPDATE sigue limitado a `name` y `color`.
-- - El trigger de categorías predeterminadas (D16) y el seed insertan como `postgres`,
--   así que no les afecta.
-- - Patrón (INSERT y UPDATE por columnas) previsto para subscriptions y payments en las
--   etapas 5–6 (ARCHITECTURE §3 y §10.6).
-- =============================================================================

revoke insert on table public.categories from authenticated;
grant insert (user_id, name, color) on table public.categories to authenticated;
