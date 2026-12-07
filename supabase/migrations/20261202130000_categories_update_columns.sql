-- =============================================================================
-- SubscriptionHub — Columnas modificables de categories (H3 etapa 4)
--
-- Hasta ahora `authenticated` tenía UPDATE sobre toda la tabla: RLS impedía cambiar el
-- propietario (`user_id`, WITH CHECK), pero con la API REST directa un usuario podía
-- cambiar el `id` o el `created_at` de SUS PROPIAS categorías. Con privilegios de columna
-- solo puede actualizar `name` y `color`; cualquier otra columna en un UPDATE se rechaza
-- con 42501 (permission denied), antes incluso de evaluar RLS.
--
-- - RLS no cambia: las políticas siguen limitando qué filas puede tocar cada usuario.
-- - `updated_at` lo sigue fijando el trigger `categories_set_updated_at` (BEFORE UPDATE):
--   los privilegios de columna se comprueban sobre las columnas de la sentencia, no sobre
--   lo que modifica un trigger.
-- - SELECT, INSERT y DELETE no cambian. Patrón previsto para subscriptions y payments en
--   las etapas 5–6 (ARCHITECTURE §10).
-- =============================================================================

revoke update on table public.categories from authenticated;
grant update (name, color) on table public.categories to authenticated;
