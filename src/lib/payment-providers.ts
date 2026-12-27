// Master Blueprint (26 Dec 2026), Step 1 / Phase 0 item P0-4: a payment
// provider is only offered when its live account and contract are confirmed.
// Escrow.com's code is built but not confirmed, so it is hidden at checkout
// and its init route refuses new transactions until ESCROW_CONFIRMED=true is
// set in the deploy environment (owner action, after confirmation).
// Existing Escrow.com orders, the webhook and admin tools keep working.
//
// 26 Dec 2026, 23:37 (owner): "nah ami lukate chaina" — Escrow.com stays
// available in Durqo 2.0, as on the live site. It is on by default; set
// ESCROW_CONFIRMED=false to hide it again. Accepted offers are still paid
// by card or BDT only (the Escrow.com flow uses the listing price).
export function escrowConfirmed(): boolean {
  return process.env.ESCROW_CONFIRMED !== "false";
}
