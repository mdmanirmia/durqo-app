-- 095: Listing verification framework (owner-approved 26 Dec 2026).
-- "Verified Listings" stays Durqo's brand promise; a listing carries the
-- Verified badge only when its checks pass. Each check is a separate,
-- dated record with its method and period, kept as history (never edited
-- away). listings.is_verified becomes the real, computed badge flag.
--
-- Badge rule (public_listing_verified):
--   listing reviewed and live (published/sold)
--   + seller identity verified (profiles.is_verified or payout_verified)
--   + business ownership verified: control of the asset AND right to sell
--   + revenue: either revenue_status = 'pre_revenue' (confirmed by admin)
--     or revenue_status = 'revenue' with a current revenue check.
--   Listings whose revenue is not disclosed are never Verified.
-- Profit and traffic are extra checks shown separately.
-- Checks expire (expires_at) and are invalidated automatically when the
-- facts they rest on change (triggers below).

-- 1. Revenue status, set by an admin during review.
alter table public.listings
  add column if not exists revenue_status text
    check (revenue_status in ('revenue', 'pre_revenue', 'not_disclosed')),
  add column if not exists revenue_status_set_at timestamptz,
  add column if not exists revenue_status_set_by uuid references public.profiles(id);

-- 2. Checks (history: one row per verification decision).
create table if not exists public.listing_verifications (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings(id) on delete cascade,
  check_type text not null check (check_type in ('ownership', 'revenue', 'profit', 'traffic')),
  status text not null default 'verified'
    check (status in ('verified', 'rejected', 'expired', 'invalidated', 'revoked')),
  -- how it was checked
  source_kind text not null check (source_kind in ('manual_review', 'connected_source')),
  method text not null,             -- e.g. dns_txt, registrar_record, account_access, documents_reviewed, stripe_connected, ga4_connected
  provider text,                    -- e.g. stripe, ga4 (connected sources; future integrations)
  asset_control boolean,            -- ownership: seller controls the asset
  right_to_sell boolean,            -- ownership: seller may sell/transfer it
  period_start date,                -- revenue/profit/traffic: months covered
  period_end date,
  public_summary text,              -- safe, shown to buyers
  internal_notes text,              -- admins only, never public
  evidence_refs jsonb not null default '[]'::jsonb,  -- private storage paths / ids, admins only
  verified_by uuid references public.profiles(id),
  verified_at timestamptz not null default now(),
  expires_at timestamptz,
  ended_at timestamptz,
  ended_reason text,
  created_at timestamptz not null default now()
);
create index if not exists listing_verifications_listing_idx on public.listing_verifications (listing_id, check_type, verified_at desc);

-- 3. Append-only audit trail.
create table if not exists public.listing_verification_events (
  id bigserial primary key,
  verification_id uuid references public.listing_verifications(id) on delete set null,
  listing_id uuid not null,
  check_type text,
  event text not null,              -- created, expired, invalidated, revoked, revenue_status_set
  reason text,
  actor_id uuid,
  created_at timestamptz not null default now()
);
create index if not exists listing_verification_events_listing_idx on public.listing_verification_events (listing_id, created_at desc);

alter table public.listing_verifications enable row level security;
alter table public.listing_verification_events enable row level security;
-- No user policies: only the server (service_role) reads and writes these.
revoke all on public.listing_verifications from public, anon, authenticated;
revoke all on public.listing_verification_events from public, anon, authenticated;
grant select, insert, update on public.listing_verifications to service_role;
grant select, insert on public.listing_verification_events to service_role;
grant usage, select on sequence public.listing_verification_events_id_seq to service_role;

-- History is kept: a check can only move from verified to an end state,
-- once, and nothing else on the row may change.
create or replace function public.listing_verifications_guard()
returns trigger language plpgsql set search_path = public as $$
begin
  if old.status <> 'verified' then
    raise exception 'Ended verification records cannot be changed.';
  end if;
  if new.status = 'verified' or (to_jsonb(new) - array['status','ended_at','ended_reason'])
                                 <> (to_jsonb(old) - array['status','ended_at','ended_reason']) then
    raise exception 'Only the end of a verification can be recorded.';
  end if;
  new.ended_at := coalesce(new.ended_at, now());
  return new;
