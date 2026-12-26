-- 092: per-order payout hold (P0-C, 26 Dec 2026, owner instruction).
-- An order with payout_hold_reason set cannot be withdrawn and does not show
-- as available balance, whatever its status becomes, until an admin clears it.
-- First use: SoccerQuizX order d5dcead3 (cancelled, buyer reported "not
-- received", admin note says buyer gets a full refund, room says payout_eligible).

alter table public.orders
  add column if not exists payout_hold_reason text,
  add column if not exists payout_hold_at timestamptz;

comment on column public.orders.payout_hold_reason is
  'When set, this order''s money cannot be withdrawn by the seller. Cleared only by an admin.';

-- Block at the source: no withdrawal can claim a held order.
create or replace function public.block_held_order_withdrawal()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if exists (select 1 from public.orders o where o.id = new.order_id and o.payout_hold_reason is not null) then
    raise exception 'This order is on payout hold and cannot be withdrawn.';
  end if;
  return new;
end;
$$;
revoke execute on function public.block_held_order_withdrawal() from public, anon, authenticated;

drop trigger if exists block_held_order_withdrawal on public.withdrawal_request_orders;
create trigger block_held_order_withdrawal
  before insert on public.withdrawal_request_orders
  for each row execute function public.block_held_order_withdrawal();

-- Earnings page: held orders are not shown as available balance.
create or replace view public.order_remaining_balances with (security_invoker = true) as
 SELECT o.id AS order_id,
    o.seller_id,
    o.created_at,
    o.payment_channel,
    o.amount AS gross_amount,
    order_success_fee(o.amount) AS fee_amount,
    (o.amount - order_success_fee(o.amount)) AS net_amount,
    COALESCE(c.gross, (0)::numeric) AS claimed_gross,
    COALESCE(c.fee, (0)::numeric) AS claimed_fee,
    COALESCE(c.net, (0)::numeric) AS claimed_net,
    (o.amount - COALESCE(c.gross, (0)::numeric)) AS remaining_gross,
    (order_success_fee(o.amount) - COALESCE(c.fee, (0)::numeric)) AS remaining_fee,
    ((o.amount - order_success_fee(o.amount)) - COALESCE(c.net, (0)::numeric)) AS remaining_net
   FROM (orders o
     LEFT JOIN LATERAL ( SELECT sum(wro.gross_amount) AS gross,
            sum(wro.fee_amount) AS fee,
            sum(wro.net_amount) AS net
           FROM (withdrawal_request_orders wro
             JOIN withdrawal_requests wr ON ((wr.id = wro.withdrawal_id)))
          WHERE ((wro.order_id = o.id) AND (wr.status <> 'rejected'::text) AND (wr.status <> 'cancelled'::text))) c ON (true))
  WHERE ((o.status = 'completed'::text) AND (o.payment_channel <> 'escrow_com'::text) AND (o.payout_hold_reason IS NULL));

update public.orders
   set payout_hold_reason = 'Owner hold 26 Dec 2026: cancelled order, buyer reported not received, refund status unconfirmed. Do not release without owner approval.',
       payout_hold_at = now()
 where id = 'd5dcead3-ff5c-4bfd-ad04-67154697c341';

-- Rollback: drop trigger block_held_order_withdrawal; drop function
-- block_held_order_withdrawal(); restore the view without the last condition;
-- the two columns can stay (unused) or be dropped.
