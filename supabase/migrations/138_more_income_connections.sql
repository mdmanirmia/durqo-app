-- 138: more income connections (1 Jan 2027).
-- Owner: "sob guloi banano akta akta kore" - Paddle, Lemon Squeezy, Gumroad
-- and Envato join Stripe, WooCommerce, AdSense and AdMob. Each is one pasted
-- key, stored encrypted like the others (credentials_enc). No new table, so
-- no grants are needed.
-- Rollback: restore the provider check from 134 after deleting rows with the
-- new providers.
alter table public.listing_income_connections drop constraint if exists listing_income_connections_provider_check;
alter table public.listing_income_connections
  add constraint listing_income_connections_provider_check
  check (provider in ('stripe', 'woocommerce', 'adsense', 'admob', 'paddle', 'lemonsqueezy', 'gumroad', 'envato'));
