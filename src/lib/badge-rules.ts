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
  websites: "connect Google Analytics or add support@durqo.com to Search Console",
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
  const revenueHow = `Enter your revenue for the last 12 months, then prove it in any one way: upload an income document or screenshot for each month (for example ${
    REVENUE_SOURCES[categoryId] ?? "payout or bank statements"
  })${connect ? `, connect ${connect}` : ""}, send a Loom video, or ask for a live call. If the business has no revenue yet, this step is skipped.`;
  const steps: BadgeStep[] = [
    { label: "Business ownership", needed: "always", how: ownershipHow },
    { label: "Proof of Revenue", needed: "if_earns", how: revenueHow },
  ];
  const trafficLabel = `Traffic: ${trafficWhat(categoryId)}`;
  if (trafficRequiredForBadge(categoryId)) {
    steps.push({
      label: trafficLabel,
      needed: "always",
      how: "Connect Google Analytics in this form, or upload Analytics screenshots and add support@durqo.com as a Viewer. For Search Console, enter the numbers, upload screenshots and add support@durqo.com as a user.",
    });
  } else if (categoryId !== "domains") {
    // 28 Dec 2026 (owner): needed whenever the business has traffic.
    const how =
      categoryId === "youtube-channels"
        ? "Connect YouTube in this form and it is verified automatically. You can also give Durqo access in YouTube Studio, send a Loom video, or ask for a live call."
        : categoryId === "newsletters"
          ? "Show your subscriber list and open rates: give Durqo access to your newsletter tool, upload screenshots, send a Loom video, or ask for a live call."
          : category?.hasSeoData
            ? "Connect Google Analytics in this form, or give Durqo access to Analytics or Search Console, upload screenshots, send a Loom video, or ask for a live call."
            : "Give Durqo access to the account, upload screenshots, send a Loom video, or ask for a live call.";
    steps.push({ label: trafficLabel, needed: "if_traffic", how: `${how} If the business has no traffic yet, this step is skipped.` });
  }
  return steps;
}