end;
$$;
drop trigger if exists listing_verifications_guard on public.listing_verifications;
create trigger listing_verifications_guard before update on public.listing_verifications
  for each row execute function public.listing_verifications_guard();
create or replace function public.listing_verifications_no_delete()
returns trigger language plpgsql set search_path = public as $$ begin raise exception 'Verification history cannot be deleted.'; end; $$;
drop trigger if exists listing_verifications_no_delete on public.listing_verifications;
create trigger listing_verifications_no_delete before delete on public.listing_verifications
  for each row when (pg_trigger_depth() = 0) execute function public.listing_verifications_no_delete();

-- 4. The badge rule.
create or replace function public.current_listing_check(p_listing uuid, p_type text)
returns public.listing_verifications language sql stable set search_path = public as $$
  select v.* from public.listing_verifications v
   where v.listing_id = p_listing and v.check_type = p_type and v.status = 'verified'
     and (v.expires_at is null or v.expires_at > now())
     and (p_type <> 'ownership' or (coalesce(v.asset_control, false) and coalesce(v.right_to_sell, false)))
   order by v.verified_at desc limit 1;
$$;

create or replace function public.compute_listing_verified(p_listing uuid)
returns boolean language sql stable set search_path = public as $$
  select coalesce((
    select l.status in ('published', 'sold')
       and coalesce(p.is_verified or p.payout_verified, false)
       and (public.current_listing_check(l.id, 'ownership')).id is not null
       and (
         l.revenue_status = 'pre_revenue'
         or (l.revenue_status = 'revenue' and (public.current_listing_check(l.id, 'revenue')).id is not null)
       )
      from public.listings l join public.profiles p on p.id = l.seller_id
     where l.id = p_listing), false);
$$;

create or replace function public.refresh_listing_verified(p_listing uuid)
returns boolean language plpgsql security definer set search_path = public as $$
declare v boolean := public.compute_listing_verified(p_listing);
begin
  update public.listings set is_verified = v where id = p_listing and is_verified is distinct from v;
  return v;
end;
$$;

-- Marks expired checks and refreshes every badge (run daily by pg_cron).
create or replace function public.refresh_all_listing_verifications()
returns integer language plpgsql security definer set search_path = public as $$
declare n int := 0; r record;
begin
  update public.listing_verifications
     set status = 'expired', ended_reason = 'Evidence period ended.'
   where status = 'verified' and expires_at is not null and expires_at <= now();
  for r in select id from public.listings loop
    if public.refresh_listing_verified(r.id) then n := n + 1; end if;
  end loop;
  return n;
end;
$$;

-- 5. Automatic invalidation when the facts change.
create or replace function public.invalidate_listing_checks(p_listing uuid, p_types text[], p_reason text)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.listing_verifications
     set status = 'invalidated', ended_reason = p_reason
   where listing_id = p_listing and status = 'verified' and check_type = any(p_types)
     and source_kind = 'manual_review';
  if coalesce(current_setting('durqo.skip_verified_refresh', true), '') <> 'on' then
    perform public.refresh_listing_verified(p_listing);
  end if;
end;
$$;

create or replace function public.listings_verification_watch()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.business_url is distinct from old.business_url or new.category_id is distinct from old.category_id
     or new.title is distinct from old.title then
    perform set_config('durqo.skip_verified_refresh', 'on', true);
    perform public.invalidate_listing_checks(new.id, array['ownership'], 'Business name, URL or category changed.');
    perform set_config('durqo.skip_verified_refresh', '', true);
    new.is_verified := false;
  end if;
  if new.monthly_expenses is distinct from old.monthly_expenses then
    perform set_config('durqo.skip_verified_refresh', 'on', true);
    perform public.invalidate_listing_checks(new.id, array['profit'], 'Monthly expenses changed.');
    perform set_config('durqo.skip_verified_refresh', '', true);
  end if;
  if new.revenue_status is distinct from old.revenue_status then
    insert into public.listing_verification_events (listing_id, check_type, event, reason, actor_id)
    values (new.id, 'revenue', 'revenue_status_set', coalesce(new.revenue_status, 'cleared'), new.revenue_status_set_by);
  end if;
  if new.status is distinct from old.status or new.revenue_status is distinct from old.revenue_status then
    new.is_verified := false;  -- recomputed just below by the AFTER trigger
  end if;
  return new;
