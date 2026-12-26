// Step 7 (26 Dec 2026): where each seller is on the way from sign-up to a
// sale, so no seller is forgotten halfway. One seller = their furthest stage
// across all their listings.

export type SellerStage = "account_only" | "draft" | "in_review" | "action_required" | "live" | "verified" | "sold";

export const STAGE_ORDER: SellerStage[] = ["account_only", "draft", "in_review", "action_required", "live", "verified", "sold"];

export const STAGE_LABEL: Record<SellerStage, string> = {
  account_only: "Signed up, no listing",
  draft: "Listing started, not submitted",
  in_review: "Waiting for Durqo review",
  action_required: "Action required from seller",
  live: "Live",
  verified: "Live and Verified",
  sold: "Sold",
};

/** What Durqo can do next for a seller at this stage. */
export const STAGE_NEXT: Record<SellerStage, string> = {
  account_only: "Remind them to list their business",
  draft: "Remind them to finish and submit",
  in_review: "Review the listing",
  action_required: "Follow up on the requested changes",
  live: "Ask them to connect or send proof to get Verified",
  verified: "Promote the listing; watch for offers",
  sold: "Ask for a review; offer to list another business",
};

export type StageListing = { status: string; isVerified: boolean; actionRequired: boolean };

export function listingStage(l: StageListing): SellerStage | null {
  if (l.status === "sold") return "sold";
  if (l.status === "published") return l.isVerified ? "verified" : "live";
  if (l.actionRequired) return "action_required";
  if (l.status === "pending_review") return "in_review";
  if (l.status === "draft") return "draft";
  return null; // archived / removed listings don't move a seller forward
}

export function sellerStage(listings: StageListing[]): SellerStage {
  let best: SellerStage = "account_only";
  for (const l of listings) {
    const s = listingStage(l);
    if (s && STAGE_ORDER.indexOf(s) > STAGE_ORDER.indexOf(best)) best = s;
  }
  return best;
}

/** Whole days between two moments (never negative). */
export function daysSince(iso: string | null | undefined, now: Date = new Date()): number | null {
  if (!iso) return null;
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return null;
  return Math.max(0, Math.floor((now.getTime() - t) / 86400000));
}

/** Reminders (src/lib/seller-reminders.ts): after 3 days, only for accounts from the last 30 days. */
export const REMIND_AFTER_DAYS = 3;
export const ONLY_ACCOUNTS_NEWER_THAN_DAYS = 30;
export function dueForReminder(createdAt: string, now: Date = new Date()) {
  const age = (now.getTime() - new Date(createdAt).getTime()) / 86400000;
  return age >= REMIND_AFTER_DAYS && age <= ONLY_ACCOUNTS_NEWER_THAN_DAYS;
}
