-- 126 (28 Dec 2026, owner: "Website e Traffic o toh mandatory"): a Website
-- listing gets the Verified badge only when traffic is verified too.
-- Every other category is unchanged (ownership + revenue when it earns).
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
         l.category_id <> 'websites'
         or l.ga_verified
         or (public.current_listing_check(l.id, 'traffic')).id is not null
       )
      from public.listings l
     where l.id = p_listing), false);
$$;

-- Rollback: restore compute_listing_verified from migration 112.
