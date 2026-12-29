-- 128 (28 Dec 2026, owner: "jei sob business category er traffic thakbe
-- verification badge pawar jonno Needed thakbe, not extra"): any business
-- that has traffic (visitors, users, subscribers, followers, customers,
-- downloads ...) needs verified traffic for the Verified badge. Websites
-- always need it (126). A business with no traffic data at all still only
-- needs ownership (+ revenue when it earns). Replaces 126's rule.

create or replace function public.listing_reports_traffic(p_listing uuid)
returns boolean language sql stable set search_path = public as $$
  select
    exists (select 1 from public.listing_ga_connections g where g.listing_id = p_listing)
    or exists (select 1 from public.listing_youtube_connections y where y.listing_id = p_listing)
    or exists (
      select 1 from public.listing_seo_data s
       where s.listing_id = p_listing
         and (coalesce(s.ga_total_users, 0) > 0 or coalesce(s.ga_total_page_views, 0) > 0 or coalesce(s.semrush_total_traffic, 0) > 0)
    )
    or exists (
      select 1 from public.listing_monthly_stats m
       where m.listing_id = p_listing and (coalesce(m.ga_total_users, 0) > 0 or coalesce(m.ga_page_views, 0) > 0)
    )
    or exists (select 1 from public.listing_images i where i.listing_id = p_listing and i.kind in ('google_analytics', 'search_console'))
    or exists (
      select 1 from public.listings l
       where l.id = p_listing
         and (coalesce(l.monthly_views, 0) > 0 or coalesce(l.monthly_visitors, 0) > 0 or coalesce(l.subscribers, 0) > 0
              or coalesce(l.total_views, 0) > 0 or coalesce(l.followers, 0) > 0 or coalesce(l.active_subscribers, 0) > 0
              or coalesce(l.total_downloads, 0) > 0 or coalesce(l.active_clients, 0) > 0)
    );
$$;

create or replace function public.compute_listing_verified(p_listing uuid)
returns boolean language sql stable set search_path = public as $$
  select coalesce((
    select l.status in ('published', 'sold')
       and (public.current_listing_check(l.id, 'ownership')).id is not null
       and (
         l.revenue_status = 'pre_revenue'
         or (l.revenue_status is null and not public.listing_reports_income(l.id))
         or (
           (l.revenue_status = 'revenue' or (l.revenue_status is null and public.listing_reports_income(l.id)))
           and (public.current_listing_check(l.id, 'revenue')).id is not null
         )
       )
       and (
         (l.category_id <> 'websites' and not public.listing_reports_traffic(l.id))
         or l.ga_verified
         or (public.current_listing_check(l.id, 'traffic')).id is not null
       )
      from public.listings l
     where l.id = p_listing), false);
$$;

-- Rollback: restore compute_listing_verified from migration 126 and
-- drop function public.listing_reports_traffic(uuid).
