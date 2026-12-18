-- 2026-12-15: when admin rejects a listing, the reasons are stored here and
-- emailed to the seller. Kept in its own table (not on listings) because
-- sellers can update their own listings row; only the service role writes
-- here. Sellers can read the rejections of their own listings.
create table if not exists public.listing_rejections (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings(id) on delete cascade,
  reasons text[] not null default '{}',
  message text not null default '',
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  emailed_at timestamptz
);

create index if not exists listing_rejections_listing_idx on public.listing_rejections (listing_id, created_at desc);

alter table public.listing_rejections enable row level security;

drop policy if exists listing_rejections_select_own on public.listing_rejections;
create policy listing_rejections_select_own on public.listing_rejections for select to authenticated
  using (exists (select 1 from public.listings l where l.id = listing_id and l.seller_id = auth.uid()));

-- Explicit grants (CLAUDE.md). New tables still pick up broad default
-- privileges here, so revoke first and grant only what the app needs.
revoke all on public.listing_rejections from anon, authenticated;
grant select on public.listing_rejections to authenticated;
grant select, insert, update, delete on public.listing_rejections to service_role;
