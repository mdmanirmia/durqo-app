-- 117: Step 18 (26 Dec 2026). Finishing a deal.
-- 1) Transfer certificate: issued once an order is completed (ownership has
--    passed). Exact text + SHA-256 fingerprint + short code for
--    durqo.com/verify/<code>. No price on it.
-- 2) Completion checklist: each side ticks its own after-sale steps.
-- Server-only. Additive.
create table if not exists public.transfer_certificates (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.orders(id) on delete cascade,
  listing_id uuid not null references public.listings(id) on delete cascade,
  body jsonb not null,
  text text not null,
  text_hash text not null,
  verify_code text not null unique,
  issued_at timestamptz not null default now()
);

create table if not exists public.sale_checklist (
  order_id uuid not null references public.orders(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  item text not null check (char_length(item) <= 60),
  done_at timestamptz not null default now(),
  primary key (order_id, user_id, item)
);

alter table public.transfer_certificates enable row level security;
alter table public.sale_checklist enable row level security;
grant select, insert, update, delete on public.transfer_certificates, public.sale_checklist to service_role;
revoke all on public.transfer_certificates, public.sale_checklist from anon, authenticated;

-- Rollback: drop table if exists public.sale_checklist, public.transfer_certificates;
