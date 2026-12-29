-- 129 (28 Dec 2026, owner: "jei gulor GA/Search console ache oi gulor o
-- kintu traffic ache"): Search Console clicks and impressions (and GA new
-- users, and the numbers a GA connection reads) count as traffic too. A
-- live listing with only Search Console data (e.g. Delta executor:
-- 103,000 clicks) was missed by 128. Same rule, more sources.
create or replace function public.listing_reports_traffic(p_listing uuid)
returns boolean language sql stable set search_path = public as $$
  select
    exists (select 1 from public.listing_ga_connections g where g.listing_id = p_listing)
    or exists (select 1 from public.listing_youtube_connections y where y.listing_id = p_listing)
    or exists (
      select 1 from public.listing_seo_data s
       where s.listing_id = p_listing
         and (coalesce(s.ga_total_users, 0) > 0 or coalesce(s.ga_new_users, 0) > 0 or coalesce(s.ga_total_page_views, 0) > 0
              or coalesce(s.gsc_total_clicks, 0) > 0 or coalesce(s.gsc_total_impressions, 0) > 0
              or coalesce(s.semrush_total_traffic, 0) > 0)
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

-- Rollback: re-run listing_reports_traffic from migration 128.
