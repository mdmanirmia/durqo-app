# Durqo test environment ("Durqo 2.0 Test")

Set up 26 Dec 2026 (owner: "test environment baniye felo jeno sob kisu valo kore test korte pari").

- Test database: Supabase project **Durqo 2.0 Test** (`ckjhmulkplrpwkbidgpo`, ca-central-1, free plan).
  The live site keeps using **Durqo** (`ylspcvogyhlliecyvuym`). Nothing is ever copied from test to live.
- Test website: the develop preview, https://durqo-app-git-develop-monirs-projects-ec65089b.vercel.app
  (Vercel environment variables for **Preview, branch develop** point it at the test database).
- Going live only moves code to `main`; durqo.com keeps its own database and data.

## Safety built into the code (only when DURQO_ENV=test)
- A yellow "TEST ENVIRONMENT" bar on every page.
- Every email goes only to TEST_EMAIL_TO (else support@durqo.com), subject starts with [TEST],
  and shows who it would have gone to (src/lib/test-env.ts).
- Stripe refuses a live key (sk_live). SSLCommerz and Escrow.com always use their sandboxes.
- No Google Analytics / Tag Manager, no GA4 server events, no Meta conversions, no Google Sheet writes.
- Automatic jobs in the test database call the preview site, never durqo.com.

## Database updates
GitHub Action **Test database** (.github/workflows/test-db.yml) applies `supabase/schema.sql` and every
file in `supabase/migrations` in order, once each, recorded in `public._test_migrations`. It runs on every
push to develop that changes database files, and by hand (Actions tab, Run workflow). It refuses any
database that is not Durqo 2.0 Test. Secret needed: `TEST_DATABASE_URL` (Session pooler connection string).

New database changes: apply to the test database first (automatic on push), test, then to live at release.

## Free plan note
Supabase pauses a free project after 7 days without use. Data is kept; restore it with one click in the
Supabase dashboard.

## Vercel variables (Preview, branch develop)
| Name | Value |
|---|---|
| NEXT_PUBLIC_SUPABASE_URL | https://ckjhmulkplrpwkbidgpo.supabase.co |
| NEXT_PUBLIC_SUPABASE_ANON_KEY | test project's anon / publishable key |
| SUPABASE_SERVICE_ROLE_KEY | test project's service_role key (secret) |
| DURQO_ENV / NEXT_PUBLIC_DURQO_ENV | test |
| TEST_EMAIL_TO | the owner's inbox |
| STRIPE_SECRET_KEY / STRIPE_WEBHOOK_SECRET | Stripe **test mode** keys |
| SSLCOMMERZ_STORE_ID / SSLCOMMERZ_STORE_PASSWORD | SSLCommerz sandbox store (optional) |
| SSLCOMMERZ_IS_LIVE | false |

## Payments and Transfer Rooms in the test site (added Dec 27, 2026)

- Stripe sandbox ("Durqo") has its own webhook destination `durqo-2-test-preview`
  pointing at `https://durqo-app-git-develop-monirs-projects-ec65089b.vercel.app/api/webhooks/stripe`
  (events: checkout.session.completed, checkout.session.expired). The live webhook is untouched.
- Vercel Preview (branch `develop`) has its own `STRIPE_WEBHOOK_SECRET` (that destination's signing secret)
  and `ASSET_TRANSFER_ROOMS_ENABLED=true`, matching live.
- The develop preview domain is listed under Vercel → Deployment Protection → Exceptions, so Stripe
  (and the test database's cron calls) can reach it. Anyone with the link can open the test site; it only
  holds test data. Remove the exception to lock it again.
- Test card: 4242 4242 4242 4242, any future date, any CVC.
