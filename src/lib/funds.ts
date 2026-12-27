// Step 17 (26 Dec 2026): proof of funds for buyers of larger deals.

export const FUNDS_VALID_DAYS = 90;
/** Offers at or above this show sellers whether the buyer's funds are verified. */
export const FUNDS_SUGGESTED_FROM_USD = 5000;

export type FundsDocKind = "bank_statement" | "investment_statement" | "bank_letter" | "other";
export const FUNDS_DOC_LABEL: Record<FundsDocKind, string> = {
  bank_statement: "Bank statement",
  investment_statement: "Investment or brokerage statement",
  bank_letter: "Letter from your bank",
  other: "Other proof of funds",
};
export const isFundsDocKind = (k: string): k is FundsDocKind => k in FUNDS_DOC_LABEL;

export type FundsRow = { status: string; verified_amount_usd: number | null; expires_at: string | null; reviewed_at: string | null };

/** The buyer's current "Funds verified up to $X", or null. The highest unexpired verified amount wins. */
export function currentFunds(rows: FundsRow[], now: number): { amount: number; until: string } | null {
  let best: { amount: number; until: string } | null = null;
  for (const r of rows) {
    if (r.status !== "verified" || !r.verified_amount_usd || !r.expires_at) continue;
    if (new Date(r.expires_at).getTime() <= now) continue;
    if (!best || r.verified_amount_usd > best.amount) best = { amount: Number(r.verified_amount_usd), until: r.expires_at };
  }
  return best;
}

/** What a seller sees next to an offer. */
export function fundsLabel(funds: { amount: number } | null, offerAmount: number): { text: string; ok: boolean } | null {
  if (funds) {
    return funds.amount >= offerAmount
      ? { text: `Funds verified up to $${Math.round(funds.amount).toLocaleString("en-US")}`, ok: true }
      : { text: `Funds verified up to $${Math.round(funds.amount).toLocaleString("en-US")} (less than this offer)`, ok: false };
  }
  return offerAmount >= FUNDS_SUGGESTED_FROM_USD ? { text: "Funds not verified yet", ok: false } : null;
}

export function fundsPath(buyerId: string, proofId: string, name: string): string {
  const ext = (name.toLowerCase().split(".").pop() ?? "pdf").replace(/[^a-z0-9]/g, "").slice(0, 5) || "pdf";
  return `${buyerId}/${proofId}.${ext}`;
}
