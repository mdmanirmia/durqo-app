-- 105: Step 13, connected income (owner request 26 Dec 2026).
-- A seller connects where their money arrives (Stripe with a read-only
-- restricted key, WooCommerce with a read-only REST key; AdSense later) and
-- Durqo reads monthly income from it. Keys are stored encrypted by the server
-- (AES-256-GCM) and are never readable from the browser: only the server
-- (service_role) can read these tables. Additive: new tables only.

create table if not exists public.listing_income_connections (
  listing_id uuid not null references public.listings (id) on delete cascade,
  provider text not null check (provider in ('stripe', 'woocommerce', 'adsense')),
  seller_id uuid not null references public.profiles (id) on delete cascade,
  credentials_enc text not null,
  store_url text,
  account_label text,
  currency text,
  status text not null default 'active' check (status in ('active', 'error')),
  error_message text,
  connected_at timestamptz not null default now(),
  last_synced_at timestamptz,
  primary key (listing_id, provider)
);

create table if not exists public.listing_connected_income (
  listing_id uuid not null references public.listings (id) on delete cascade,
  provider text not null,
  month date not null,
  amount numeric not null,
  currency text not null,
  orders integer,
  synced_at timestamptz not null default now(),
  primary key (listing_id, provider, month)
);

alter table public.listing_income_connections enable row level security;
alter table public.listing_connected_income enable row level security;
revoke all on public.listing_income_connections from anon, authenticated;
revoke all on public.listing_connected_income from anon, authenticated;
grant select, insert, update, delete on public.listing_income_connections to service_role;
grant select, insert, update, delete on public.listing_connected_income to service_role;

-- Rollback: drop table if exists public.listing_connected_income; drop table if exists public.listing_income_connections;
