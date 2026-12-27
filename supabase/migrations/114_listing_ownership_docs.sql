-- 114: owner (26 Dec 2026): business ownership can also be verified from
-- the seller's documents (domain registration, hosting invoice, trade
-- licence / company registration, app-store developer account...), when the
-- name on them matches the seller's verified ID. Files are private: a bucket
-- with no storage policies, read and written only by the server.
-- Additive; server-only table.

insert into storage.buckets (id, name, public, file_size_limit)
values ('ownership-docs', 'ownership-docs', false, 15728640)
on conflict (id) do nothing;

create table if not exists public.listing_ownership_docs (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings(id) on delete cascade,
  seller_id uuid not null references public.profiles(id) on delete cascade,
  path text not null unique,
  name text not null check (char_length(name) <= 200),
  doc_type text not null check (doc_type in ('domain_registration', 'hosting_invoice', 'business_registration', 'platform_account', 'trademark', 'other')),
  size_bytes bigint not null check (size_bytes > 0),
  note text check (char_length(note) <= 500),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'rejected', 'removed')),
  review_note text check (char_length(review_note) <= 500),
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists listing_ownership_docs_listing on public.listing_ownership_docs (listing_id, status);

alter table public.listing_ownership_docs enable row level security;
grant select, insert, update, delete on public.listing_ownership_docs to service_role;
-- This project still default-grants new tables to anon/authenticated; take that away.
revoke all on public.listing_ownership_docs from anon, authenticated;

-- Rollback: drop table if exists public.listing_ownership_docs; delete from storage.buckets where id = 'ownership-docs' (only when empty).
