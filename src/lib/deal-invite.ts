// Step 16 (26 Dec 2026): Close a Deal. A seller invites a buyer they met
// elsewhere with a private link; the deal then runs through Durqo like any
// other: ID, confidentiality terms, signed agreement, payment held by Durqo,
// Transfer Room handover, certificate.

export const INVITE_DAYS = 14; // the link works this long
export const INVITE_PAY_DAYS = 14; // after accepting, time to finish the paperwork and pay
export const INVITE_MIN_USD = 10;
export const INVITE_MAX_USD = 10_000_000;

export type InviteStatus = "open" | "accepted" | "cancelled" | "expired";

export function inviteAmountError(amount: number): string | null {
  if (!Number.isFinite(amount)) return "Enter the agreed price in US dollars.";
  if (Math.round(amount * 100) / 100 !== amount) return "Use at most 2 decimal places.";
  if (amount < INVITE_MIN_USD) return `The lowest price is $${INVITE_MIN_USD}.`;
  if (amount > INVITE_MAX_USD) return "For a price this large, contact Durqo first.";
  return null;
}

export function inviteStatus(i: { status: string; expires_at: string }, now: number): InviteStatus {
  if (i.status === "open" && new Date(i.expires_at).getTime() <= now) return "expired";
  return i.status as InviteStatus;
}

export const DEAL_STEPS: { title: string; text: string }[] = [
  { title: "Accept the invite", text: "The buyer opens the private link and accepts the agreed price." },
  { title: "Verify ID", text: "Both sides verify their ID once, so every document carries real names." },
  { title: "Deal room", text: "Both accept the confidentiality terms; share documents and questions privately." },
  { title: "Sign the agreement", text: "Durqo fills in the purchase agreement; both sign it online." },
  { title: "Pay safely", text: "The buyer pays with Stripe (USD), SSLCommerz (BDT) or Escrow.com (USD). The seller gets nothing until the handover is approved." },
  { title: "Handover", text: "The seller hands over each asset in the Transfer Room; the buyer checks it for 7 days." },
  { title: "Certificate", text: "Ownership passes, the seller is paid, and both get a Certificate of Transfer." },
];
