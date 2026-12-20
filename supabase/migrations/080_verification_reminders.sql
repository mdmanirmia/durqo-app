-- Dec 19, 2026: automatic "verify your email" reminders (1 hour and 24 hours
-- after signup), sent by /api/hooks/message-reminders (pg_cron, every 10
-- minutes). One row per reminder actually sent, so each goes out once.
create table if not exists public.verification_reminders (
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('1h', '24h')),
  sent_at timestamptz not null default now(),
  primary key (user_id, kind)
);
alter table public.verification_reminders enable row level security;
revoke all on public.verification_reminders from anon, authenticated;
grant select, insert, update, delete on public.verification_reminders to service_role;
