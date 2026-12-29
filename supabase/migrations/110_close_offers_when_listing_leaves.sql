-- 110: Step 12 follow-up (26 Dec 2026, found in the offer test). When a
-- listing stops being live (archived, back to draft, sold outside Durqo...),
-- its open and accepted offers are closed so nobody can pay an old offer.
-- Additive; only touches listing_offers.
create or replace function public.listings_close_offers()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if old.status = 'published' and new.status is distinct from 'published' then
    update public.listing_offers set status = 'closed', updated_at = now()
     where listing_id = new.id and status in ('open', 'accepted');
  end if;
  return null;
end $$;
drop trigger if exists listings_close_offers on public.listings;
create trigger listings_close_offers after update of status on public.listings
  for each row execute function public.listings_close_offers();
revoke all on function public.listings_close_offers() from public, anon, authenticated;

-- One-off for offers on listings that already left (e.g. the 26 Dec test listing).
update public.listing_offers o set status = 'closed', updated_at = now()
  from public.listings l
 where l.id = o.listing_id and l.status <> 'published' and o.status in ('open', 'accepted');

-- Rollback: drop trigger if exists listings_close_offers on public.listings; drop function if exists public.listings_close_offers();
