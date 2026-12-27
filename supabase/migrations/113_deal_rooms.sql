-- 113: Step 14 (26 Dec 2026). Private document room for an accepted offer.
-- Opens when both sides' ID is verified and both accepted the confidentiality
-- agreement under their legal names (owner decision: ID at deal start, NDA
-- needs real names). Files live in a private bucket with NO storage
-- policies: only the server can read or write them, so every open goes
-- through the server and is recorded. Tables are server-only too.
-- Additive; nothing on the live site uses these.

insert into storage.buckets (id, name, public, file_size_limit)
values ('deal-room', 'deal-room', false, 26214400)
on conflict (id) do nothing;

create table if not exists public.deal_rooms (
  id uuid primary key default gen_random_uuid(),
  offer_id uuid not null unique references public.listing_offers(id) on delete cascade,
  listing_id uuid not null references public.listings(id) on delete cascade,
  buyer_id uuid not null references public.profiles(id) on delete cascade,
  seller_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.deal_room_ndas (
  room_id uuid not null references public.deal_rooms(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  legal_name text not null check (char_length(legal_name) between 2 and 200),
  nda_version text not null,
  accepted_at timestamptz not null default now(),
  primary key (room_id, user_id)
);

create table if not exists public.deal_room_files (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.deal_rooms(id) on delete cascade,
  uploaded_by uuid not null references public.profiles(id) on delete cascade,
  path text not null unique,
  name text not null check (char_length(name) <= 200),
  size_bytes bigint not null check (size_bytes > 0),
  content_type text,
  note text check (char_length(note) <= 500),
  created_at timestamptz not null default now(),
  removed_at timestamptz
);
create index if not exists deal_room_files_room on public.deal_room_files (room_id);

create table if not exists public.deal_room_questions (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.deal_rooms(id) on delete cascade,
  asked_by uuid not null references public.profiles(id) on delete cascade,
  question text not null check (char_length(question) between 3 and 2000),
  answer text check (char_length(answer) <= 4000),
  answered_by uuid references public.profiles(id) on delete set null,
  answered_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists deal_room_questions_room on public.deal_room_questions (room_id);

create table if not exists public.deal_room_log (
  id bigserial primary key,
  room_id uuid not null references public.deal_rooms(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete set null,
  action text not null check (action in ('nda_accepted', 'file_uploaded', 'file_opened', 'file_removed', 'question_asked', 'question_answered')),
  file_id uuid references public.deal_room_files(id) on delete set null,
  at timestamptz not null default now()
);
create index if not exists deal_room_log_room on public.deal_room_log (room_id, at desc);

alter table public.deal_rooms enable row level security;
alter table public.deal_room_ndas enable row level security;
alter table public.deal_room_files enable row level security;
alter table public.deal_room_questions enable row level security;
alter table public.deal_room_log enable row level security;
-- Server-only (no anon/authenticated grants): the app checks who may see
-- what before every read and records it.
grant select, insert, update, delete on public.deal_rooms, public.deal_room_ndas, public.deal_room_files,
  public.deal_room_questions, public.deal_room_log to service_role;
grant usage, select on sequence public.deal_room_log_id_seq to service_role;
-- This project still default-grants new tables to anon/authenticated, so
-- take those away explicitly (RLS with no policies already blocks them).
revoke all on public.deal_rooms, public.deal_room_ndas, public.deal_room_files, public.deal_room_questions, public.deal_room_log from anon, authenticated;
revoke all on sequence public.deal_room_log_id_seq from anon, authenticated;

-- Rollback:
--   drop table if exists public.deal_room_log, public.deal_room_questions, public.deal_room_files, public.deal_room_ndas, public.deal_rooms;
--   delete from storage.buckets where id = 'deal-room';  (only when empty)
