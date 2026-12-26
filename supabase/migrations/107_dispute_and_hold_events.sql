-- 107: Step 10 (26 Dec 2026). Record disputes and payout holds in
-- durqo_events, so every admin decision has a dated record. Recording only:
-- the triggers never block the original write (record_event swallows errors).

create or replace function public.events_transfer_issues() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    perform public.record_event('dispute_opened', new.reporter_id, null, null, null,
      jsonb_build_object('issue', new.id, 'room', new.room_id, 'category', new.category));
  else
    if new.seller_response is not null and old.seller_response is null then
      perform public.record_event('dispute_answered', null, null, null, null, jsonb_build_object('issue', new.id, 'room', new.room_id));
    end if;
    if new.status = 'resolved' and old.status is distinct from 'resolved' then
      perform public.record_event('dispute_resolved', new.resolved_by, null, null, null,
        jsonb_build_object('issue', new.id, 'room', new.room_id, 'resolution_type', new.resolution_type));
    end if;
  end if;
  return null;
end $$;
drop trigger if exists events_transfer_issues on public.asset_transfer_issues;
create trigger events_transfer_issues after insert or update on public.asset_transfer_issues
  for each row execute function public.events_transfer_issues();

create or replace function public.events_payout_hold() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.payout_hold_reason is not null and old.payout_hold_reason is null then
    perform public.record_event('payout_hold_set', null, new.listing_id, new.id, new.amount, jsonb_build_object('reason', new.payout_hold_reason));
  elsif new.payout_hold_reason is null and old.payout_hold_reason is not null then
    perform public.record_event('payout_hold_released', null, new.listing_id, new.id, new.amount, jsonb_build_object('reason', old.payout_hold_reason));
  end if;
  return null;
end $$;
drop trigger if exists events_payout_hold on public.orders;
create trigger events_payout_hold after update of payout_hold_reason on public.orders
  for each row execute function public.events_payout_hold();

revoke all on function public.events_transfer_issues() from public, anon, authenticated;
revoke all on function public.events_payout_hold() from public, anon, authenticated;

-- Rollback:
--   drop trigger if exists events_transfer_issues on public.asset_transfer_issues;
--   drop trigger if exists events_payout_hold on public.orders;
--   drop function if exists public.events_transfer_issues(); drop function if exists public.events_payout_hold();
