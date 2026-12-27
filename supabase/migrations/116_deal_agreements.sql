-- 116: Step 15 (26 Dec 2026). Digital purchase agreement for an accepted
-- offer, signed electronically by both sides. The exact text is stored with
-- its SHA-256 fingerprint; each signature records the typed legal name, time,
-- IP and browser. A short verify code lets anyone confirm the agreement on
-- durqo.com/verify without seeing private details. Server-only. Additive.
create table if not exists public.deal_agreements (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null unique references public.deal_rooms(id) on delete cascade,
  version text not null,
  body jsonb not null,
  text text not null,
  text_hash text not null,
  verify_code text not null unique,
  created_at timestamptz not null default now()
);

create table if not exists public.deal_agreement_signatures (
  agreement_id uuid not null references public.deal_agreements(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null check (role in ('buyer', 'seller')),
  typed_name text not null check (char_length(typed_name) between 2 and 200),
  ip text,
  user_agent text check (char_length(user_agent) <= 400),
  signed_at timestamptz not null default now(),
  primary key (agreement_id, user_id)
);

alter table public.deal_agreements enable row level security;
alter table public.deal_agreement_signatures enable row level security;
grant select, insert, update, delete on public.deal_agreements, public.deal_agreement_signatures to service_role;
revoke all on public.deal_agreements, public.deal_agreement_signatures from anon, authenticated;

-- The deal room's activity record also shows agreement steps.
alter table public.deal_room_log drop constraint if exists deal_room_log_action_check;
alter table public.deal_room_log add constraint deal_room_log_action_check
  check (action in ('nda_accepted', 'file_uploaded', 'file_opened', 'file_removed', 'question_asked', 'question_answered', 'agreement_created', 'agreement_signed'));

-- Rollback: drop table if exists public.deal_agreement_signatures, public.deal_agreements; restore the old deal_room_log check (migration 113).
