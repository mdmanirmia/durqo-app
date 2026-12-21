-- Dec 21, 2026: reminder emails to buyers who started a checkout but didn't
-- pay ("ei gulo kore felo" — priority 1, unpaid checkouts). Since Nov 5,
-- 1 of 29 checkouts was paid. Two reminders per buyer and listing: about 1
-- hour and about 24 hours after their latest checkout for that listing.
-- Rules live in src/lib/buyer-checkout-reminders.ts; the existing
-- durqo-order-alerts pg_cron job (migration 069, every 10 minutes) runs it
-- through /api/hooks/order-alerts. One row per reminder sent, so each goes
-- out at most once per buyer and listing.
create table if not exists public.buyer_checkout_reminders (
  buyer_id uuid not null references auth.users (id) on delete cascade,
  listing_id uuid not null references public.listings (id) on delete cascade,
  kind text not null check (kind in ('1h', '24h')),
  order_id uuid references public.orders (id) on delete set null,
  sent_at timestamptz not null default now(),
  primary key (buyer_id, listing_id, kind)
);

alter table public.buyer_checkout_reminders enable row level security;
-- No policies: only the service-role client (the hook route) touches it.
revoke all on public.buyer_checkout_reminders from anon, authenticated;
grant select, insert, update, delete on public.buyer_checkout_reminders to service_role;

-- Checkouts older than 3 days count as already reminded, so switching this
-- on doesn't email buyers about checkouts from weeks ago.
insert into public.buyer_checkout_reminders (buyer_id, listing_id, kind, order_id)
select distinct on (o.buyer_id, o.listing_id, k.kind) o.buyer_id, o.listing_id, k.kind, o.id
from public.orders o
cross join (values ('1h'), ('24h')) as k(kind)
where o.status in ('awaiting_payment', 'cancelled')
  and o.created_at < now() - interval '3 days'
order by o.buyer_id, o.listing_id, k.kind, o.created_at desc
on conflict do nothing;
