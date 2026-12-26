# Durqo versions (owner naming, 26 Dec 2026)

| Name | What it is | Where |
|---|---|---|
| **Durqo 1.0** | The version live on durqo.com on 26 Dec 2026 (after Pay Later was removed). | `main` at commit **f116fff** (production deployment of 26 Dec 2026, 19:50 UTC). |
| **Durqo 2.0** | Everything built from the Final Development Plan (Steps 1 to 22). Collects on the development site until the owner says "live koro". | Branch `develop`, preview: https://durqo-app-git-develop-monirs-projects-ec65089b.vercel.app |

## Going back to Durqo 1.0
- **Code:** put production back on commit f116fff (Vercel: promote that deployment again, or reset `main` to it on the owner's request). Nothing on `develop` is lost.
- **Database:** Durqo 2.0's database changes (migrations 096 to 104) are additive and already run alongside Durqo 1.0, so 1.0 keeps working with them. Each migration file ends with its own rollback lines if a change must be undone. Never delete data without the owner's approval.
- Migration 098 (private income-proof files) is applied only on Durqo 2.0's release day. Going back to 1.0 after that means making the bucket public again (098's rollback), because 1.0 shows proof images by public link.

## Durqo 1.0 updates
- 26 Dec 2026: "Proof of Income" renamed "Proof of Revenue" across the site (branch fix/revenue-wording-1.0, waiting for the owner's OK to go live). Also merged into Durqo 2.0.

## Durqo 2.0 changes so far (develop)
- Step 1: three Sold statuses, private income files, cancel reasons, honest wording (Escrow hidden, "online business"), email consent (CASL).
- Step 2: automatic tests that block a failing build.
- Step 3: verification panel and badge; connections, Loom recordings, live calls and screenshot checks; admin can ask for stronger proof; badge without seller ID (ID before payout, NDAs, agreements).
- Step 4: earning businesses first (labels, order, filter, pre-revenue section).
- Step 5: every business event recorded (durqo_events).
