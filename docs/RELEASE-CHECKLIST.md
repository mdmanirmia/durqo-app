# Release checklist (develop → main)

Durqo is built on the `develop` branch (preview: https://durqo-app-git-develop-monirs-projects-ec65089b.vercel.app)
and goes live only when the owner says so (Master Blueprint, release model, 26 Dec 2026).
There is one shared database, so anything below must happen **at release time, after the
code is live**, never before.

## Database steps to run at release
1. `supabase/migrations/098_listing_proofs_private.sql`: makes the listing-proofs bucket private.
   Run right after the release deploy succeeds. Check after: a listing's proof images open for a
   signed-in visitor, and an old `/object/public/listing-proofs/...` link returns an error.

## Settings to check at release
- `ESCROW_CONFIRMED`: leave unset until the Escrow.com account and contract are confirmed.
- `PAY_LATER_ENABLED`: no longer used (Pay Later removed 26 Dec 2026); can be deleted.

## After release
- Open the homepage, /buy, one listing (signed out and signed in), the seller edit page and the admin listing edit page.

## Automated tests (Step 2)
`npm run build` runs `vitest run` first, so Vercel refuses to deploy if any test fails.
Run them by hand with `npm test`. Tests live in `tests/`. Every new feature adds its own tests there.

- Existing accounts (made before the sign-up consent box): keep getting new-listing emails, with unsubscribe (owner decision 26 Dec 2026).
