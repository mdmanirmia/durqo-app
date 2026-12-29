-- 135 (28 Dec 2026, owner: "business passport all time public hobe seller
-- eita only me korte parbena. only admin chaile hide korte parbe"):
-- every Business Passport is public. Sellers no longer choose who can see it;
-- only a Durqo admin can hide one ('private' now means "hidden by Durqo").
-- No row still means public.
update public.listing_passports set visibility = 'public', updated_at = now() where visibility <> 'public';
alter table public.listing_passports alter column visibility set default 'public';
alter table public.listing_passports add column if not exists hidden_by uuid references public.profiles(id) on delete set null;
alter table public.listing_passports add column if not exists hidden_reason text;
-- Rollback: alter table public.listing_passports alter column visibility set default 'private';
-- (the earlier seller choices are not restored).
