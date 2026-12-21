-- Dec 21, 2026 (priority 3, valuations that don't become listings): a
-- follow-up email about 2 days after someone gets a Free Valuation, with
-- their estimate and a link to list the business, unless they already have
-- a listing. One email per address (valuation_followups). Rules live in
-- src/lib/valuation-followups.ts; the durqo-order-alerts pg_cron job
-- (migration 069, every 10 minutes) runs it through /api/hooks/order-alerts.
create table if not exists public.valuation_followups (
  email text primary key,
  lead_id uuid references public.valuation_leads (id) on delete set null,
  sent_at timestamptz not null default now()
);

alter table public.valuation_followups enable row level security;
revoke all on public.valuation_followups from anon, authenticated;
grant select, insert, update, delete on public.valuation_followups to service_role;

-- Valuations older than 7 days count as already followed up, so switching
-- this on doesn't email every past lead at once.
insert into public.valuation_followups (email, lead_id)
select distinct on (lower(trim(email))) lower(trim(email)), id
from public.valuation_leads
where created_at < now() - interval '7 days' and email is not null
order by lower(trim(email)), created_at desc
on conflict do nothing;
