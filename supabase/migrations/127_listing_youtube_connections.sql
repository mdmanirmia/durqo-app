-- 127 (28 Dec 2026, owner: "You tube er khete ki Channel connect ... GA er
-- moto kore connect korte parto"): a seller connects the YouTube channel
-- they are selling (signs in with Google, read-only). Holds OAuth tokens,
-- so like listing_ga_connections it is server-only: RLS on, no policies,
-- only service_role is granted access.
create table if not exists public.listing_youtube_connections (
  listing_id uuid primary key references public.listings(id) on delete cascade,
  seller_id uuid not null references public.profiles(id) on delete cascade,
  channel_id text,
  channel_title text,
  channel_handle text,
  channel_url_matches boolean,           -- the connected channel is the one in the listing's URL
  access_token text,
  refresh_token text,
  token_expires_at timestamptz,
  monetary_access boolean not null default false,  -- the seller allowed revenue to be read
  status text not null default 'active' check (status in ('active', 'error')),
  error_message text,
  connected_at timestamptz not null default now(),
  last_synced_at timestamptz,
  totals jsonb                           -- last 12 months: views, minutes watched, subscribers, revenue by month
);

alter table public.listing_youtube_connections enable row level security;
revoke all on public.listing_youtube_connections from anon, authenticated;
grant select, insert, update, delete on public.listing_youtube_connections to service_role;

-- Rollback: drop table public.listing_youtube_connections;
