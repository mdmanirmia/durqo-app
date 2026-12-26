-- ROLLBACK for 093: restores the policies exactly as they were before and removes the guards.
drop trigger if exists guard_user_order_insert on public.orders;
drop function if exists public.guard_user_order_insert();
drop trigger if exists guard_user_listing_insert on public.listings;
drop function if exists public.guard_user_listing_insert();
drop policy if exists listings_delete_own on public.listings;
create policy listings_update_own on public.listings for update using (seller_id = auth.uid());
create policy listings_delete_own on public.listings for delete using (seller_id = auth.uid());
do $$
declare t text;
begin
  foreach t in array array['listing_assets','listing_copyright_notes','listing_faqs','listing_images',
    'listing_monthly_stats','listing_seo_data','listing_social_stats','listing_top_videos',
    'listing_youtube_channel_overview'] loop
    execute format('drop policy if exists %I on public.%I', t || '_write', t);
    execute format('create policy %I on public.%I for all using (exists (select 1 from public.listings l where l.id = %I.listing_id and l.seller_id = auth.uid()))', t || '_write', t, t);
  end loop;
end $$;
