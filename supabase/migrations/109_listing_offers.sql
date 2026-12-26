-- 109: Step 12 (26 Dec 2026). Offers and price talks.
-- A buyer offers a price; the seller accepts, counters or declines; the
-- buyer can counter back or withdraw. Each proposal expires after 72 hours.
-- An accepted offer gives the buyer 7 days to pay at that price. Owner
-- decision: both sides' ID must be verified when an offer is accepted
-- (checked in the server code before Accept and before checkout).
--
-- Additive and safe for the live site: a new table, a nullable
-- orders.offer_id, and the order-insert guard keeps its exact old rule for
-- every order without an offer (the live site never sets offer_id).

create table if not exists public.listing_offers (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings(id) on delete cascade,
  buyer_id uuid not null references public.profiles(id) on delete cascade,
  seller_id uuid not null references public.profiles(id) on delete cascade,
  amount numeric(12,2) not null check (amount > 0),
  asking_price numeric(12,2) not null,
  proposed_by text not null check (proposed_by in ('buyer', 'seller')),
  status text not null default 'open'
    check (status in ('open', 'accepted', 'declined', 'withdrawn', 'expired', 'purchased', 'closed')),
  message text check (char_length(message) <= 1000),
  expires_at timestamptz not null,
  accepted_at timestamptz,
  pay_by timestamptz,
  history jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (buyer_id <> seller_id)
);
create unique index if not exists listing_offers_one_active
  on public.listing_offers (listing_id, buyer_id) where status in ('open', 'accepted');
create index if not exists listing_offers_seller on public.listing_offers (seller_id, status);
create index if not exists listing_offers_buyer on public.listing_offers (buyer_id, status);

alter table public.listing_offers enable row level security;
drop policy if exists listing_offers_select_involved on public.listing_offers;
create policy listing_offers_select_involved on public.listing_offers
  for select to authenticated using (auth.uid() = buyer_id or auth.uid() = seller_id);
-- Reads only for the two people involved; every write goes through the
-- server (service_role), which checks the rules.
grant select on public.listing_offers to authenticated;
grant select, insert, update, delete on public.listing_offers to service_role;

alter table public.orders add column if not exists offer_id uuid references public.listing_offers(id);

-- Order guard: unchanged, except an order may use an accepted, unexpired
-- offer's price when it names that offer.
create or replace function public.guard_user_order_insert()
returns trigger language plpgsql security definer set search_path to 'public' as $function$
declare v_listing public.listings; v_offer public.listing_offers;
begin
  if coalesce(auth.role(), '') <> 'authenticated' then
    return new;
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
  if new.offer_id is not null then
    select * into v_offer from public.listing_offers where id = new.offer_id;
    if v_offer.id is null or v_offer.buyer_id <> new.buyer_id or v_offer.listing_id <> new.listing_id
       or v_offer.status <> 'accepted' or v_offer.pay_by is null or v_offer.pay_by < now()
       or new.amount is distinct from v_offer.amount then
      raise exception 'This offer can''t be used for checkout.';
    end if;
  elsif new.amount is distinct from coalesce(v_listing.discounted_price, v_listing.price) then
    raise exception 'Order amount does not match the listing price.';
  end if;
  if new.completed_at is not null or new.withdrawal_id is not null
     or new.stripe_payment_intent_id is not null or new.sslcommerz_val_id is not null
     or new.escrow_transaction_id is not null or new.payout_hold_reason is not null then
    raise exception 'Payment fields are set by the server only.';
  end if;
  return new;
end;
$function$;

-- When an offer's order is paid: that offer is "purchased" and every other
-- open or accepted offer on the listing is closed.
create or replace function public.orders_close_offers()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status in ('in_durqo', 'in_escrow', 'completed') and old.status is distinct from new.status then
    if new.offer_id is not null then
      update public.listing_offers set status = 'purchased', updated_at = now() where id = new.offer_id and status = 'accepted';
    end if;
    update public.listing_offers set status = 'closed', updated_at = now()
     where listing_id = new.listing_id and status in ('open', 'accepted') and id is distinct from new.offer_id;
  end if;
  return null;
end $$;
drop trigger if exists orders_close_offers on public.orders;
create trigger orders_close_offers after update of status on public.orders
  for each row execute function public.orders_close_offers();

-- Record every offer step in durqo_events (recording only).
create or replace function public.events_listing_offers()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    perform public.record_event('offer_made', new.buyer_id, new.listing_id, null, new.amount, jsonb_build_object('offer', new.id, 'asking', new.asking_price));
  elsif new.status is distinct from old.status then
    perform public.record_event('offer_' || new.status, null, new.listing_id, null, new.amount, jsonb_build_object('offer', new.id));
  elsif new.amount is distinct from old.amount then
    perform public.record_event('offer_countered', null, new.listing_id, null, new.amount, jsonb_build_object('offer', new.id, 'by', new.proposed_by));
  end if;
  return null;
end $$;
drop trigger if exists events_listing_offers on public.listing_offers;
create trigger events_listing_offers after insert or update on public.listing_offers
  for each row execute function public.events_listing_offers();

revoke all on function public.orders_close_offers() from public, anon, authenticated;
revoke all on function public.events_listing_offers() from public, anon, authenticated;

-- Rollback:
--   drop trigger if exists orders_close_offers on public.orders; drop function if exists public.orders_close_offers();
--   drop trigger if exists events_listing_offers on public.listing_offers; drop function if exists public.events_listing_offers();
--   (restore guard_user_order_insert from before this migration: same body without the offer branch)
--   alter table public.orders drop column if exists offer_id; drop table if exists public.listing_offers;
