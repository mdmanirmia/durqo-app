// Step 1 (CASL), 26 Dec 2026. Who may get Durqo's marketing emails
// (daily new-listing alerts, "we miss you" emails). Account emails —
// messages, orders, payments, security, listing review — are not marketing
// and are not affected.
//
// profiles.marketing_consent: true = said yes, false = said no or
// unsubscribed, null = account made before sign-up asked (migration 100).

export type ConsentSource = "signup" | "account_settings" | "unsubscribe_link";

// OWNER DECISION PENDING: accounts made before the sign-up question existed
// (consent null). true keeps today's behaviour (they still get alerts and can
// unsubscribe in one click); set to false to email only people who said yes.
export const LEGACY_ACCOUNTS_GET_MARKETING = true;

export function mayReceiveMarketing(
  p: { marketing_consent?: boolean | null; listing_alerts_opt_out?: boolean | null },
  legacyAllowed: boolean = LEGACY_ACCOUNTS_GET_MARKETING
): boolean {
  if (p.listing_alerts_opt_out) return false;
  if (p.marketing_consent === true) return true;
  if (p.marketing_consent === false) return false;
  return legacyAllowed;
}

export const MARKETING_CONSENT_LABEL =
  "Email me new businesses for sale and Durqo news. You can unsubscribe at any time.";

export const DURQO_POSTAL_FOOTER =
  `<strong style="color:#64748B">Durqo Marketplace Inc.</strong><br/>40A Rutledge Crescent, St. John's, NL A1A 3J6, Canada`;
