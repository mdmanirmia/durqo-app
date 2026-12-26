-- 096: three Sold statuses (Master Blueprint, Step 1 / Phase 0 item P0-3,
-- approved by the owner 26 Dec 2026).
--
-- listings.status stays 'sold' for every closed listing, so nothing that
-- already locks checkout, filters the marketplace or builds the sitemap
-- changes. A new column says WHICH kind of closed it is:
--   sold_on_durqo        a genuine completed Durqo order exists (real buyer,
--                        not an admin/test account, not the seller). Only
--                        this one shows the green seal and counts as a sale.
--   sold_outside         the seller/admin reports it sold elsewhere. No seal.
--   no_longer_available  anything else (withdrawn, expired, sale not completed).
--
-- Rules enforced in the database, so no code path can bypass them:
--   * outcome is NULL unless status = 'sold'; a sold row never has NULL.
--   * 'sold_on_durqo' can only be set when a genuine completed order exists.
--   * when a genuine order completes, the listing becomes 'sold_on_durqo'.
--   * signed-in users cannot set it (they cannot update listings at all
--     since 093; inserts are forced to NULL here as well).
--
-- Rollback: drop the two triggers and the functions below, then
--   alter table public.listings drop column sale_outcome;
-- No existing column or row value is changed apart from the new column.

alter table public.listings
  add column if not exists sale_outcome text
  check (sale_outcome in ('sold_on_durqo', 'sold_outside', 'no_longer_available'));

comment on column public.listings.sale_outcome is
  'Which kind of closed listing (only when status = sold). sold_on_durqo requires a genuine completed order. See migration 096.';

create or replace function public.listing_has_genuine_sale(p_listing_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.orders o
    join public.listings l on l.id = o.listing_id
    left join public.profiles b on b.id = o.buyer_id
    where o.listing_id = p_listing_id
      and o.status = 'completed'
      and o.buyer_id is distinct from l.seller_id
      and coalesce(b.role, '') <> 'admin'
  );
$$;
revoke execute on function public.listing_has_genuine_sale(uuid) from public, anon, authenticated;

create or replace function public.listings_sale_outcome_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' and coalesce(auth.role(), '') = 'authenticated' then
    new.sale_outcome := null;
  end if;

  if new.status is distinct from 'sold' then
    new.sale_outcome := null;
    return new;
  end if;

  if new.sale_outcome = 'sold_on_durqo' and not public.listing_has_genuine_sale(new.id) then
    raise exception 'Sold on Durqo needs a completed Durqo order from a real buyer.';
  end if;

  if new.sale_outcome is null then
    new.sale_outcome := case when public.listing_has_genuine_sale(new.id)
                             then 'sold_on_durqo' else 'no_longer_available' end;
  end if;
  return new;
end;
$$;
revoke execute on function public.listings_sale_outcome_guard() from public, anon, authenticated;
drop trigger if exists listings_sale_outcome_guard on public.listings;
create trigger listings_sale_outcome_guard
  before insert or update of status, sale_outcome on public.listings
  for each row execute function public.listings_sale_outcome_guard();

create or replace function public.orders_sync_sale_outcome()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'completed' and old.status is distinct from 'completed' then
    if public.listing_has_genuine_sale(new.listing_id) then
      update public.listings set sale_outcome = 'sold_on_durqo'
      where id = new.listing_id and status = 'sold' and sale_outcome is distinct from 'sold_on_durqo';
    end if;
  elsif old.status = 'completed' and new.status is distinct from 'completed' then
    update public.listings set sale_outcome = 'no_longer_available'
    where id = new.listing_id and sale_outcome = 'sold_on_durqo'
      and not public.listing_has_genuine_sale(new.listing_id);
  end if;
  return new;
end;
$$;
revoke execute on function public.orders_sync_sale_outcome() from public, anon, authenticated;
drop trigger if exists orders_sync_sale_outcome on public.orders;
create trigger orders_sync_sale_outcome
  after update of status on public.orders
  for each row execute function public.orders_sync_sale_outcome();

-- Backfill every currently sold listing from its order records.
update public.listings
set sale_outcome = case when public.listing_has_genuine_sale(id)
                        then 'sold_on_durqo' else 'no_longer_available' end
where status = 'sold';
