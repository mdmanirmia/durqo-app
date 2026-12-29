-- 102: admin asks a seller for stronger proof (owner decision 26 Dec 2026).
-- When the seller's screenshots don't look authentic, the admin asks them to
-- connect an account, send a Loom recording or join a live video call. The
-- request is emailed and shown on the seller's "Get your listing verified"
-- card until the requested checks are done. It never unpublishes the listing.
-- Additive: new table only.

create table if not exists public.listing_verification_requests (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings (id) on delete cascade,
  checks text[] not null check (cardinality(checks) > 0 and checks <@ array['ownership', 'revenue', 'profit', 'traffic']::text[]),
  options text[] not null check (cardinality(options) > 0 and options <@ array['connect', 'video', 'live_call']::text[]),
  note text check (note is null or char_length(note) <= 1000),
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);
create index if not exists listing_verification_requests_listing_idx on public.listing_verification_requests (listing_id, created_at desc);

alter table public.listing_verification_requests enable row level security;

-- The listing's seller can read requests about their own listing; writes go through the server.
drop policy if exists listing_verification_requests_seller_read on public.listing_verification_requests;
create policy listing_verification_requests_seller_read on public.listing_verification_requests
  for select to authenticated
  using (exists (select 1 from public.listings l where l.id = listing_id and l.seller_id = auth.uid()));

revoke all on public.listing_verification_requests from anon, authenticated;
grant select on public.listing_verification_requests to authenticated;
grant select, insert, update, delete on public.listing_verification_requests to service_role;

-- Rollback: drop table if exists public.listing_verification_requests;
