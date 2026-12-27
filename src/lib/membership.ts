// Step 20 (Dec 26, 2026): buyer membership.
//
// Owner decisions (26 Dec 2026):
// - Free plan for everyone, with everything Durqo has today.
// - The paid plan is built but SWITCHED OFF. Nobody can buy it and its page
//   is hidden until the owner approves the name, price and launch
//   (env MEMBERSHIP_PAID_ON = "true"). Admins can grant it for testing.
// - Paid benefits chosen by the owner: early/instant new-listing emails,
//   more saved searches, priority support; plus price history, listing
//   compare, a market report and faster proof-of-funds review (analysis
//   shared 26 Dec 2026, "sei onujayi koro").
// - A membership NEVER gives a badge, a verification or a "funds verified"
//   result. Those are only earned through Durqo's checks. Tested in
//   tests/membership.test.ts.

export const PLAN_NAME = "Durqo Plus"; // working name, the owner decides
export const PLAN_PRICE_USD_MONTH: number | null = null; // set by the owner before launch

export function paidPlanSwitchedOn(env: Record<string, string | undefined> = process.env) {
  return env.MEMBERSHIP_PAID_ON === "true";
}

export type Perk = {
  id: "instant_alerts" | "price_history" | "priority_funds_review" | "saved_searches" | "compare" | "market_report" | "priority_support";
  title: string;
  text: string;
  ready: boolean; // false = planned, not built yet; never advertised as working
};

export const PERKS: Perk[] = [
  {
    id: "instant_alerts",
    title: "New listings first",
    text: "Get the email the moment a matching business is approved, up to a day before the daily email.",
    ready: true,
  },
  {
    id: "price_history",
    title: "Price history",
    text: "See every price change on a listing, with dates.",
    ready: true,
  },
  {
    id: "priority_funds_review",
    title: "Faster proof-of-funds review",
    text: "Your document is reviewed first. The result is the same for everyone: it depends only on the document.",
    ready: true,
  },
  {
    id: "saved_searches",
    title: "More saved searches",
    text: "Several alert profiles instead of one, for example \"SaaS under $5k\" and \"YouTube any price\".",
    ready: false,
  },
  {
    id: "compare",
    title: "Compare listings",
    text: "Put saved businesses side by side: price, income, age and what Durqo checked.",
    ready: false,
  },
  {
    id: "market_report",
    title: "Monthly market report",
    text: "New listings and real sale prices by category, from Durqo's own records.",
    ready: false,
  },
  {
    id: "priority_support",
    title: "Priority support",
    text: "Your questions to support@durqo.com are answered first.",
    ready: false,
  },
];

export const FREE_FEATURES = [
  "Browse every listing and its numbers",
  "Save businesses and get price-drop and sold emails",
  "Daily email of new businesses that match what you want",
  "Message sellers, ask questions and make offers",
  "Private deal room, signed agreement and Certificate of Transfer",
  "Payment held by Durqo until the handover is approved",
  "Proof of funds and ID verification",
];

// Things that can never be bought, with any plan.
export const NEVER_FOR_SALE = [
  "Verified badge on a listing",
  "Seller or buyer ID verification",
  "\"Funds verified\" on your offers",
  "Any check result in a Business Passport",
];

export type MembershipRow = { status: string; ends_at: string | null } | null | undefined;

export function membershipActive(row: MembershipRow, now: number): boolean {
  if (!row || row.status !== "active") return false;
  if (row.ends_at && Date.parse(row.ends_at) <= now) return false;
  return true;
}

export function perkReady(id: Perk["id"]) {
  return PERKS.find((p) => p.id === id)?.ready ?? false;
}
