-- 101: manual verification by screen recording (owner decision 26 Dec 2026).
-- For checks that cannot be connected (bank / bKash income, Facebook shops,
-- Amazon, services ...) the seller records a Loom video following Durqo's
-- instructions and submits the link. An admin watches it and records the
-- check as "Screen recording reviewed by Durqo" (listing_verifications,
-- source_kind manual_review), shown to buyers separately from connected
-- sources. Live calls come later. Additive: new table only.

create table if not exists public.listing_verification_videos (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings (id) on delete cascade,
  seller_id uuid not null references public.profiles (id) on delete cascade,
  video_url text not null check (video_url ~ '^https://(www\.)?loom\.com/(share|embed)/[A-Za-z0-9]+'),
  checks text[] not null check (cardinality(checks) > 0 and checks <@ array['ownership', 'revenue', 'profit', 'traffic']::text[]),
  note text check (note is null or char_length(note) <= 1000),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'rejected')),
  review_note text,
  reviewed_by uuid references public.profiles (id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists listing_verification_videos_listing_idx on public.listing_verification_videos (listing_id, created_at desc);

alter table public.listing_verification_videos enable row level security;

-- Sellers see their own submissions; every write goes through the server.
drop policy if exists listing_verification_videos_own_read on public.listing_verification_videos;
create policy listing_verification_videos_own_read on public.listing_verification_videos
  for select to authenticated using (seller_id = auth.uid());

revoke all on public.listing_verification_videos from anon, authenticated;
grant select on public.listing_verification_videos to authenticated;
grant select, insert, update, delete on public.listing_verification_videos to service_role;

-- Rollback: drop table if exists public.listing_verification_videos;
