-- 125 (28 Dec 2026, owner: "form er vitorei rakha"): sellers can connect
-- Google Analytics, connect an income source, upload ownership documents or
-- ask for a live call while still filling in the Add New Business form.
-- Those need a listing id, so the form quietly saves a private draft first.
-- is_form_draft marks it: never shown to admins, buyers or in seller lists,
-- and cleared when the seller presses Create Business.
--
-- Also: Proof of Revenue images can now be tied to the month they prove
-- (owner: "proti month er income image/document upload"). month is optional;
-- older images keep working unchanged.
--
-- Additive only: two new nullable/defaulted columns. No data changes.

alter table public.listings add column if not exists is_form_draft boolean not null default false;
create index if not exists listings_form_draft_seller_idx on public.listings (seller_id) where is_form_draft;

alter table public.listing_images add column if not exists month date;

-- Rollback: alter table public.listings drop column is_form_draft;
--           alter table public.listing_images drop column month;
