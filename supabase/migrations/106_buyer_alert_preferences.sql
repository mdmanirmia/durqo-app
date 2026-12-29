-- 106: Step 9, buyer preferences for the daily new-listing email (26 Dec 2026).
-- A buyer picks categories, a budget range and "earning businesses only";
-- the email then shows only listings that match. No row = every listing (as
-- today). Read by the owner; written through the server. Additive.

create table if not exists public.buyer_alert_preferences (
  user_id uuid primary key references auth.users (id) on delete cascade,
  category_ids text[] not null default '{}',
  min_price numeric check (min_price is null or min_price >= 0),
  max_price numeric check (max_price is null or max_price >= 0),
  earning_only boolean not null default false,
  updated_at timestamptz not null default now()
);

alter table public.buyer_alert_preferences enable row level security;
drop policy if exists buyer_alert_preferences_own_read on public.buyer_alert_preferences;
create policy buyer_alert_preferences_own_read on public.buyer_alert_preferences
  for select to authenticated using (user_id = auth.uid());

revoke all on public.buyer_alert_preferences from anon, authenticated;
grant select on public.buyer_alert_preferences to authenticated;
grant select, insert, update, delete on public.buyer_alert_preferences to service_role;

-- Rollback: drop table if exists public.buyer_alert_preferences;
