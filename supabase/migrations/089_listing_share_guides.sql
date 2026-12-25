-- Dec 25, 2026: "Share your listing" seller guide email, sent once about
-- 24 hours after a listing is approved (pending_review -> published).
-- A row is added at approval (src/app/dashboard/admin/actions.ts); the
-- durqo-order-alerts pg_cron job (migration 069, every 10 minutes) sends it
-- through /api/hooks/order-alerts (src/lib/listing-share-guide.ts).
-- Listings that were already live before this have no row, so they are not
-- emailed.
create table if not exists public.listing_share_guides (
  listing_id uuid primary key references public.listings (id) on delete cascade,
  approved_at timestamptz not null default now(),
  sent_at timestamptz
);

alter table public.listing_share_guides enable row level security;
revoke all on public.listing_share_guides from anon, authenticated;
grant select, insert, update, delete on public.listing_share_guides to service_role;
