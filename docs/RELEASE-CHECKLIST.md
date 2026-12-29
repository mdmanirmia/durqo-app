# Release checklist (develop → main)

Durqo is built on the `develop` branch (preview: https://durqo-app-git-develop-monirs-projects-ec65089b.vercel.app)
and goes live only when the owner says so (Master Blueprint, release model, 26 Dec 2026).
There is one shared database, so anything below must happen **at release time, after the
code is live**, never before.

## Released 29 Dec 2026 (owner)
develop merged into main at 901826b and deployed to durqo.com. Live database: 125, 127, 132, 134 run
before the deploy; 098, 124, 126, 128-131 (as one step: 129-131 only redefine listing_reports_traffic),
133, 135, 136 after. Before: no listing_verifications or listing_passports rows on live, so 124 and 135
changed no data. Checked: homepage, /buy, a listing with private proof images (signed links load),
seller dashboard and edit page, no console errors, no database errors.
`INTEGRATIONS_ENCRYPTION_KEY` set in Vercel Production only (test site keeps its fallback key).
Rollback: promote the deployment of ac0caad in Vercel (database changes are additive).
From now on: work goes to develop (test site) first and to main only on "live koro".

## Database steps to run at release
1. `supabase/migrations/098_listing_proofs_private.sql`: makes the listing-proofs bucket private.
   Run right after the release deploy succeeds. Check after: a listing's proof images open for a
   signed-in visitor, and an old `/object/public/listing-proofs/...` link returns an error.
2. `supabase/migrations/124_verification_no_expiry.sql` (owner, 28 Dec 2026): checks stop expiring,
   time-expired checks come back, reminder column added. Run right after the release deploy (the
   old live code still shows expiry dates). Check after: a listing's Verification panel shows
   "Verified on ..." and no "valid until".
3. `supabase/migrations/125_listing_form_drafts.sql` (owner, 28 Dec 2026): adds `listings.is_form_draft`
   and `listing_images.month` (both additive). Run before or right after the deploy; the new admin
   and seller lists filter on `is_form_draft`, so it must exist when the new code goes live.
4. `supabase/migrations/126_websites_badge_needs_traffic.sql`: a Website needs verified traffic for
   the Verified badge. Run right after the deploy (no live listing has the badge today).
5. `supabase/migrations/127_listing_youtube_connections.sql`: new server-only table for Connect YouTube
   (additive). Run before the deploy. In Google Cloud (same OAuth client as Google Analytics): enable
   "YouTube Data API v3" and "YouTube Analytics API", and add the three read-only YouTube scopes to the
   OAuth consent screen. Done 28 Dec 2026 in project "Durqo GA Integration" (support@durqo.com):
   both YouTube APIs enabled, the three read-only YouTube scopes saved. The app is "In production"
   but not verified by Google yet: sellers see Google's "unverified app" screen and at most 100
   people in total can connect until Google approves it (Verification Center, needs a demo video).
6. `supabase/migrations/128_badge_needs_traffic_when_it_has_traffic.sql`: any business with traffic
   needs verified traffic for the badge (Websites always). Run after 127, right after the deploy.
7. `supabase/migrations/129_traffic_includes_search_console.sql`: Search Console clicks/impressions
   and GA connection numbers count as traffic too. Run right after 128.
8. `supabase/migrations/130_traffic_without_semrush.sql`: SEMrush's estimate no longer counts as
   traffic (owner). Run right after 129.
9. `supabase/migrations/131_newsletter_subscribers_are_traffic.sql`: a newsletter's subscribers count
   as traffic. Run right after 130.
10. `supabase/migrations/132_listing_form_state.sql` (owner, 28 Dec 2026): Save Draft on Add New
   Business; adds `listings.form_state` and `listings.form_saved_at`. Additive. Run right after 131.
11. `supabase/migrations/133_seller_deletes_only_unsubmitted_drafts.sql` (owner, 28 Dec 2026): sellers can
   delete only their own unsubmitted drafts; submitted listings only by admin. Run together with the
   code deploy (the new form no longer deletes from the browser), right after 132.
12. `supabase/migrations/134_google_search_console_adsense_admob.sql` (owner, 28 Dec 2026): Search
   Console connections table, AdMob as an income source, broken-connection notice columns. Additive.
   Google Cloud: Search Console API, AdSense Management API and AdMob API enabled, and their read-only
   scopes on the consent screen, before sellers use them.
13. `supabase/migrations/135_passport_always_public.sql` (owner, 28 Dec 2026): every Business Passport
   public; only an admin can hide one. Sets existing rows to public. Run right after 134.
14. `supabase/migrations/136_lock_connected_data.sql` (owner, 28 Dec 2026): numbers read from a working
   connection are locked against direct seller writes (income months, Search Console numbers, YouTube
   channel stats). Triggers only; no data changed. Run after 135.

## Settings to check at release
- `ESCROW_CONFIRMED`: Escrow.com is ON by default (owner, 26 Dec 2026 23:37). Set it to `false` only to hide Escrow.com.
- `PAY_LATER_ENABLED`: no longer used (Pay Later removed 26 Dec 2026); can be deleted.

## After release
- Open the homepage, /buy, one listing (signed out and signed in), the seller edit page and the admin listing edit page.

## Automated tests (Step 2)
`npm run build` runs `vitest run` first, so Vercel refuses to deploy if any test fails.
Run them by hand with `npm test`. Tests live in `tests/`. Every new feature adds its own tests there.

- Existing accounts (made before the sign-up consent box): keep getting new-listing emails, with unsubscribe (owner decision 26 Dec 2026).

## Durqo 2.0 release (prepared 26 Dec 2026, waiting for the owner's "live koro")

develop is 97 commits ahead of main (250 files). Tests: 145 passing; build passes.

### Before merging
- Database: migrations 099 to 123 are already applied to the shared database (all additive).
  098, 124, 125, 126, 127, 128, 129, 130 and 131 wait for release day (see above).
- Vercel Production settings:
  - `INTEGRATIONS_ENCRYPTION_KEY`: recommended to set now (a long random value), before any
    seller connects Stripe or WooCommerce. Without it the service-role key is used. Never change
    it once connections exist, or stored keys can't be read.
  - `MEMBERSHIP_PAID_ON`: leave unset (paid plan stays switched off).
  - `ESCROW_CONFIRMED`: leave unset (Escrow.com stays available, as on the live site).
- Owner to confirm: the offer price -> checkout path has not been tested with a real payment
  (Step 2 / Step 12). Option: one small real payment right after release, then refund.

### What starts for real users when it goes live
- Emails: seller reminder for half-finished listings (Step 7), Monday summary to admin (Step 11),
  offer and counter-offer emails (Step 12), Close a Deal invites (Step 16), price-drop and sold
  emails for saved businesses (Step 19, only for changes from release day on), monthly seller
  report from 1 Jan 14:00 UTC (Step 19). All marketing emails respect consent and carry unsubscribe.
- New pages: offers, private deal room, purchase agreement, Close a Deal, proof of funds,
  Business Passport, /verify/<code>, Certificate of Transfer, admin Health/Risk/Funds/Membership.
- Valuation ranges now come from published marketplace sale data, with sources shown.
- After a sale on Durqo the old owner's Google / Stripe / WooCommerce connections are ended
  (daily sync job).

### Stays off
- Paid buyer membership (hidden; admins only). AI-ready listings and AI agents.
- Escrow.com stays available at checkout for Buy Now (owner decision); accepted offers are paid by card or BDT.

### Merge
1. `git checkout main && git merge --no-ff develop` then push; wait for the Vercel production deploy.
2. Run 098, 124, 125, 126, 127, 128, 129, 130 and 131 (above).
3. Check: homepage, /buy, a listing signed out and signed in, seller dashboard, an offer screen,
   /valuation, admin dashboard, admin Health. Watch Vercel logs for the 10-minute job for 30 minutes.

### Rollback
- Vercel: promote the previous production deployment (main at ac0caad) in one click.
- Database changes are additive, so the old site keeps working on the same database.

### Owner decisions (26 Dec 2026, 23:10 NL time)
- Go live: **wait, not yet**. Nothing goes to main until the owner says "live koro".
- Payment test: one small real payment right after going live, then refund.
- `INTEGRATIONS_ENCRYPTION_KEY`: skipped for now (fallback key is used). Decide before the first real Stripe/WooCommerce connection, because it can't be changed afterwards.
