-- 103: Verified listing no longer waits for the seller's ID (owner decision
-- 26 Dec 2026). A listing is Verified when its data is verified: live (or
-- sold), ownership checked, and either confirmed pre-revenue or income
-- checked. The seller's identity is still checked before any payout
-- (identity verification before the first withdrawal) and the buyer's money
-- is held until handover in the Transfer Room. The listing page keeps
-- showing the seller-identity line on its own.
--
-- Also: a listing whose revenue status was never set but has a current
-- income check counts as earning (no extra admin step).
--
-- No listing has the badge today and no checks are recorded (checked
-- 26 Dec 2026), so nothing changes for any live listing now. The live site's
-- code does not read listings.is_verified.

create or replace function public.compute_listing_verified(p_listing uuid)
returns boolean language sql stable set search_path = public as $$
  select coalesce((
    select l.status in ('published', 'sold')
       and (public.current_listing_check(l.id, 'ownership')).id is not null
       and (
         l.revenue_status = 'pre_revenue'
         or (coalesce(l.revenue_status, 'revenue') = 'revenue' and (public.current_listing_check(l.id, 'revenue')).id is not null)
       )
      from public.listings l
     where l.id = p_listing), false);
$$;

-- Rollback (095's version, seller ID required):
-- create or replace function public.compute_listing_verified(p_listing uuid)
-- returns boolean language sql stable set search_path = public as $$
--   select coalesce((select l.status in ('published', 'sold') and coalesce(p.is_verified or p.payout_verified, false)
--      and (public.current_listing_check(l.id, 'ownership')).id is not null
--      and (l.revenue_status = 'pre_revenue' or (l.revenue_status = 'revenue' and (public.current_listing_check(l.id, 'revenue')).id is not null))
--     from public.listings l join public.profiles p on p.id = l.seller_id where l.id = p_listing), false); $$;
