-- 123 (28 Dec 2026, owner): ownership proof can also be a screenshot of the
-- account page that shows who owns or controls it (for example Facebook
-- "Page access" or YouTube "Permissions"). Additive: one more allowed type.
alter table public.listing_ownership_docs drop constraint if exists listing_ownership_docs_doc_type_check;
alter table public.listing_ownership_docs add constraint listing_ownership_docs_doc_type_check
  check (doc_type in ('domain_registration', 'hosting_invoice', 'business_registration', 'platform_account', 'trademark', 'account_screenshot', 'other'));

-- A rejected document or screenshot can ask the seller to give Durqo access.
alter table public.listing_verification_requests drop constraint if exists listing_verification_requests_options_check;
alter table public.listing_verification_requests add constraint listing_verification_requests_options_check
  check (cardinality(options) > 0 and options <@ array['connect', 'access', 'video', 'live_call']::text[]);
