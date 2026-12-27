-- Step 21 (Dec 26, 2026): Business Passport (full).
-- The chain of owners of a business on Durqo. Owner 1 is the seller who
-- listed it; each sale completed on Durqo adds the buyer as the next owner.
-- No names are kept here: the Passport shows "Owner 1", "Owner 2".
create table if not exists public.passport_owners (
  listing_id uuid not null references public.listings(id) on delete cascade,
  owner_no int not null check (owner_no >= 1),
  user_id uuid not null references auth.users(id) on delete cascade,
  since timestamptz not null,
  until timestamptz,
  via text not null check (via in ('listed', 'bought_on_durqo')),
  order_id uuid unique references public.orders(id) on delete set null,
  primary key (listing_id, owner_no)
);
create index if not exists passport_owners_user on public.passport_owners (user_id);

create or replace function public.record_passport_owner_change() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  l record;
  last_no int;
begin
  if new.status <> 'completed' or old.status = 'completed' or new.buyer_id is null or new.buyer_id = new.seller_id then
    return new;
  end if;
  if exists (select 1 from passport_owners where order_id = new.id) then
    return new;
  end if;
  select id, seller_id, created_at into l from listings where id = new.listing_id;
  if l.id is null then return new; end if;
  if not exists (select 1 from passport_owners where listing_id = l.id) then
    insert into passport_owners (listing_id, owner_no, user_id, since, via) values (l.id, 1, l.seller_id, l.created_at, 'listed');
  end if;
  select max(owner_no) into last_no from passport_owners where listing_id = l.id;
  update passport_owners set until = coalesce(new.completed_at, now()) where listing_id = l.id and owner_no = last_no and until is null;
  insert into passport_owners (listing_id, owner_no, user_id, since, via, order_id)
  values (l.id, last_no + 1, new.buyer_id, coalesce(new.completed_at, now()), 'bought_on_durqo', new.id);
  return new;
end $$;
revoke all on function public.record_passport_owner_change() from public, anon, authenticated;

drop trigger if exists orders_record_passport_owner on public.orders;
create trigger orders_record_passport_owner
  after update of status on public.orders
  for each row execute function public.record_passport_owner_change();

-- A connected income source can be ended (at a sale, the old owner's keys are removed).
alter table public.listing_income_connections drop constraint if exists listing_income_connections_status_check;
alter table public.listing_income_connections add constraint listing_income_connections_status_check check (status in ('active', 'error', 'ended'));

revoke all on public.passport_owners from anon, authenticated;
grant select, insert, update, delete on public.passport_owners to service_role;
alter table public.passport_owners enable row level security;
