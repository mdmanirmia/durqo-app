-- 108: Step 11 (26 Dec 2026). The real fee the payment company kept on each
-- paid order, so the admin dashboard can show income and costs per sale from
-- actual numbers (never estimated). Filled by the Stripe webhook (from the
-- charge's balance transaction) and the SSLCommerz IPN (amount - store_amount).
-- Additive and nullable: older orders simply show "not recorded".
-- No grants change: orders keeps its existing grants (UPDATE for
-- authenticated stays revoked, migration 034); only the server writes these.
alter table public.orders
  add column if not exists processor_fee numeric(12,2),
  add column if not exists processor_fee_currency text,
  add column if not exists processor_fee_recorded_at timestamptz;

-- Rollback:
--   alter table public.orders drop column if exists processor_fee,
--     drop column if exists processor_fee_currency, drop column if exists processor_fee_recorded_at;
