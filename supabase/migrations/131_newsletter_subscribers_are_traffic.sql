-- 131 (28 Dec 2026, owner: "Newsletter business er subscriber kintu
-- traffic"): a newsletter's subscribers are its traffic. The form takes them
-- as Social Media Accounts rows (listing_social_stats) and the listing shows
-- their total as Subscribers, so those rows now count for newsletters.
create or replace function public.listing_reports_traffic(p_listing uuid)
returns boolean language sql stable set search_path = public as $$
  select
    exists (select 1 from public.listing_ga_connections g where g.listing_id = p_listing)
    or exists (select 1 from public.listing_youtube_connections y where y.listing_id = p_listing)
    -- Newsletters: the subscriber counts the seller lists (Social Media Accounts
    -- rows on the form, shown as Subscribers on the listing).
    or exists (
      select 1 from public.listing_social_stats ss join public.listings ln on ln.id = ss.listing_id
       where ss.listing_id = p_listing and ln.category_id = 'newsletters' and coalesce(ss.followers, 0) > 0
    )
    or exists (
      select 1 from public.listing_seo_data s
       where s.listing_id = p_listing
         and (coalesce(s.ga_total_users, 0) > 0 or coalesce(s.ga_new_users, 0) > 0 or coalesce(s.ga_total_page_views, 0) > 0
              or coalesce(s.gsc_total_clicks, 0) > 0 or coalesce(s.gsc_total_impressions, 0) > 0)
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

-- Rollback: re-run listing_reports_traffic from migration 130.
