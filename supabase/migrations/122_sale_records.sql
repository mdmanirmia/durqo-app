-- Step 22 (Dec 26, 2026): valuations from real Durqo sales.
-- One row per sale completed on Durqo: the category, the price paid and
-- the business's income at the time. The website fills the income figures
-- shortly after the sale (same 12-month average as the listing page).
-- An admin can exclude a sale (for example a test) with a reason.
create table if not exists public.sale_records (
  order_id uuid primary key references public.orders(id) on delete cascade,
  listing_id uuid references public.listings(id) on delete set null,
  category_id text not null,
  price_usd numeric not null check (price_usd > 0),
  completed_at timestamptz not null,
  monthly_revenue numeric,
  monthly_profit numeric,
  age_years numeric,
  facts_filled_at timestamptz,
  excluded boolean not null default false,
  excluded_reason text,
  created_at timestamptz not null default now()
);
create index if not exists sale_records_category on public.sale_records (category_id, completed_at desc) where not excluded;

create or replace function public.record_sale() returns trigger
language plpgsql security definer set search_path = public as $$
declare cat text;
begin
  if new.status <> 'completed' or old.status = 'completed' or new.buyer_id is null or new.buyer_id = new.seller_id
     or coalesce(new.amount, 0) <= 0 then
    return new;
  end if;
  select category_id into cat from listings where id = new.listing_id;
  if cat is null then return new; end if;
  insert into sale_records (order_id, listing_id, category_id, price_usd, completed_at)
  values (new.id, new.listing_id, cat, new.amount, coalesce(new.completed_at, now()))
  on conflict (order_id) do nothing;
  return new;
end $$;
revoke all on function public.record_sale() from public, anon, authenticated;

drop trigger if exists orders_record_sale on public.orders;
create trigger orders_record_sale
  after update of status on public.orders
  for each row execute function public.record_sale();

revoke all on public.sale_records from anon, authenticated;
grant select, insert, update, delete on public.sale_records to service_role;
alter table public.sale_records enable row level security;
