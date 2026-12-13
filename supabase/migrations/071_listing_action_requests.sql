-- Dec 13, 2026 ("seller ra list submit korar por, tader proof of income
-- documents deina ... business link thik thakbena or business data correct
-- thabena so ei sob khete aami action required kore dibo ... follow up o
-- dite parbo publish howar ag porjonto ... listing publish howar por o
-- data change kore fele ... tader kehtre o action required"):
-- an admin "Action required" request on a listing (pending or live). The
-- seller gets a branded email with the checklist and details, sees it on
-- their dashboard and edit page, and can tell admin when it's done. Admin
-- can send follow-up reminders until it is resolved (approving or rejecting
-- a pending listing resolves it automatically; admin can also resolve it by
-- hand). The listing's own status is not changed by a request.

create table if not exists public.listing_action_requests (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings(id) on delete cascade,
  seller_id uuid not null references public.profiles(id) on delete cascade,
  items text[] not null default '{}',
  message text not null default '',
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  last_emailed_at timestamptz,
  -- [{ "at": ISO timestamp, "note": text }]
  follow_ups jsonb not null default '[]'::jsonb,
  seller_responded_at timestamptz,
  seller_response text,
  resolved_at timestamptz,
  resolved_reason text
);

-- At most one open request per listing.
create unique index if not exists listing_action_requests_one_open
  on public.listing_action_requests (listing_id)
  where resolved_at is null;
create index if not exists listing_action_requests_seller
  on public.listing_action_requests (seller_id, created_at desc);

alter table public.listing_action_requests enable row level security;

-- Sellers can read their own requests (dashboard + edit page banners).
-- All writes go through server actions using the service-role client.
drop policy if exists listing_action_requests_select_own on public.listing_action_requests;
create policy listing_action_requests_select_own
  on public.listing_action_requests
  for select
  to authenticated
  using (seller_id = auth.uid());

-- Explicit Data API grants (required for new public tables from Oct 30, 2026).
grant select on public.listing_action_requests to authenticated;
grant select, insert, update, delete on public.listing_action_requests to service_role;

-- This project still applies broad default privileges to new tables, so
-- strip everything except what the app needs (RLS would block writes
-- anyway, but the table should not be writable by anon/authenticated at all).
revoke all on public.listing_action_requests from anon;
revoke insert, update, delete, truncate, references, trigger on public.listing_action_requests from authenticated;
grant select on public.listing_action_requests to authenticated;
