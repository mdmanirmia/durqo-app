-- ROLLBACK for 094: restores the users' update policy and column rights on orders as before.
create policy orders_update_involved on public.orders for update using ((auth.uid() = buyer_id) or (auth.uid() = seller_id));
grant update (escrow_transaction_id, sslcommerz_bdt_amount, sslcommerz_rate, sslcommerz_tran_id, stripe_checkout_session_id) on public.orders to authenticated;
