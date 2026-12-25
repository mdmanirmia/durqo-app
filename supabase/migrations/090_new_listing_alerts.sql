-- Dec 25, 2026: daily "New listing" email to every account when listings
-- are approved (src/lib/new-listing-alerts.ts). One email per person per
-- day, sent from 14:00 UTC (8 pm Bangladesh) by the durqo-order-alerts
-- pg_cron job through /api/hooks/order-alerts. The seller of a listing never
-- gets it for their own listing. Anyone can unsubscribe in one click.

alter table public.profiles add column if not exists listing_alerts_opt_out boolean not null default false;

-- Listings waiting for the next daily email. digest_day is set when a
-- day's email picks them up.
create table if not exists public.listing_alert_queue (
  listing_id uuid primary key references public.listings (id) on delete cascade,
  approved_at timestamptz not null default now(),
  digest_day date
);

-- Who already got a given day's email (so a re-run never sends twice).
create table if not exists public.listing_alert_deliveries (
  digest_day date not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  sent_at timestamptz not null default now(),
  primary key (digest_day, user_id)
);

alter table public.listing_alert_queue enable row level security;
alter table public.listing_alert_deliveries enable row level security;
revoke all on public.listing_alert_queue from anon, authenticated;
revoke all on public.listing_alert_deliveries from anon, authenticated;
grant select, insert, update, delete on public.listing_alert_queue to service_role;
grant select, insert, update, delete on public.listing_alert_deliveries to service_role;
