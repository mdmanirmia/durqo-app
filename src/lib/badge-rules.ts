// 28 Dec 2026 (owner): the Add New Business form shows, for the chosen
// category only, what earns the Verified badge and how each part is proved.
// The rule itself lives in compute_listing_verified (migration 126) and
// missingForBadge in verification.ts; this file only words it per category.
import { CATEGORY_MAP } from "@/lib/categories";
import { trafficRequiredForBadge } from "@/lib/verification";
import { connectNames } from "@/lib/income-sources";

const REVENUE_SOURCES: Record<string, string> = {
  websites: "AdSense or affiliate payouts",
  "e-commerce": "store or payment dashboard payouts",
  "youtube-channels": "YouTube Studio or AdSense earnings",
  "social-media-accounts": "creator payouts (Meta, TikTok and others)",
  saas: "Stripe or payment dashboard",
  "ai-apps-tools": "Stripe or payment dashboard",
  "apps-tools": "Play Console or App Store Connect payouts",
  "startup-business": "bank statements or payment dashboard",
  "plugins-themes-extensions": "marketplace author payouts",
  "amazon-stores-kdp": "Seller Central or KDP reports",
  "service-business": "invoices and bank statements",
  "digital-agencies": "invoices and bank statements",
  games: "store payouts (Play, Steam, itch.io)",
  newsletters: "Substack, Beehiiv or sponsor payouts",
  "crypto-blockchain": "payout or wallet statements",
};

// 28 Dec 2026 (owner): "Subscriber/User/customers ei gulo o Traffic er majhe
// pore": the Traffic check covers the audience a business has, in the words
// that fit each category.
export const TRAFFIC_WHAT: Record<string, string> = {
  websites: "visitors, users and page views",
  "e-commerce": "store visitors and customers",
  "youtube-channels": "views, watch time and subscribers",
  "social-media-accounts": "followers and reach",
  saas: "active users and subscribers",
  "ai-apps-tools": "active users and subscribers",
  "apps-tools": "downloads and active users",
  "startup-business": "users and customers",
  "plugins-themes-extensions": "downloads and active installs",
  "amazon-stores-kdp": "customers and orders",
  "service-business": "website visitors and clients",
  "digital-agencies": "website visitors and clients",
  games: "players and downloads",
  newsletters: "subscribers, opens and clicks",
  "crypto-blockchain": "visitors, users and community members",
};
export function trafficWhat(categoryId: string): string {
  return TRAFFIC_WHAT[categoryId] ?? "visitors, users or customers";
}

export type BadgeStep = {
  label: string;
  needed: "always" | "if_earns" | "if_traffic" | "optional";
  how: string;
};

/** Short ownership wording for the badge box (28 Dec 2026, owner: short, same style as the other two cards). */
const OWNERSHIP_SHORT: Record<string, string> = {
  websites: "connect Google Analytics in this form, give Durqo access to Search Console",
  "e-commerce": "give Durqo staff access to the store admin",
  "youtube-channels": "connect YouTube in this form",
  "social-media-accounts": "give Durqo access to the account",
  saas: "give Durqo read-only access to the app dashboard",
  "ai-apps-tools": "give Durqo read-only access to the app dashboard",
  "apps-tools": "give Durqo access to the developer console",
  newsletters: "give Durqo access to your newsletter tool",
  domains: "give Durqo access to your registrar account",
};
const OWNERSHIP_DOCS: Record<string, string> = {
  websites: "a domain or hosting invoice",
  "e-commerce": "a store plan invoice or domain invoice",
  "youtube-channels": "a YouTube Studio Permissions screenshot",
  "social-media-accounts": "an account settings screenshot",
  saas: "a domain, hosting or company record",
  "ai-apps-tools": "a domain, hosting or company record",
  "apps-tools": "a developer console screenshot",
  newsletters: "a newsletter tool account screenshot",
  domains: "a registrar screenshot or invoice",
};

export function badgeSteps(categoryId: string): BadgeStep[] {
  const category = CATEGORY_MAP[categoryId];
  const ownershipHow = `Prove it is yours in any one way: ${OWNERSHIP_SHORT[categoryId] ?? "give Durqo access to the account"}, upload ${
    OWNERSHIP_DOCS[categoryId] ?? "documents or screenshots"
  } in your name, send a Loom video, or ask for a live call.`;
  const connect = connectNames(categoryId);
  // 28 Dec 2026 (owner): the three cards use the same pattern and length so they line up.
  const revenueHow = `Enter the last 12 months of revenue, then prove it in any one way: upload an income document for each month (${
    REVENUE_SOURCES[categoryId] ?? "payout or bank statements"
  })${connect ? `, connect ${connect}` : ""}, send a Loom video, or ask for a live call.`;
  const steps: BadgeStep[] = [
    { label: "Business ownership", needed: "always", how: ownershipHow },
    { label: "Proof of Revenue", needed: "if_earns", how: revenueHow },
  ];
  if (categoryId !== "domains") {
    const access =
      categoryId === "youtube-channels"
        ? "connect YouTube in this form (verified automatically), give Durqo access in YouTube Studio"
        : categoryId === "newsletters"
          ? "give Durqo access to your newsletter tool"
          : categoryId === "websites" || category?.hasSeoData
            ? "connect Google Analytics in this form, give Durqo access to Search Console"
            : "give Durqo access to the account";
    steps.push({
      label: "Traffic",
      needed: trafficRequiredForBadge(categoryId) ? "always" : "if_traffic",
      how: `Prove your ${trafficWhat(categoryId)} in any one way: ${access}, upload screenshots, send a Loom video, or ask for a live call.`,
    });
  }
  return steps;
}
