-- 136: Numbers read from a working connection are locked (owner, 28 Dec 2026:
-- "connected thakle data gulo lock hoye gele valo hobe, backend e jeno seller
-- oitake update korte na pare ... eita auto updated hobe").
--
-- Only the automatic reads (service role) change them. A signed-in user writing
-- straight to the database (role "authenticated") can no longer change:
--   * Proof of Revenue months (listing_monthly_stats) while income is connected
--     (YouTube revenue, Stripe, WooCommerce, AdSense, AdMob);
--   * Search Console numbers (listing_seo_data.gsc_*) while Search Console is connected;
--   * YouTube channel stats on listings (subscribers, total_views, total_videos,
--     channel_age_years) while YouTube is connected.
-- Writes are skipped quietly (no error), so the listing form keeps working.
-- Additive and harmless: no data is changed by this migration itself. No new
-- tables, so no new grants.

create or replace function public.listing_income_connected(p_listing uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.listing_youtube_connections y
    where y.listing_id = p_listing and y.status = 'active' and y.monetary_access
      and jsonb_typeof(y.totals -> 'revenueByMonth') = 'object'
  ) or exists (
    select 1 from public.listing_income_connections c
    join public.listing_connected_income r on r.listing_id = c.listing_id and r.provider = c.provider
    where c.listing_id = p_listing and c.status = 'active' and upper(r.currency) = 'USD'
  );
$$;
revoke all on function public.listing_income_connected(uuid) from public, anon;
grant execute on function public.listing_income_connected(uuid) to authenticated, service_role;

create or replace function public.guard_connected_monthly_stats()
returns trigger language plpgsql security definer set search_path = public as $$
declare lid uuid := coalesce(new.listing_id, old.listing_id);
begin
  if coalesce(auth.role(), '') = 'authenticated' and public.listing_income_connected(lid) then
    return null; -- skip: the connected account fills these months
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
drop trigger if exists guard_connected_monthly_stats on public.listing_monthly_stats;
create trigger guard_connected_monthly_stats
  before insert or update or delete on public.listing_monthly_stats
  for each row execute function public.guard_connected_monthly_stats();

create or replace function public.guard_connected_seo_data()
returns trigger language plpgsql security definer set search_path = public as $$
declare t jsonb;
begin
  if coalesce(auth.role(), '') <> 'authenticated' then return new; end if;
  select g.totals into t from public.listing_gsc_connections g
    where g.listing_id = new.listing_id and g.status = 'active' and g.site_url is not null;
  if not found then return new; end if;
  if tg_op = 'UPDATE' then
    new.gsc_total_clicks := old.gsc_total_clicks;
    new.gsc_total_impressions := old.gsc_total_impressions;
    new.gsc_avg_ctr := old.gsc_avg_ctr;
    new.gsc_indexed_pages := old.gsc_indexed_pages;
    new.gsc_non_indexed_pages := old.gsc_non_indexed_pages;
  else
    new.gsc_total_clicks := (t ->> 'clicks')::numeric;
    new.gsc_total_impressions := (t ->> 'impressions')::numeric;
    new.gsc_avg_ctr := (t ->> 'ctr')::numeric;
    new.gsc_indexed_pages := (t -> 'indexing' ->> 'indexed')::numeric;
    new.gsc_non_indexed_pages := (t -> 'indexing' ->> 'notIndexed')::numeric;
  end if;
  return new;
end $$;
drop trigger if exists guard_connected_seo_data on public.listing_seo_data;
create trigger guard_connected_seo_data
  before insert or update on public.listing_seo_data
  for each row execute function public.guard_connected_seo_data();

create or replace function public.guard_connected_youtube_stats()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if coalesce(auth.role(), '') = 'authenticated' and exists (
    select 1 from public.listing_youtube_connections y where y.listing_id = new.id and y.status = 'active'
  ) then
    new.subscribers := old.subscribers;
    new.total_views := old.total_views;
    new.total_videos := old.total_videos;
    new.channel_age_years := old.channel_age_years;
  end if;
  return new;
end $$;
drop trigger if exists guard_connected_youtube_stats on public.listings;
create trigger guard_connected_youtube_stats
  before update of subscribers, total_views, total_videos, channel_age_years on public.listings
  for each row execute function public.guard_connected_youtube_stats();

-- Same day (owner: "jekono section er data, jekono category tei"): every number
-- a connection fills by itself is locked, in every category.
alter table public.listing_ga_connections add column if not exists ga_form_totals jsonb;

-- Google Analytics numbers in the form (listing_seo_data.ga_*) while GA is connected.
create or replace function public.guard_connected_ga_seo()
returns trigger language plpgsql security definer set search_path = public as $$
declare t jsonb;
begin
  if coalesce(auth.role(), '') <> 'authenticated' then return new; end if;
  select g.ga_form_totals into t from public.listing_ga_connections g
    where g.listing_id = new.listing_id and g.status = 'active' and g.ga_property_id is not null;
  if not found then return new; end if;
  if tg_op = 'UPDATE' then
    new.ga_total_users := old.ga_total_users;
    new.ga_new_users := old.ga_new_users;
    new.ga_total_page_views := old.ga_total_page_views;
    new.ga_avg_engagement_seconds := old.ga_avg_engagement_seconds;
  elsif t is not null then
    new.ga_total_users := (t ->> 'totalUsers')::numeric;
    new.ga_new_users := (t ->> 'newUsers')::numeric;
    new.ga_total_page_views := (t ->> 'pageViews')::numeric;
    new.ga_avg_engagement_seconds := (t ->> 'avgEngagementSeconds')::numeric;
  end if;
  return new;
end $$;
drop trigger if exists guard_connected_ga_seo on public.listing_seo_data;
create trigger guard_connected_ga_seo
  before insert or update on public.listing_seo_data
  for each row execute function public.guard_connected_ga_seo();

-- Top Performing Videos and Channel Overview while YouTube is connected.
create or replace function public.guard_connected_youtube_rows()
returns trigger language plpgsql security definer set search_path = public as $$
declare lid uuid := coalesce(new.listing_id, old.listing_id);
begin
  if coalesce(auth.role(), '') = 'authenticated' and exists (
    select 1 from public.listing_youtube_connections y where y.listing_id = lid and y.status = 'active'
  ) then
    -- The overview may be created once (the form, right after connecting);
    -- after that only the daily read changes it.
    if not (tg_table_name = 'listing_youtube_channel_overview' and tg_op = 'INSERT') then
      return null;
    end if;
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
drop trigger if exists guard_connected_youtube_rows on public.listing_top_videos;
create trigger guard_connected_youtube_rows
  before insert or update or delete on public.listing_top_videos
  for each row execute function public.guard_connected_youtube_rows();
drop trigger if exists guard_connected_youtube_rows on public.listing_youtube_channel_overview;
create trigger guard_connected_youtube_rows
  before insert or update or delete on public.listing_youtube_channel_overview
  for each row execute function public.guard_connected_youtube_rows();
