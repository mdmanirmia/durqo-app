-- 097: owner decision 26 Dec 2026 ("niyom thik rekho but ei gulo sold e
-- rekho"): the three-status rule from 096 stays for every new sale, but the
-- 19 listings that were already sold before the rule keep showing "Sold"
-- with the seal. They get their own value, 'sold_legacy', which:
--   * is only given here, to listings sold before 26 Dec 2026;
--   * can never be given to any other listing later (the guard refuses it
--     unless the row already had it);
--   * is not counted as a genuine sale anywhere (sales counts come from
--     genuine completed orders only).
-- Rollback: update listings set sale_outcome = 'no_longer_available'
--   where sale_outcome = 'sold_legacy'; then restore the 096 check and guard.

alter table public.listings drop constraint if exists listings_sale_outcome_check;
alter table public.listings add constraint listings_sale_outcome_check
  check (sale_outcome in ('sold_on_durqo', 'sold_outside', 'no_longer_available', 'sold_legacy'));

create or replace function public.listings_sale_outcome_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' and coalesce(auth.role(), '') = 'authenticated' then new.sale_outcome := null; end if;
  if new.status is distinct from 'sold' then new.sale_outcome := null; return new; end if;
  if new.sale_outcome = 'sold_legacy'
     and (tg_op = 'INSERT' or old.sale_outcome is distinct from 'sold_legacy')
     and coalesce(current_setting('durqo.allow_legacy_sold', true), '') <> 'on' then
    raise exception 'Legacy Sold is only for listings sold before 26 Dec 2026.';
  end if;
  if new.sale_outcome = 'sold_on_durqo' and not public.listing_has_genuine_sale(new.id) then
    raise exception 'Sold on Durqo needs a completed Durqo order from a real buyer.';
  end if;
  if new.sale_outcome is null then
    new.sale_outcome := case when public.listing_has_genuine_sale(new.id) then 'sold_on_durqo' else 'no_longer_available' end;
  end if;
  return new;
end; $$;
revoke execute on function public.listings_sale_outcome_guard() from public, anon, authenticated;

-- A genuine completed order still upgrades a legacy listing to sold_on_durqo
-- (096's order trigger); undoing that order returns it to no_longer_available.

select set_config('durqo.allow_legacy_sold', 'on', true);
update public.listings set sale_outcome = 'sold_legacy'
where status = 'sold' and sale_outcome = 'no_longer_available' and updated_at < '2026-12-26';
