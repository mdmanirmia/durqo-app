-- 104: Step 5 "Record every event" (26 Dec 2026).
-- One table for every business event: accounts, listings, leads, buyer
-- contacts, wishlists, orders (created, paid, cancelled with reason,
-- completed), sales and verification. Recorded by database triggers so
-- every path (website, admin, webhooks, cron) is covered without code in
-- each place. Page views, listing views and searches already have their
-- own tables (user_page_views, listing_views) and are not copied here.
--
-- Safety: additive only. The triggers never block the original write
-- (every insert is wrapped and only raises a warning on failure). Only the
-- server (service_role) can read the table.

create table if not exists public.durqo_events (
  id bigint generated always as identity primary key,
  event text not null,
  occurred_at timestamptz not null default now(),
  actor_id uuid,
  listing_id uuid,
  order_id uuid,
  amount numeric,
  data jsonb not null default '{}'::jsonb,
  source text not null default 'live' check (source in ('live', 'backfill'))
);
create index if not exists durqo_events_event_time_idx on public.durqo_events (event, occurred_at desc);
create index if not exists durqo_events_listing_idx on public.durqo_events (listing_id, occurred_at desc);
create index if not exists durqo_events_actor_idx on public.durqo_events (actor_id, occurred_at desc);

alter table public.durqo_events enable row level security;
revoke all on public.durqo_events from anon, authenticated;
grant select, insert, update, delete on public.durqo_events to service_role;

create or replace function public.record_event(
  p_event text, p_actor uuid, p_listing uuid, p_order uuid, p_amount numeric, p_data jsonb,
  p_at timestamptz default now(), p_source text default 'live'
) returns void language plpgsql security definer set search_path = public as $$
begin
  insert into public.durqo_events (event, occurred_at, actor_id, listing_id, order_id, amount, data, source)
  values (p_event, coalesce(p_at, now()), p_actor, p_listing, p_order, p_amount, coalesce(p_data, '{}'::jsonb), p_source);
exception when others then
  raise warning 'record_event(%): %', p_event, sqlerrm;
end $$;

-- Accounts
create or replace function public.events_profiles_ins() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.record_event('account_created', new.id, null, null, null, jsonb_build_object('role', new.role));
  return null;
end $$;
drop trigger if exists events_profiles_ins on public.profiles;
create trigger events_profiles_ins after insert on public.profiles for each row execute function public.events_profiles_ins();

-- Listings
create or replace function public.events_listings() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    perform public.record_event('listing_submitted', new.seller_id, new.id, null, coalesce(new.discounted_price, new.price),
      jsonb_build_object('category', new.category_id, 'status', new.status));
  elsif new.status is distinct from old.status then
    perform public.record_event(
      case new.status when 'published' then 'listing_published' when 'sold' then 'listing_sold' else 'listing_status_changed' end,
      null, new.id, null, coalesce(new.discounted_price, new.price),
      jsonb_build_object('from', old.status, 'to', new.status, 'sale_outcome', new.sale_outcome));
  end if;
  return null;
end $$;
drop trigger if exists events_listings on public.listings;
create trigger events_listings after insert or update of status on public.listings for each row execute function public.events_listings();

-- Orders
create or replace function public.events_orders() returns trigger
language plpgsql security definer set search_path = public as $$
declare genuine boolean;
begin
  if tg_op = 'INSERT' then
    perform public.record_event('order_created', new.buyer_id, new.listing_id, new.id, new.amount,
      jsonb_build_object('channel', new.payment_channel, 'status', new.status));
  elsif new.status is distinct from old.status then
    if new.status in ('in_durqo', 'in_escrow') and old.status not in ('in_durqo', 'in_escrow', 'completed') then
      perform public.record_event('order_paid', new.buyer_id, new.listing_id, new.id, new.amount,
        jsonb_build_object('channel', new.payment_channel));
    elsif new.status = 'completed' then
      select new.buyer_id is distinct from new.seller_id and coalesce(p.role, '') <> 'admin' into genuine
        from public.profiles p where p.id = new.buyer_id;
      perform public.record_event('order_completed', new.buyer_id, new.listing_id, new.id, new.amount,
        jsonb_build_object('channel', new.payment_channel, 'genuine_sale', coalesce(genuine, false)));
    elsif new.status = 'cancelled' then
      perform public.record_event('order_cancelled', new.buyer_id, new.listing_id, new.id, new.amount,
        jsonb_build_object('reason', new.cancel_reason, 'from', old.status));
    end if;
  end if;
  return null;
end $$;
drop trigger if exists events_orders on public.orders;
create trigger events_orders after insert or update of status on public.orders for each row execute function public.events_orders();

-- A buyer's first message to a seller about a listing (a lead)
create or replace function public.events_messages_ins() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_seller uuid;
begin
  select seller_id into v_seller from public.listings where id = new.listing_id;
  if v_seller is not null and new.sender_id <> v_seller and not exists (
    select 1 from public.messages m
     where m.listing_id = new.listing_id and m.id <> new.id
       and ((m.sender_id = new.sender_id and m.recipient_id = new.recipient_id)
         or (m.sender_id = new.recipient_id and m.recipient_id = new.sender_id))
  ) then
    perform public.record_event('buyer_contacted_seller', new.sender_id, new.listing_id, null, null, '{}'::jsonb);
  end if;
  return null;
end $$;
drop trigger if exists events_messages_ins on public.messages;
create trigger events_messages_ins after insert on public.messages for each row execute function public.events_messages_ins();

-- Wishlists and valuation leads
create or replace function public.events_wishlists_ins() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.record_event('wishlist_added', new.user_id, new.listing_id, null, null, '{}'::jsonb);
  return null;
end $$;
drop trigger if exists events_wishlists_ins on public.wishlists;
create trigger events_wishlists_ins after insert on public.wishlists for each row execute function public.events_wishlists_ins();

