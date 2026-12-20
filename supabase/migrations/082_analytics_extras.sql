-- Dec 20, 2026 ("ja ja add korle valo hobe sob add kore"): more Admin >
-- Analytics: where people come from, devices, marketplace searches, busiest
-- hours, signup funnel, returning/inactive users, win-back emails and a
-- daily summary email. Service-role only.

alter table public.user_page_views
  add column if not exists device text,
  add column if not exists browser text,
  add column if not exists in_app text,
  add column if not exists query text,
  add column if not exists source text;

-- Where each user first came from (first visit on the device they signed
-- up or first logged in on). Users from before Dec 20, 2026 have no row.
create table if not exists public.user_acquisition (
  user_id uuid primary key references auth.users(id) on delete cascade,
  source text not null,
  medium text,
  campaign text,
  referrer text,
  landing_path text,
  first_seen_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.user_acquisition enable row level security;
revoke all on public.user_acquisition from anon, authenticated;
grant select, insert, update, delete on public.user_acquisition to service_role;

-- "We miss you" emails sent from Analytics to inactive users.
create table if not exists public.user_winback_emails (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  sent_at timestamptz not null default now(),
  sent_by uuid
);
create index if not exists user_winback_emails_user_idx on public.user_winback_emails (user_id, sent_at desc);
alter table public.user_winback_emails enable row level security;
revoke all on public.user_winback_emails from anon, authenticated;
grant select, insert, update, delete on public.user_winback_emails to service_role;

-- One row per day the summary email went out, so it's sent once.
create table if not exists public.analytics_daily_summaries (
  day date primary key,
  sent_at timestamptz not null default now()
);
alter table public.analytics_daily_summaries enable row level security;
revoke all on public.analytics_daily_summaries from anon, authenticated;
grant select, insert, update, delete on public.analytics_daily_summaries to service_role;

-- Busiest hours: distinct active users per weekday x hour (Bangladesh time).
create or replace function public.analytics_heatmap(p_from timestamptz, p_to timestamptz)
returns table (dow int, hour int, users bigint)
language sql stable security definer set search_path = public
as $$
  with ev as (
    select user_id, started_at at time zone 'Asia/Dhaka' t from user_page_views
    where started_at >= p_from and started_at < p_to
    union all
    select user_id, created_at at time zone 'Asia/Dhaka' from user_logins
    where created_at >= p_from and created_at < p_to
  )
  select extract(dow from t)::int, extract(hour from t)::int, count(distinct user_id)
  from ev
  where user_id not in (select id from profiles where role = 'admin')
  group by 1, 2;
$$;

-- Signup funnel for accounts created in the range. "Engaged" = sent a
-- message, made a listing, wishlisted, added to cart, commented or ordered.
-- "Paid" = an order past awaiting_payment that wasn't cancelled.
create or replace function public.analytics_funnel(p_from timestamptz, p_to timestamptz)
returns table (signed_up bigint, verified bigint, logged_in bigint, viewed_listing bigint, engaged bigint, ordered bigint, paid bigint)
language sql stable security definer set search_path = public
as $$
  with u as (
    select au.id, au.email_confirmed_at
    from auth.users au
    left join profiles p on p.id = au.id
    where au.created_at >= p_from and au.created_at < p_to and coalesce(p.role, 'buyer') <> 'admin'
  )
  select
    count(*),
    count(*) filter (where email_confirmed_at is not null),
    count(*) filter (where exists (select 1 from user_logins l where l.user_id = u.id)
                        or exists (select 1 from user_page_views v where v.user_id = u.id)),
    count(*) filter (where exists (select 1 from listing_views lv where lv.viewer_id = u.id)
                        or exists (select 1 from user_page_views v where v.user_id = u.id and v.path like '/listing/%')),
    count(*) filter (where exists (select 1 from messages m where m.sender_id = u.id)
                        or exists (select 1 from listings li where li.seller_id = u.id)
                        or exists (select 1 from wishlists w where w.user_id = u.id)
                        or exists (select 1 from cart_items c where c.user_id = u.id)
                        or exists (select 1 from comments co where co.author_id = u.id)
                        or exists (select 1 from orders o where o.buyer_id = u.id)),
    count(*) filter (where exists (select 1 from orders o where o.buyer_id = u.id)),
    count(*) filter (where exists (select 1 from orders o where o.buyer_id = u.id and o.status not in ('awaiting_payment', 'cancelled')))
  from u;
$$;

-- Users who haven't been active for p_days (verified accounts only).
create or replace function public.analytics_inactive(p_days int)
returns table (user_id uuid, email text, full_name text, role text, created_at timestamptz, last_active timestamptz, last_emailed timestamptz)
language sql stable security definer set search_path = public
as $$
  with last_act as (
    select au.id,
           greatest(au.last_sign_in_at,
                    (select max(created_at) from user_logins l where l.user_id = au.id),
                    (select max(last_seen_at) from user_page_views v where v.user_id = au.id)) last_active
    from auth.users au
    where au.email_confirmed_at is not null
  )
  select au.id, au.email::text, p.full_name, coalesce(p.role, 'buyer'), au.created_at, la.last_active,
         (select max(sent_at) from user_winback_emails w where w.user_id = au.id)
  from auth.users au
  join last_act la on la.id = au.id
  left join profiles p on p.id = au.id
  where coalesce(p.role, 'buyer') <> 'admin'
    and coalesce(p.is_active, true)
    and coalesce(la.last_active, au.created_at) < now() - make_interval(days => p_days)
  order by la.last_active desc nulls last;
$$;

-- Returning vs new among users active in the range.
create or replace function public.analytics_returning(p_from timestamptz, p_to timestamptz)
returns table (active bigint, new_users bigint, returning_users bigint, multi_day bigint)
language sql stable security definer set search_path = public
as $$
  with a as (
    select user_id, (created_at at time zone 'Asia/Dhaka')::date d from user_logins where created_at >= p_from and created_at < p_to
    union
    select user_id, (started_at at time zone 'Asia/Dhaka')::date from user_page_views where started_at >= p_from and started_at < p_to
  ),
  per as (
    select a.user_id, count(distinct d) days, max(au.created_at) created_at
    from a join auth.users au on au.id = a.user_id
    left join profiles p on p.id = a.user_id
    where coalesce(p.role, 'buyer') <> 'admin'
    group by a.user_id
  )
  select count(*),
         count(*) filter (where created_at >= p_from),
         count(*) filter (where created_at < p_from),
         count(*) filter (where days >= 2)
  from per;
$$;

-- Devices and browsers by visit.
create or replace function public.analytics_devices(p_from timestamptz, p_to timestamptz)
returns table (device text, browser text, in_app text, visits bigint, users bigint)
language sql stable security definer set search_path = public
as $$
  select coalesce(device, 'unknown'), coalesce(browser, 'unknown'), coalesce(in_app, ''),
         count(distinct visit_id), count(distinct user_id)
  from user_page_views
  where started_at >= p_from and started_at < p_to and device is not null
    and user_id not in (select id from profiles where role = 'admin')
  group by 1, 2, 3;
$$;

-- Where visits came from (first page of each visit), and where new
-- accounts came from.
create or replace function public.analytics_sources(p_from timestamptz, p_to timestamptz)
returns table (kind text, source text, n bigint)
language sql stable security definer set search_path = public
as $$
  select 'visits', source, count(distinct visit_id)
  from user_page_views
  where started_at >= p_from and started_at < p_to and source is not null
    and user_id not in (select id from profiles where role = 'admin')
  group by 2
  union all
  select 'signups', coalesce(a.source, 'Not recorded'), count(*)
  from auth.users au
  left join user_acquisition a on a.user_id = au.id
  left join profiles p on p.id = au.id
  where au.created_at >= p_from and au.created_at < p_to and coalesce(p.role, 'buyer') <> 'admin'
  group by 2;
$$;

do $$
declare f text;
begin
  foreach f in array array[
    'analytics_heatmap(timestamptz, timestamptz)',
    'analytics_funnel(timestamptz, timestamptz)',
    'analytics_inactive(int)',
    'analytics_returning(timestamptz, timestamptz)',
    'analytics_devices(timestamptz, timestamptz)',
    'analytics_sources(timestamptz, timestamptz)'
  ] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;

-- Daily summary email at 08:05 Bangladesh time (02:05 UTC).
select cron.schedule(
  'durqo-analytics-daily-summary',
  '5 2 * * *',
  $$select net.http_post(
      url := 'https://www.durqo.com/api/hooks/daily-summary',
      body := '{}'::jsonb,
      headers := '{"Content-Type": "application/json"}'::jsonb,
      timeout_milliseconds := 30000
    );$$
);
