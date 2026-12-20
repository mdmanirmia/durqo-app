-- Dec 20, 2026 ("akta analytics banate ... kon kon registered users kotobar
-- login kore ... koto time active thake, kon kon page e thake"):
-- per-user login, visit, page and active-time tracking for the admin
-- Analytics page. Service-role only; nothing here is readable by users.

-- 1) Logins: one row per sign-in. Supabase creates a row in auth.sessions
-- on every sign-in (password, code, link), so a trigger there records it.
create table if not exists public.user_logins (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  user_agent text,
  ip text,
  source text not null default 'session' check (source in ('session', 'backfill'))
);
create index if not exists user_logins_user_created_idx on public.user_logins (user_id, created_at desc);
create index if not exists user_logins_created_idx on public.user_logins (created_at desc);
alter table public.user_logins enable row level security;
revoke all on public.user_logins from anon, authenticated;
grant select, insert, update, delete on public.user_logins to service_role;

create or replace function public.log_user_login()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.user_logins (user_id, created_at, user_agent, ip)
  values (new.user_id, coalesce(new.created_at, now()), new.user_agent, host(new.ip));
  return new;
exception when others then
  -- Never block a sign-in because of analytics.
  return new;
end;
$$;
revoke all on function public.log_user_login() from public, anon, authenticated;

drop trigger if exists on_auth_session_created on auth.sessions;
create trigger on_auth_session_created
  after insert on auth.sessions
  for each row execute function public.log_user_login();

-- Backfill from sessions that still exist (signed-out sessions are gone, so
-- history before today is partial).
insert into public.user_logins (user_id, created_at, user_agent, ip, source)
select s.user_id, s.created_at, s.user_agent, host(s.ip), 'backfill'
from auth.sessions s
where s.user_id is not null and s.created_at is not null;

-- 2) Page views with active time. One row per page opened by a signed-in
-- user; the browser adds active seconds while the tab is visible and the
-- person has interacted in the last minute.
create table if not exists public.user_page_views (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  visit_id text not null,
  path text not null,
  started_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  active_seconds integer not null default 0
);
create index if not exists user_page_views_user_started_idx on public.user_page_views (user_id, started_at desc);
create index if not exists user_page_views_started_idx on public.user_page_views (started_at desc);
alter table public.user_page_views enable row level security;
revoke all on public.user_page_views from anon, authenticated;
grant select, insert, update, delete on public.user_page_views to service_role;

create or replace function public.track_page_beat(p_id uuid, p_user uuid, p_add integer)
returns void
language sql
security definer
set search_path = public
as $$
  update public.user_page_views
     set active_seconds = active_seconds + greatest(0, least(p_add, 60)),
         last_seen_at = now()
   where id = p_id and user_id = p_user;
$$;
revoke all on function public.track_page_beat(uuid, uuid, integer) from public, anon, authenticated;
grant execute on function public.track_page_beat(uuid, uuid, integer) to service_role;

-- 3) Report functions (days are counted in Bangladesh time). Admin
-- accounts are left out unless p_include_admins is true, so the site
-- owner's own browsing doesn't skew the numbers.
create or replace function public.analytics_users(p_from timestamptz, p_to timestamptz, p_include_admins boolean default false)
returns table (
  user_id uuid,
  logins bigint,
  visits bigint,
  active_days bigint,
  page_views bigint,
  active_seconds bigint,
  last_seen timestamptz,
  top_path text
)
language sql
stable
security definer
set search_path = public
as $$
  with excl as (
    select id from profiles where role = 'admin' and not p_include_admins
  ),
  l as (
    select user_id, count(*) n, max(created_at) last_at,
           array_agg(distinct (created_at at time zone 'Asia/Dhaka')::date) days
    from user_logins where created_at >= p_from and created_at < p_to
      and user_id not in (select id from excl)
    group by user_id
  ),
  v as (
    select user_id, count(*) n, count(distinct visit_id) visits, sum(active_seconds) secs,
           max(last_seen_at) last_at,
           array_agg(distinct (started_at at time zone 'Asia/Dhaka')::date) days
    from user_page_views where started_at >= p_from and started_at < p_to
      and user_id not in (select id from excl)
    group by user_id
  ),
  tp as (
    select distinct on (user_id) user_id, path
    from (select user_id, path, sum(active_seconds) s, count(*) c
          from user_page_views where started_at >= p_from and started_at < p_to
          group by user_id, path) x
    order by user_id, s desc, c desc
  ),
  ids as (select user_id from l union select user_id from v)
  select ids.user_id,
         coalesce(l.n, 0),
         coalesce(v.visits, 0),
         (select count(distinct d) from unnest(coalesce(l.days, '{}') || coalesce(v.days, '{}')) d),
         coalesce(v.n, 0),
         coalesce(v.secs, 0),
         greatest(l.last_at, v.last_at),
         tp.path
  from ids
  left join l on l.user_id = ids.user_id
  left join v on v.user_id = ids.user_id
  left join tp on tp.user_id = ids.user_id;
$$;

create or replace function public.analytics_series(p_from timestamptz, p_to timestamptz, p_bucket text, p_user uuid default null, p_include_admins boolean default false)
returns table (bucket date, active_users bigint, logins bigint, page_views bigint, active_seconds bigint)
language sql
stable
security definer
set search_path = public
as $$
  with excl as (
    select id from profiles where role = 'admin' and not p_include_admins and p_user is null
  ),
  ev as (
    select user_id, date_trunc(p_bucket, created_at at time zone 'Asia/Dhaka')::date b, 1 login, 0 pv, 0 secs
    from user_logins where created_at >= p_from and created_at < p_to and (p_user is null or user_id = p_user)
    union all
    select user_id, date_trunc(p_bucket, started_at at time zone 'Asia/Dhaka')::date, 0, 1, active_seconds
    from user_page_views where started_at >= p_from and started_at < p_to and (p_user is null or user_id = p_user)
  )
  select b, count(distinct user_id), sum(login), sum(pv), sum(secs)
  from ev where user_id not in (select id from excl) group by b order by b;
$$;

create or replace function public.analytics_pages(p_from timestamptz, p_to timestamptz, p_user uuid default null, p_include_admins boolean default false)
returns table (path text, views bigint, users bigint, active_seconds bigint)
language sql
stable
security definer
set search_path = public
as $$
  select path, count(*), count(distinct user_id), sum(active_seconds)
  from user_page_views
  where started_at >= p_from and started_at < p_to and (p_user is null or user_id = p_user)
    and (p_user is not null or p_include_admins or user_id not in (select id from profiles where role = 'admin'))
  group by path
  order by sum(active_seconds) desc, count(*) desc
  limit 200;
$$;

revoke all on function public.analytics_users(timestamptz, timestamptz, boolean) from public, anon, authenticated;
revoke all on function public.analytics_series(timestamptz, timestamptz, text, uuid, boolean) from public, anon, authenticated;
revoke all on function public.analytics_pages(timestamptz, timestamptz, uuid, boolean) from public, anon, authenticated;
grant execute on function public.analytics_users(timestamptz, timestamptz, boolean) to service_role;
grant execute on function public.analytics_series(timestamptz, timestamptz, text, uuid, boolean) to service_role;
grant execute on function public.analytics_pages(timestamptz, timestamptz, uuid, boolean) to service_role;
