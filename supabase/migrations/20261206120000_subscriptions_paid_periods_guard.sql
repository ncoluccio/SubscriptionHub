-- =============================================================================
-- SubscriptionHub — Etapa 9: la edición de una suscripción no puede contradecir sus pagos
-- (QA-002 y QA-003 de docs/QA_REPORT.md; ARCHITECTURE §12.12).
--
-- `authenticated` puede actualizar `next_billing_date` y `start_date` de sus propias
-- suscripciones con la API REST directa (privilegios de columna de la etapa 5), así que la
-- regla no puede vivir solo en la Server Action. Este trigger BEFORE UPDATE la garantiza en
-- la BD para cualquier cliente:
--
-- 1. `next_billing_date` nueva ≤ algún `billing_period` ya abonado → `next_billing_already_paid`.
--    La renovación pendiente nunca puede volver a un periodo pagado (ni a uno anterior):
--    quedaría «Vencida» y su pago sería imposible (`period_already_paid`, RF-04.1).
-- 2. `start_date` nueva posterior a la fecha de algún pago, o igual o posterior a algún
--    periodo abonado → `start_date_after_payments`. Los pagos quedan siempre entre el inicio y
--    hoy (RN-10) y las renovaciones abonadas, después del inicio (D5).
--
-- Solo se comprueba la columna que cambia (`is distinct from`): editar el nombre, el importe o
-- el estado de una fila no se bloquea por datos anteriores. `register_subscription_payment`
-- sigue funcionando: inserta el pago del periodo pendiente y avanza la renovación al periodo
-- siguiente, que siempre es posterior a todos los abonados.
--
-- SECURITY INVOKER (D9): lee `payments` con los permisos de quien actualiza. Un usuario solo
-- puede actualizar sus suscripciones (RLS) y todos los pagos de una suscripción son de su
-- dueño, así que RLS no le oculta ninguno; dentro de la RPC (SECURITY DEFINER) se ejecuta como
-- `postgres`. Sin EXECUTE para los roles de la API (un trigger no lo necesita para dispararse).
-- Concurrencia: en READ COMMITTED cada consulta del trigger toma una instantánea nueva, y la
-- RPC bloquea la fila (`for update`) hasta confirmar; un UPDATE que espera esa fila ve el pago
-- ya confirmado.
--
-- Errores: `P0001` con un código estable en inglés como mensaje (mismo patrón que la RPC); la
-- aplicación los traduce en `src/features/subscriptions/errors.ts`.
-- =============================================================================

create function private.guard_subscription_paid_periods()
returns trigger
language plpgsql
volatile
security invoker
set search_path = ''
as $$
begin
  if new.next_billing_date is distinct from old.next_billing_date
     and exists (
       select 1
         from public.payments as p
        where p.subscription_id = new.id
          and p.billing_period >= new.next_billing_date
     ) then
    raise exception using errcode = 'P0001', message = 'next_billing_already_paid';
  end if;

  if new.start_date is distinct from old.start_date
     and exists (
       select 1
         from public.payments as p
        where p.subscription_id = new.id
          and (p.payment_date < new.start_date or p.billing_period <= new.start_date)
     ) then
    raise exception using errcode = 'P0001', message = 'start_date_after_payments';
  end if;

  return new;
end;
$$;

comment on function private.guard_subscription_paid_periods() is
  'BEFORE UPDATE de subscriptions: rechaza una next_billing_date ya abonada (o anterior a un periodo abonado) y una start_date posterior a los pagos (QA-002, QA-003, RN-10).';

alter function private.guard_subscription_paid_periods() owner to postgres;

revoke all on function private.guard_subscription_paid_periods()
  from public, anon, authenticated, service_role;

create trigger subscriptions_guard_paid_periods
  before update of next_billing_date, start_date on public.subscriptions
  for each row execute function private.guard_subscription_paid_periods();
