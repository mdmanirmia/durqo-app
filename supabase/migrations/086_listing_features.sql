-- Dec 21, 2026: paid "Featured" placement for listings ($5 for 7 days).
-- Owner's decisions: no bidding and no slot limit; the homepage's Featured
-- listings section shows 6 per page, with Next/Previous pages when more are
-- featured. The seller can choose it when submitting a listing and pays
-- once it's approved, or buy it later from the seller dashboard. Payment is
-- Pay in BDT (SSLCommerz) or card (Stripe), and it starts as soon as it's
-- paid (or extends a running week). Rules live in src/lib/featured.ts.

create table if not exists public.listing_features (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings (id) on delete cascade,
  seller_id uuid not null references auth.users (id) on delete cascade,
  amount_usd numeric(10, 2) not null,
  days integer not null default 7,
  channel text not null check (channel in ('bangladesh_gateway', 'stripe', 'admin')),
  status text not null default 'pending' check (status in ('pending', 'paid', 'cancelled')),
  sslcommerz_tran_id text unique,
  sslcommerz_val_id text,
  bdt_amount numeric(12, 2),
  stripe_checkout_session_id text unique,
  starts_at timestamptz,
  ends_at timestamptz,
  paid_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists listing_features_active_idx on public.listing_features (status, ends_at);
create index if not exists listing_features_listing_idx on public.listing_features (listing_id);

alter table public.listing_features enable row level security;

-- Sellers can see their own purchases (dashboard status). All writes go
-- through the service-role client in the payment routes.
drop policy if exists "Sellers read own listing features" on public.listing_features;
create policy "Sellers read own listing features" on public.listing_features
  for select to authenticated using (seller_id = auth.uid());

revoke all on public.listing_features from anon, authenticated;
grant select on public.listing_features to authenticated;
grant select, insert, update, delete on public.listing_features to service_role;

-- Ticked by the seller on the new-listing form ("Feature this listing on
-- the homepage"). The approval email then leads with the payment link.
alter table public.listings add column if not exists featured_requested boolean not null default false;
