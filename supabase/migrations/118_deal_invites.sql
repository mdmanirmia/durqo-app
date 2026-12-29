-- 118: Step 16 (26 Dec 2026). Close a Deal: a seller invites a buyer they met
-- elsewhere with a private link at an agreed price. Accepting creates an
-- accepted offer, so the normal path follows (ID, confidentiality terms,
-- signed agreement, payment held by Durqo, Transfer Room, certificate).
-- Server-only. Additive.
create table if not exists public.deal_invites (
  id uuid primary key default gen_random_uuid(),
  token text not null unique check (char_length(token) >= 24),
  listing_id uuid not null references public.listings(id) on delete cascade,
  seller_id uuid not null references public.profiles(id) on delete cascade,
  amount numeric(12,2) not null check (amount >= 10),
  buyer_email text check (char_length(buyer_email) <= 200),
  note text check (char_length(note) <= 500),
  status text not null default 'open' check (status in ('open', 'accepted', 'cancelled', 'expired')),
  expires_at timestamptz not null,
  accepted_by uuid references public.profiles(id) on delete set null,
  offer_id uuid references public.listing_offers(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists deal_invites_seller on public.deal_invites (seller_id, created_at desc);

alter table public.deal_invites enable row level security;
grant select, insert, update, delete on public.deal_invites to service_role;
revoke all on public.deal_invites from anon, authenticated;

-- Rollback: drop table if exists public.deal_invites;
