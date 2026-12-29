-- 099: record why orders are cancelled or left unpaid (Master Blueprint,
-- Step 1 / Phase 0 item P0-8). Additive only: the live site keeps working
-- unchanged and simply leaves these columns empty until the new code ships.
--
--   cancel_reason      why the order became cancelled (fixed list below)
--   cancelled_at       when it became cancelled (set automatically)
--   last_payment_error the last payment problem seen while the order was
--                      still unpaid (fixed list below, never free text)
--
-- Signed-in users cannot write these: users have no UPDATE on orders (094),
-- and inserts from a user session are forced to NULL here.
-- Rollback: drop trigger orders_cancel_fields; drop function
--   orders_cancel_fields(); alter table orders drop column cancel_reason,
--   drop column cancelled_at, drop column last_payment_error.

alter table public.orders
  add column if not exists cancel_reason text
    check (cancel_reason in (
      'card_checkout_expired',   -- Stripe checkout session expired without payment
      'bdt_payment_failed',      -- SSLCommerz reported the payment failed
      'bdt_payment_cancelled',   -- SSLCommerz reported the buyer cancelled
      'buyer_cancelled',         -- buyer pressed "Cancel order"
      'admin_cancelled',         -- admin changed the status to cancelled
      'not_recorded'             -- cancelled by an older code path
    )),
  add column if not exists cancelled_at timestamptz,
  add column if not exists last_payment_error text
    check (last_payment_error in ('bdt_fail_page', 'bdt_cancel_page', 'card_checkout_expired'));

comment on column public.orders.cancel_reason is 'Why the order was cancelled (migration 099).';
comment on column public.orders.last_payment_error is 'Last payment problem seen while unpaid (migration 099). Fixed values only.';

create or replace function public.orders_cancel_fields()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if coalesce(auth.role(), '') = 'authenticated' then
      new.cancel_reason := null; new.cancelled_at := null; new.last_payment_error := null;
    end if;
    return new;
  end if;
  if new.status = 'cancelled' and old.status is distinct from 'cancelled' then
    new.cancelled_at := coalesce(new.cancelled_at, now());
    new.cancel_reason := coalesce(new.cancel_reason, 'not_recorded');
  elsif new.status is distinct from 'cancelled' and old.status = 'cancelled' then
    new.cancelled_at := null;
    new.cancel_reason := null;
  end if;
  return new;
end; $$;
revoke execute on function public.orders_cancel_fields() from public, anon, authenticated;

drop trigger if exists orders_cancel_fields on public.orders;
create trigger orders_cancel_fields
  before insert or update on public.orders
  for each row execute function public.orders_cancel_fields();
