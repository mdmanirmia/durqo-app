-- 28 Dec 2026 (owner): "draft gulo seller chaile delete kore dite parbe but
-- submitted er por delete korte parbena only admin chara".
-- A seller may delete only their own saved Add New Business draft (never
-- submitted). Once a listing is submitted (In Review, Live, Sold, Archived, or
-- sent back to draft by Durqo) only an admin can delete it. Admin tools use the
-- service role and are not affected. The form's own clean-up after a failed
-- submit now runs on the server (rollbackNewListing), so it needs no policy.
drop policy if exists listings_delete_own on public.listings;
create policy listings_delete_own on public.listings
  for delete
  using (seller_id = auth.uid() and status = 'draft' and is_form_draft = true);