end;
$$;
drop trigger if exists listings_verification_watch on public.listings;
create trigger listings_verification_watch before update on public.listings
  for each row execute function public.listings_verification_watch();

create or replace function public.listings_verification_refresh_after()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status is distinct from old.status or new.revenue_status is distinct from old.revenue_status
     or new.business_url is distinct from old.business_url or new.category_id is distinct from old.category_id
     or new.title is distinct from old.title or new.monthly_expenses is distinct from old.monthly_expenses then
    perform public.refresh_listing_verified(new.id);
  end if;
  return null;
end;
$$;
drop trigger if exists listings_verification_refresh_after on public.listings;
create trigger listings_verification_refresh_after after update on public.listings
  for each row execute function public.listings_verification_refresh_after();

create or replace function public.monthly_stats_verification_watch()
returns trigger language plpgsql security definer set search_path = public as $$
declare lid uuid := coalesce(new.listing_id, old.listing_id);
begin
  if tg_op = 'DELETE' or tg_op = 'INSERT'
     or new.income is distinct from old.income or new.month is distinct from old.month then
    if (tg_op = 'INSERT' and coalesce(new.income, 0) = 0) then return null; end if;
    perform public.invalidate_listing_checks(lid, array['revenue','profit'], 'Monthly income changed.');
  end if;
  return null;
end;
$$;
drop trigger if exists monthly_stats_verification_watch on public.listing_monthly_stats;
create trigger monthly_stats_verification_watch after insert or update or delete on public.listing_monthly_stats
  for each row execute function public.monthly_stats_verification_watch();

create or replace function public.seo_data_verification_watch()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform public.invalidate_listing_checks(coalesce(new.listing_id, old.listing_id), array['traffic'], 'Traffic figures changed.');
  return null;
end;
$$;
drop trigger if exists seo_data_verification_watch on public.listing_seo_data;
create trigger seo_data_verification_watch after insert or update or delete on public.listing_seo_data
  for each row execute function public.seo_data_verification_watch();

-- Identity changes re-check that seller's listings.
create or replace function public.profiles_verification_watch()
returns trigger language plpgsql security definer set search_path = public as $$
declare r record;
begin
  if new.is_verified is distinct from old.is_verified or new.payout_verified is distinct from old.payout_verified then
    for r in select id from public.listings where seller_id = new.id loop
      perform public.refresh_listing_verified(r.id);
    end loop;
  end if;
  return null;
end;
$$;
drop trigger if exists profiles_verification_watch on public.profiles;
create trigger profiles_verification_watch after update on public.profiles
  for each row execute function public.profiles_verification_watch();

-- New checks refresh the badge.
create or replace function public.listing_verifications_refresh_after()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  -- Audit trail: every new check and every end of a check.
  if tg_op = 'INSERT' then
    insert into public.listing_verification_events (verification_id, listing_id, check_type, event, reason, actor_id)
    values (new.id, new.listing_id, new.check_type,
            case when new.status = 'verified' then 'created' else new.status end, new.public_summary, new.verified_by);
  elsif new.status is distinct from old.status then
    insert into public.listing_verification_events (verification_id, listing_id, check_type, event, reason)
    values (new.id, new.listing_id, new.check_type, new.status, new.ended_reason);
  end if;
  if coalesce(current_setting('durqo.skip_verified_refresh', true), '') <> 'on' then
    perform public.refresh_listing_verified(new.listing_id);
  end if;
  return null;
end;
$$;
drop trigger if exists listing_verifications_refresh_after on public.listing_verifications;
create trigger listing_verifications_refresh_after after insert or update on public.listing_verifications
  for each row execute function public.listing_verifications_refresh_after();

-- Only the server may call these.
do $$
declare f text;
begin
  foreach f in array array['current_listing_check(uuid, text)','compute_listing_verified(uuid)',
    'refresh_listing_verified(uuid)','refresh_all_listing_verifications()',
    'invalidate_listing_checks(uuid, text[], text)'] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;

-- 6. Start honest: no listing is verified until it passes the checks.
-- (listings.is_verified was never set true before; the old code derived
-- the badge from status instead.)
update public.listings set is_verified = false where is_verified;

-- 7. Daily expiry + refresh.
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'refresh-listing-verifications';
    perform cron.schedule('refresh-listing-verifications', '17 6 * * *', 'select public.refresh_all_listing_verifications()');
  end if;
end $$;
