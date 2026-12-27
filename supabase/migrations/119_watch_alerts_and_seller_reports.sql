-- Step 19 (Dec 26, 2026): reasons to come back.
-- 1. Price-drop and sold emails for people who saved a listing (wishlist).
-- 2. A monthly report email for sellers.
-- Server-only tables: the website reads and writes them with the service role.

-- Every change of a listing's shown price, or a move to "sold".
create table if not exists public.listing_price_changes (
  id bigserial primary key,
  listing_id uuid not null references public.listings(id) on delete cascade,
  old_price numeric,
  new_price numeric,
  old_status text,
  new_status text,
  changed_at timestamptz not null default now(),
  alerted_at timestamptz
);
create index if not exists listing_price_changes_pending on public.listing_price_changes (changed_at) where alerted_at is null;

create or replace function public.record_listing_price_change() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  o numeric := coalesce(old.discounted_price, old.price);
  n numeric := coalesce(new.discounted_price, new.price);
begin
  if (o is distinct from n) or (new.status = 'sold' and old.status is distinct from 'sold') then
    insert into public.listing_price_changes (listing_id, old_price, new_price, old_status, new_status)
    values (new.id, o, n, old.status, new.status);
  end if;
  return new;
end $$;
revoke all on function public.record_listing_price_change() from public, anon, authenticated;

drop trigger if exists listings_record_price_change on public.listings;
create trigger listings_record_price_change
  after update of price, discounted_price, status on public.listings
  for each row execute function public.record_listing_price_change();

-- One row per email sent to a person about a saved listing.
create table if not exists public.watch_alert_deliveries (
  user_id uuid not null references auth.users(id) on delete cascade,
  listing_id uuid not null references public.listings(id) on delete cascade,
  kind text not null check (kind in ('price_drop', 'sold')),
  sent_at timestamptz not null default now(),
  primary key (user_id, listing_id, kind, sent_at)
);
create index if not exists watch_alert_deliveries_lookup on public.watch_alert_deliveries (user_id, listing_id, kind, sent_at desc);

-- One monthly report per seller per month.
create table if not exists public.seller_report_deliveries (
  month text not null check (month ~ '^\d{4}-\d{2}$'),
  user_id uuid not null references auth.users(id) on delete cascade,
  sent_at timestamptz not null default now(),
  primary key (month, user_id)
);

-- Real numbers for each listing of the given sellers between two times.
create or replace function public.seller_report_numbers(p_seller_ids uuid[], p_from timestamptz, p_to timestamptz)
returns table (
  listing_id uuid,
  views bigint,
  views_before bigint,
  saves bigint,
  savers_total bigint,
  messages bigint,
  questions bigint,
  offers bigint
)
language sql stable security definer set search_path = public as $$
  select l.id,
    (select count(*) from listing_views v where v.listing_id = l.id and v.viewed_at >= p_from and v.viewed_at < p_to
       and v.viewer_id is distinct from l.seller_id),
    (select count(*) from listing_views v where v.listing_id = l.id and v.viewed_at >= p_from - (p_to - p_from) and v.viewed_at < p_from
       and v.viewer_id is distinct from l.seller_id),
    (select count(*) from wishlists w where w.listing_id = l.id and w.created_at >= p_from and w.created_at < p_to),
    (select count(*) from wishlists w where w.listing_id = l.id),
    (select count(*) from messages m where m.listing_id = l.id and m.recipient_id = l.seller_id and m.created_at >= p_from and m.created_at < p_to),
    (select count(*) from comments c where c.listing_id = l.id and c.author_id <> l.seller_id and c.created_at >= p_from and c.created_at < p_to),
    (select count(*) from listing_offers o where o.listing_id = l.id and o.proposed_by = 'buyer' and o.created_at >= p_from and o.created_at < p_to)
  from listings l
  where l.seller_id = any(p_seller_ids) and l.status = 'published';
$$;
revoke all on function public.seller_report_numbers(uuid[], timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function public.seller_report_numbers(uuid[], timestamptz, timestamptz) to service_role;

-- Grants (CLAUDE.md): server only.
revoke all on public.listing_price_changes, public.watch_alert_deliveries, public.seller_report_deliveries from anon, authenticated;
grant select, insert, update, delete on public.listing_price_changes, public.watch_alert_deliveries, public.seller_report_deliveries to service_role;
grant usage, select on sequence public.listing_price_changes_id_seq to service_role;
alter table public.listing_price_changes enable row level security;
alter table public.watch_alert_deliveries enable row level security;
alter table public.seller_report_deliveries enable row level security;
