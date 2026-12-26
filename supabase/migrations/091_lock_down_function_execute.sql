-- 091: P0-A access control (Phase 0 audit, 26 Dec 2026).
-- Postgres grants EXECUTE on new functions to PUBLIC, so every SECURITY
-- DEFINER function here could be called with the public site key.
-- Applied to the live database on 26 Dec 2026 with owner approval.
-- Exact rollback: supabase/rollbacks/091_rollback.sql (from a rights snapshot taken just before).

-- 1) Server-only functions: only service_role (and other SECURITY DEFINER
--    functions, which run as their owner) may call them.
--    log_transfer_event let anyone write fake events into any Transfer Room.
revoke execute on function public.log_transfer_event(uuid, uuid, text, text, jsonb) from public, anon, authenticated;
revoke execute on function public.create_transfer_room_on_payment(uuid) from public, anon, authenticated;
revoke execute on function public.sweep_expired_inspections() from public, anon, authenticated;
grant execute on function public.log_transfer_event(uuid, uuid, text, text, jsonb) to service_role;
grant execute on function public.create_transfer_room_on_payment(uuid) to service_role;
grant execute on function public.sweep_expired_inspections() to service_role;

-- 2) Signed-in user actions: they check auth.uid() inside, but signed-out
--    visitors have no reason to reach them.
do $$
declare f text;
begin
  foreach f in array array[
    'assert_transfer_participant(uuid, text)',
    'cancel_withdrawal_request(uuid)',
    'confirm_listing_assets(uuid)',
    'create_withdrawal_request(text, text, numeric, text)',
    'submit_buyer_verification(uuid, text[])',
    'submit_order_review(uuid, smallint, text)',
    'transfer_amendment_decide(uuid, boolean)',
    'transfer_amendment_propose(uuid, uuid, text, text)',
    'transfer_approve(uuid)',
    'transfer_item_mark_in_progress(uuid)',
    'transfer_item_mark_received(uuid)',
    'transfer_item_submit(uuid, text)',
    'transfer_report_issue(uuid, uuid, text, text)',
    'transfer_send_message(uuid, text)'
  ] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated, service_role', f);
  end loop;
end $$;

-- 3) Fixed search_path (Supabase advisor "function_search_path_mutable").
alter function public.clear_listing_assets_confirmation() set search_path = public;
alter function public.handle_new_user() set search_path = public;
alter function public.make_seller_slug(text, uuid) set search_path = public;
alter function public.order_success_fee(numeric) set search_path = public;
alter function public.profiles_guard_self_update() set search_path = public;
alter function public.profiles_set_seller_slug() set search_path = public;

-- Left as they are on purpose: is_account_active() and
-- get_seller_review_stats() are read-only and are used inside policies,
-- triggers and public seller pages.
--
-- Rollback: grant execute on each function above back to public.
