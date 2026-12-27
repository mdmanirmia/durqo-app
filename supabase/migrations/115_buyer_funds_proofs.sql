-- 115: Step 17 (26 Dec 2026). Proof of funds. A buyer uploads a bank or
-- investment statement privately; a Durqo admin confirms "funds of at least
-- $X"; sellers who receive that buyer's offers see "Funds verified up to $X"
-- until it expires. The file is deleted from storage once reviewed (only the
-- result is kept). Private bucket with no storage policies; server-only table.
-- Additive.

insert into storage.buckets (id, name, public, file_size_limit)
values ('funds-proofs', 'funds-proofs', false, 15728640)
on conflict (id) do nothing;

create table if not exists public.buyer_funds_proofs (
  id uuid primary key default gen_random_uuid(),
  buyer_id uuid not null references public.profiles(id) on delete cascade,
  path text not null unique,
  name text not null check (char_length(name) <= 200),
  size_bytes bigint not null check (size_bytes > 0),
  doc_kind text not null check (doc_kind in ('bank_statement', 'investment_statement', 'bank_letter', 'other')),
  declared_amount_usd numeric(14,2) check (declared_amount_usd > 0),
  note text check (char_length(note) <= 500),
  status text not null default 'pending' check (status in ('pending', 'verified', 'rejected', 'removed')),
  verified_amount_usd numeric(14,2) check (verified_amount_usd > 0),
  review_note text check (char_length(review_note) <= 500),
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  expires_at timestamptz,
  file_deleted_at timestamptz,
  created_at timestamptz not null default now(),
  check (status <> 'verified' or (verified_amount_usd is not null and expires_at is not null))
);
create index if not exists buyer_funds_proofs_buyer on public.buyer_funds_proofs (buyer_id, status);

alter table public.buyer_funds_proofs enable row level security;
grant select, insert, update, delete on public.buyer_funds_proofs to service_role;
revoke all on public.buyer_funds_proofs from anon, authenticated;

-- Rollback: drop table if exists public.buyer_funds_proofs; delete from storage.buckets where id = 'funds-proofs' (only when empty).