create or replace function public.events_valuation_ins() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.record_event('valuation_requested', new.user_id, null, null, new.monthly_revenue,
    jsonb_build_object('category', new.category_id, 'lead_id', new.id));
  return null;
end $$;
drop trigger if exists events_valuation_ins on public.valuation_leads;
create trigger events_valuation_ins after insert on public.valuation_leads for each row execute function public.events_valuation_ins();

-- Verification
create or replace function public.events_verifications() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' and new.status = 'verified' then
    perform public.record_event('check_verified', new.verified_by, new.listing_id, null, null,
      jsonb_build_object('check', new.check_type, 'method', new.method));
  elsif tg_op = 'UPDATE' and old.status = 'verified' and new.status is distinct from old.status then
    perform public.record_event('check_ended', null, new.listing_id, null, null,
      jsonb_build_object('check', new.check_type, 'status', new.status));
  end if;
  return null;
end $$;
drop trigger if exists events_verifications on public.listing_verifications;
create trigger events_verifications after insert or update of status on public.listing_verifications for each row execute function public.events_verifications();

create or replace function public.events_videos_ins() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.record_event('verification_video_sent', new.seller_id, new.listing_id, null, null, jsonb_build_object('checks', new.checks));
  return null;
end $$;
drop trigger if exists events_videos_ins on public.listing_verification_videos;
create trigger events_videos_ins after insert on public.listing_verification_videos for each row execute function public.events_videos_ins();

create or replace function public.events_proof_requests_ins() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.record_event('proof_requested', new.created_by, new.listing_id, null, null,
    jsonb_build_object('checks', new.checks, 'options', new.options));
  return null;
end $$;
drop trigger if exists events_proof_requests_ins on public.listing_verification_requests;
create trigger events_proof_requests_ins after insert on public.listing_verification_requests for each row execute function public.events_proof_requests_ins();

do $$ declare f text; begin
  foreach f in array array['record_event(text, uuid, uuid, uuid, numeric, jsonb, timestamptz, text)', 'events_profiles_ins()', 'events_listings()',
    'events_orders()', 'events_messages_ins()', 'events_wishlists_ins()', 'events_valuation_ins()', 'events_verifications()',
    'events_videos_ins()', 'events_proof_requests_ins()'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
  end loop;
end $$;

-- History that already exists, with its real dates (only events whose time
-- is known; nothing is invented). Runs once.
do $$ begin
  if not exists (select 1 from public.durqo_events where source = 'backfill') then
    insert into public.durqo_events (event, occurred_at, actor_id, data, source)
      select 'account_created', created_at, id, jsonb_build_object('role', role), 'backfill' from public.profiles where created_at is not null;
    insert into public.durqo_events (event, occurred_at, actor_id, listing_id, amount, data, source)
      select 'listing_submitted', created_at, seller_id, id, coalesce(discounted_price, price), jsonb_build_object('category', category_id), 'backfill' from public.listings;
    insert into public.durqo_events (event, occurred_at, actor_id, listing_id, order_id, amount, data, source)
      select 'order_created', created_at, buyer_id, listing_id, id, amount, jsonb_build_object('channel', payment_channel), 'backfill' from public.orders;
    insert into public.durqo_events (event, occurred_at, actor_id, listing_id, order_id, amount, data, source)
      select 'order_cancelled', cancelled_at, buyer_id, listing_id, id, amount, jsonb_build_object('reason', cancel_reason), 'backfill'
        from public.orders where status = 'cancelled' and cancelled_at is not null;
    insert into public.durqo_events (event, occurred_at, actor_id, listing_id, order_id, amount, data, source)
      select 'order_completed', o.completed_at, o.buyer_id, o.listing_id, o.id, o.amount,
             jsonb_build_object('channel', o.payment_channel, 'genuine_sale', o.buyer_id is distinct from o.seller_id and coalesce(p.role, '') <> 'admin'), 'backfill'
        from public.orders o left join public.profiles p on p.id = o.buyer_id where o.status = 'completed' and o.completed_at is not null;
    insert into public.durqo_events (event, occurred_at, actor_id, amount, data, source)
      select 'valuation_requested', created_at, user_id, monthly_revenue, jsonb_build_object('category', category_id, 'lead_id', id), 'backfill' from public.valuation_leads;
    insert into public.durqo_events (event, occurred_at, actor_id, listing_id, source)
      select 'wishlist_added', created_at, user_id, listing_id, 'backfill' from public.wishlists where created_at is not null;
    insert into public.durqo_events (event, occurred_at, actor_id, listing_id, source)
      select distinct on (m.listing_id, least(m.sender_id, m.recipient_id), greatest(m.sender_id, m.recipient_id))
             'buyer_contacted_seller', m.created_at, m.sender_id, m.listing_id, 'backfill'
        from public.messages m join public.listings l on l.id = m.listing_id
       where m.sender_id <> l.seller_id
       order by m.listing_id, least(m.sender_id, m.recipient_id), greatest(m.sender_id, m.recipient_id), m.created_at;
  end if;
end $$;

-- Rollback:
--   drop trigger if exists events_profiles_ins on public.profiles; drop trigger if exists events_listings on public.listings;
--   drop trigger if exists events_orders on public.orders; drop trigger if exists events_messages_ins on public.messages;
--   drop trigger if exists events_wishlists_ins on public.wishlists; drop trigger if exists events_valuation_ins on public.valuation_leads;
--   drop trigger if exists events_verifications on public.listing_verifications;
--   drop trigger if exists events_videos_ins on public.listing_verification_videos;
--   drop trigger if exists events_proof_requests_ins on public.listing_verification_requests;
--   drop table if exists public.durqo_events;  (and the functions above)
