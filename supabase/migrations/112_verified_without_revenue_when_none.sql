-- 112: owner (26 Dec 2026): "many businesses have no revenue or no
-- traffic". There is nothing to check then, so the Verified badge must not
-- wait for a revenue check that can never happen.
--
-- Verified = live (or sold) + ownership checked + revenue checked ONLY when
-- the business earns: revenue_status 'revenue', or not set and the seller
-- reports income in the last 12 months. Pre-revenue, or not set with no
-- income reported: ownership is enough. 'not_disclosed' still can't be
-- Verified (revenue is hidden, so a badge would mislead). Traffic was never
-- required. No listing has the badge today, so nothing changes on the live site.
create or replace function public.listing_reports_income(p_listing uuid)
returns boolean language sql stable set search_path = public as $$
  select exists (
    select 1 from public.listing_monthly_stats m
     where m.listing_id = p_listing and coalesce(m.income, 0) > 0
       and m.month >= (date_trunc('month', now()) - interval '12 months')::date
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
      from public.listings l
     where l.id = p_listing), false);
$$;

-- Rollback: restore compute_listing_verified from migration 103.
