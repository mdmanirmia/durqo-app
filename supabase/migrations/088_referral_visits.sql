-- Dec 21, 2026: Refer & Earn link visits. One row per unique visitor
-- (browser) per referrer, recorded by /api/referrals/visit when someone
-- opens a ?ref= link. Bots/link-preview fetchers and the referrer's own
-- clicks are skipped in the route. Shown on /dashboard/referrals and
-- /dashboard/admin/referrals.
create table if not exists public.referral_visits (
  id uuid primary key default gen_random_uuid(),
  referrer_id uuid not null references auth.users (id) on delete cascade,
  code text not null,
  visitor_id text not null,
  device text,
  landing_path text,
  created_at timestamptz not null default now(),
  unique (referrer_id, visitor_id)
);
create index if not exists referral_visits_referrer_idx on public.referral_visits (referrer_id, created_at desc);

alter table public.referral_visits enable row level security;
drop policy if exists "Referrer sees own visits" on public.referral_visits;
create policy "Referrer sees own visits" on public.referral_visits
  for select to authenticated using (referrer_id = auth.uid());

revoke all on public.referral_visits from anon, authenticated;
grant select on public.referral_visits to authenticated;
grant select, insert, update, delete on public.referral_visits to service_role;
