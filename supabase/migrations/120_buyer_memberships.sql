-- Step 20 (Dec 26, 2026): buyer membership. The paid plan is built but
-- switched off: no one can buy it. Only an admin can grant one (for testing).
-- A membership never gives any badge or verification (owner rule).
create table if not exists public.buyer_memberships (
  user_id uuid primary key references auth.users(id) on delete cascade,
  plan text not null default 'plus' check (plan in ('plus')),
  status text not null default 'active' check (status in ('active', 'cancelled')),
  source text not null check (source in ('admin_grant', 'stripe', 'sslcommerz')),
  started_at timestamptz not null default now(),
  ends_at timestamptz,
  granted_by uuid references auth.users(id),
  note text,
  updated_at timestamptz not null default now()
);

-- Instant new-listing emails already sent to a member (so the daily email
-- doesn't repeat them).
create table if not exists public.member_instant_alerts (
  user_id uuid not null references auth.users(id) on delete cascade,
  listing_id uuid not null references public.listings(id) on delete cascade,
  sent_at timestamptz not null default now(),
  primary key (user_id, listing_id)
);

revoke all on public.buyer_memberships, public.member_instant_alerts from anon, authenticated;
grant select, insert, update, delete on public.buyer_memberships, public.member_instant_alerts to service_role;
alter table public.buyer_memberships enable row level security;
alter table public.member_instant_alerts enable row level security;
