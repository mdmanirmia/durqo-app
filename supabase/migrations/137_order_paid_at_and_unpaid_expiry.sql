-- 137: orders.paid_at + 'unpaid_expired' cancel reason (31 Dec 2026).
--
-- Owner (31 Dec 2026): sellers kept emailing about orders that showed
-- "Awaiting payment" and a "Charged" amount, thinking the buyer had paid.
-- Decisions: a seller sees an order only once it is paid, and an unpaid
-- checkout is cancelled automatically after 3 days.
--
-- paid_at is set once, the first time an order reaches a paid status
-- (in_escrow, in_durqo or completed). The seller's dashboard shows only
-- orders with paid_at, so an unpaid checkout (and an unpaid checkout that
-- was later cancelled) never reaches the seller.
--
-- No new table, so no grants are needed. Signed-in users still have no
-- UPDATE on orders except the column allowlist from 034, which this does
-- not touch.
-- Rollback: drop trigger orders_paid_at on public.orders; drop function
--   public.orders_set_paid_at(); alter table public.orders drop column paid_at;
--   and restore the cancel_reason check from 099.

alter table public.orders add column if not exists paid_at timestamptz;
comment on column public.orders.paid_at is 'When the order was first paid (migration 137). NULL = never paid.';

create or replace function public.orders_set_paid_at()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.paid_at is null and new.status in ('in_escrow', 'in_durqo', 'completed') then
    new.paid_at := now();
  end if;
  if tg_op = 'UPDATE' and old.paid_at is not null then
    new.paid_at := old.paid_at; -- set once, never changed or cleared
  end if;
  return new;
end $$;

drop trigger if exists orders_paid_at on public.orders;
create trigger orders_paid_at before insert or update on public.orders
  for each row execute function public.orders_set_paid_at();

-- Backfill: the time of the order_paid event where there is one.
update public.orders o set paid_at = e.first_paid
from (
  select order_id, min(occurred_at) as first_paid
  from public.durqo_events where event = 'order_paid' and order_id is not null
  group by order_id
) e
where e.order_id = o.id and o.paid_at is null;

-- Paid orders from before the events log: use the order date.
update public.orders set paid_at = created_at
where paid_at is null and status in ('in_escrow', 'in_durqo', 'completed');

-- Cancelled orders that had been paid before they were cancelled.
update public.orders o set paid_at = o.created_at
where o.paid_at is null and o.status = 'cancelled'
  and exists (
    select 1 from public.durqo_events e
    where e.order_id = o.id and e.event = 'order_cancelled'
      and e.data->>'from' in ('in_escrow', 'in_durqo', 'completed')
  );

-- New cancel reason for the automatic 3-day expiry of unpaid checkouts.
do $$
declare c text;
begin
  select conname into c from pg_constraint
  where conrelid = 'public.orders'::regclass and contype = 'c'
    and pg_get_constraintdef(oid) ilike '%cancel_reason%';
  if c is not null then execute format('alter table public.orders drop constraint %I', c); end if;
end $$;
alter table public.orders add constraint orders_cancel_reason_check
  check (cancel_reason in (
    'card_checkout_expired', 'bdt_payment_failed', 'bdt_payment_cancelled',
    'buyer_cancelled', 'admin_cancelled', 'not_recorded',
    'unpaid_expired'            -- checkout not paid within 3 days (10 for Escrow.com), cancelled automatically
  ));

create index if not exists orders_unpaid_open_idx on public.orders (created_at)
  where status in ('requested', 'awaiting_payment');
