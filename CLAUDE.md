@AGENTS.md

## Supabase: every new table in `public` needs explicit grants

From Oct 30, 2026, Supabase no longer auto-grants Data API access to new
tables in `public`. Any migration that creates a table (or view) must grant
access in the same migration, or supabase-js returns "permission denied":

```sql
grant select on public.<table> to anon;                                   -- only if anon should read it (RLS still applies)
grant select, insert, update, delete on public.<table> to authenticated;  -- trim to what the app needs
grant select, insert, update, delete on public.<table> to service_role;
```

Never run a blanket `grant all on all tables in schema public` to fix this:
`orders` deliberately has table-level UPDATE revoked from `authenticated`
(column allowlist, migration 034), and a blanket grant would undo it.
Existing tables keep their grants and are unaffected.

## Durqo Assistant must stay up to date

(Currently turned off: not mounted in src/app/layout.tsx since Dec 23, 2026. Keep
knowledge.ts current anyway so it can be switched back on.)

The "Ask Durqo" chat (src/components/assistant/DurqoAssistant.tsx) answers
only from Durqo's own content. Public pages are read automatically
(src/lib/assistant/site-index.ts crawls sitemap.xml plus the help pages
every 6 hours and after each deploy). Anything that is NOT on a public page
(dashboard-only features, prices, limits, flows) must be added or updated
in src/lib/assistant/knowledge.ts in the same change that ships it. When a
fee, limit, payout time or price changes, update the matching entry too.
New public help pages that aren't in sitemap.ts go in EXTRA_ROUTES.
