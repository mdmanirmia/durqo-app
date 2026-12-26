-- 094: P0-A, part 3. Applied 26 Dec 2026 after the app version that writes payment
-- references with the server client is live (branch fix/p0-payment-matching).
-- Users could update sslcommerz_tran_id / escrow_transaction_id /
-- stripe_checkout_session_id on their own orders, which let one order be
-- pointed at another order's paid transaction.
drop policy if exists orders_update_involved on public.orders;
revoke update on public.orders from authenticated, anon;
-- Rollback: supabase/rollbacks/094_rollback.sql
