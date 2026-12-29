-- 134 (28 Dec 2026, owner: "Search Console connect, AdSense/AdMob ... start
-- kore dao"): sellers connect Google Search Console (traffic, and ownership
-- once an admin confirms the site), Google AdSense and AdMob (income), all
-- read-only, with the same Google sign-in as Analytics and YouTube.

-- Search Console: holds OAuth tokens, so server-only like
-- listing_ga_connections / listing_youtube_connections (RLS on, no policies,
-- only service_role).
create table if not exists public.listing_gsc_connections (
  listing_id uuid primary key references public.listings(id) on delete cascade,
  seller_id uuid not null references public.profiles(id) on delete cascade,
  site_url text,                          -- e.g. sc-domain:example.com or https://example.com/
  permission_level text,                  -- siteOwner / siteFullUser / siteRestrictedUser
  site_matches boolean,                   -- the site is the listing's website
  sites jsonb,                            -- every site the seller's Google account can see (to choose from)
  access_token text,
  refresh_token text,
  token_expires_at timestamptz,
  status text not null default 'active' check (status in ('active', 'error', 'pending_site')),
  error_message text,
  connected_at timestamptz not null default now(),
  last_synced_at timestamptz,
  totals jsonb                            -- last 12 months: clicks, impressions, ctr, position, by month
);
alter table public.listing_gsc_connections enable row level security;
revoke all on public.listing_gsc_connections from anon, authenticated;
grant select, insert, update, delete on public.listing_gsc_connections to service_role;

-- AdMob joins the income connections (AdSense was already allowed).
alter table public.listing_income_connections drop constraint if exists listing_income_connections_provider_check;
alter table public.listing_income_connections
  add constraint listing_income_connections_provider_check check (provider in ('stripe', 'woocommerce', 'adsense', 'admob'));

-- 28 Dec 2026: a broken connection is told to the seller once (monthly refresh).
alter table public.listing_gsc_connections add column if not exists broken_notified_at timestamptz;
alter table public.listing_ga_connections add column if not exists broken_notified_at timestamptz;
alter table public.listing_youtube_connections add column if not exists broken_notified_at timestamptz;
alter table public.listing_income_connections add column if not exists broken_notified_at timestamptz;

-- Rollback: drop table public.listing_gsc_connections; restore the old provider check;
-- drop the broken_notified_at columns.
