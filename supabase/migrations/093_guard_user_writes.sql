-- 093: P0-A, part 2 (26 Dec 2026). Found while building the verification
-- framework: with the public site key, a signed-in user could
--   * insert an order with status 'completed' and any amount/seller
--     (it would then show as the seller's withdrawable balance),
--   * publish their own listing or mark it GA-verified without review
--     (listings had an unrestricted "update own" policy),
--   * edit income, traffic, assets etc. of a live listing directly,
--     skipping review and the change log.
-- The app never does any of these with a user session: checkout inserts
-- awaiting_payment orders, the new-listing form inserts a pending_review
-- listing plus its child rows, and every later change goes through the
-- server (service_role). These guards keep exactly those paths.

-- Orders: a user-created order must be a fresh, unpaid order for a live
-- listing, at the listing's own price and seller.
create or replace function public.guard_user_order_insert()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_listing public.listings;
begin
  if coalesce(auth.role(), '') <> 'authenticated' then
    return new;  -- server (service_role) and migrations are not limited
  end if;
  if new.buyer_id is distinct from auth.uid() then
    raise exception 'Orders can only be created for yourself.';
  end if;
  if new.status is distinct from 'awaiting_payment' then
    raise exception 'New orders must start as awaiting_payment.';
  end if;
  select * into v_listing from public.listings where id = new.listing_id;
  if v_listing.id is null or v_listing.status <> 'published' then
    raise exception 'This listing is not available.';
  end if;
  if new.seller_id is distinct from v_listing.seller_id then
    raise exception 'Order seller does not match the listing.';
  end if;
  if new.amount is distinct from coalesce(v_listing.discounted_price, v_listing.price) then
    raise exception 'Order amount does not match the listing price.';
  end if;
  if new.completed_at is not null or new.withdrawal_id is not null
     or new.stripe_payment_intent_id is not null or new.sslcommerz_val_id is not null
     or new.escrow_transaction_id is not null or new.payout_hold_reason is not null then
    raise exception 'Payment fields are set by the server only.';
  end if;
  return new;
end;
$$;
revoke execute on function public.guard_user_order_insert() from public, anon, authenticated;
drop trigger if exists guard_user_order_insert on public.orders;
create trigger guard_user_order_insert before insert on public.orders
  for each row execute function public.guard_user_order_insert();

-- Listings: sellers create pending listings; only the server changes them.
create or replace function public.guard_user_listing_insert()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if coalesce(auth.role(), '') <> 'authenticated' then
    return new;
  end if;
  if new.status not in ('pending_review', 'draft') then
    raise exception 'New listings go to review first.';
  end if;
  new.is_verified := false;
  new.ga_verified := false;
  new.views := 0;
  new.assets_confirmed_at := null;
  return new;
end;
$$;
revoke execute on function public.guard_user_listing_insert() from public, anon, authenticated;
drop trigger if exists guard_user_listing_insert on public.listings;
create trigger guard_user_listing_insert before insert on public.listings
  for each row execute function public.guard_user_listing_insert();

drop policy if exists listings_update_own on public.listings;
drop policy if exists listings_delete_own on public.listings;
create policy listings_delete_own on public.listings for delete
  using (seller_id = auth.uid() and status in ('pending_review', 'draft'));

-- Listing detail tables: the seller may write them only while the listing
-- is still a draft or waiting for its first review.
do $$
declare t text;
begin
  foreach t in array array['listing_assets','listing_copyright_notes','listing_faqs','listing_images',
    'listing_monthly_stats','listing_seo_data','listing_social_stats','listing_top_videos',
    'listing_youtube_channel_overview'] loop
    execute format('drop policy if exists %I on public.%I', t || '_write', t);
    execute format($p$create policy %I on public.%I for all
      using (exists (select 1 from public.listings l where l.id = %I.listing_id and l.seller_id = auth.uid() and l.status in ('pending_review','draft')))
      with check (exists (select 1 from public.listings l where l.id = %I.listing_id and l.seller_id = auth.uid() and l.status in ('pending_review','draft')))$p$,
      t || '_write', t, t, t);
  end loop;
end $$;

-- Applied 26 Dec 2026 after rolled-back tests (normal checkout order ok; forged
-- completed order, wrong amount, self-publish, editing live income and
-- deleting a live listing all blocked; new-listing form flow ok; server ok).
-- Rollback: supabase/rollbacks/093_rollback.sql
