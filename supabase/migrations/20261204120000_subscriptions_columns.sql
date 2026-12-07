-- =============================================================================
-- SubscriptionHub — Columnas insertables y modificables de subscriptions (etapa 5)
--
-- Mismo patrón que categories (H3 etapa 4 y H4 issue #12, ARCHITECTURE §3 y §10.6):
-- `authenticated` tenía INSERT y UPDATE sobre toda la tabla, así que con la API REST
-- directa un usuario podía elegir el `id`, el `created_at` o el `updated_at` de SUS
-- PROPIAS suscripciones, o modificarlos después. Con privilegios de columna solo puede
-- indicar las columnas que la aplicación necesita; cualquier otra columna en un INSERT o
-- un UPDATE se rechaza entero con 42501 (permission denied), antes de evaluar RLS.
--
-- - INSERT: `user_id` (su valor por defecto es `auth.uid()`; RLS rechaza cualquier otro)
--   y los datos de la suscripción. Nunca `id`, `created_at`, `updated_at` ni `currency`
--   (siempre su valor por defecto: `gen_random_uuid()`, `now()` y 'EUR', RN-13).
-- - UPDATE: los datos de la suscripción. Nunca `id`, `user_id` (además de RLS, que ya
--   impedía transferir la propiedad), `created_at`, `updated_at` ni `currency`.
--   `updated_at` lo sigue fijando el trigger `subscriptions_set_updated_at` (BEFORE
--   UPDATE): los privilegios de columna se comprueban sobre las columnas de la
--   sentencia, no sobre lo que cambia un trigger.
-- - RLS no cambia (incluida la comprobación de que la categoría es propia). SELECT y
--   DELETE no cambian. `payments` se trata en la etapa 6.
-- - El seed inserta como `postgres`, así que no le afecta.
-- =============================================================================

revoke insert, update on table public.subscriptions from authenticated;

grant insert (
  user_id,
  category_id,
  name,
  description,
  website_url,
  amount,
  billing_cycle,
  status,
  start_date,
  billing_anchor_day,
  next_billing_date,
  cancelled_at
) on table public.subscriptions to authenticated;

grant update (
  category_id,
  name,
  description,
  website_url,
  amount,
  billing_cycle,
  status,
  start_date,
  billing_anchor_day,
  next_billing_date,
  cancelled_at
) on table public.subscriptions to authenticated;
