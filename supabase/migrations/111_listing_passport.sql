-- 111: Step 8 (26 Dec 2026). Business Passport: one page per business with
-- what Durqo checked, how and when. Private by default (no row = private);
-- the owner chooses: private, signed-in members, or anyone with the link.
-- Additive; server-only writes.
create table if not exists public.listing_passports (
  listing_id uuid primary key references public.listings(id) on delete cascade,
  visibility text not null default 'private' check (visibility in ('private', 'signed_in', 'public')),
  updated_at timestamptz not null default now()
);
alter table public.listing_passports enable row level security;
drop policy if exists listing_passports_owner_read on public.listing_passports;
create policy listing_passports_owner_read on public.listing_passports
  for select to authenticated
  using (exists (select 1 from public.listings l where l.id = listing_id and l.seller_id = auth.uid()));
grant select on public.listing_passports to authenticated;
grant select, insert, update, delete on public.listing_passports to service_role;

-- Rollback: drop table if exists public.listing_passports;
