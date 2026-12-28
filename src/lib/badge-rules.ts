// 28 Dec 2026 (owner): the Add New Business form shows, for the chosen
// category only, what earns the Verified badge and how each part is proved.
// The rule itself lives in compute_listing_verified (migration 126) and
// missingForBadge in verification.ts; this file only words it per category.
import { ownershipGuide } from "@/lib/ownership-guide";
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

export type BadgeStep = { label: string; needed: "always" | "if_earns" | "optional"; how: string };

export function badgeSteps(categoryId: string): BadgeStep[] {
  const guide = ownershipGuide(categoryId);
  const category = CATEGORY_MAP[categoryId];
  const ownershipHow = guide.access
    ? `${guide.access} Or upload documents or screenshots in your name, a Loom recording or a live call.`
    : "Upload documents or screenshots in your name, a Loom recording or a live call.";
  const connect = connectNames(categoryId);
  const revenueHow = `Enter the last 12 months, then verify: an income image or document for each month (${
    REVENUE_SOURCES[categoryId] ?? "payout or bank statements"
  })${connect ? `, connect ${connect}` : ""}, a Loom video or a live call. No revenue yet? This step is skipped.`;
  const steps: BadgeStep[] = [
    { label: "Business ownership", needed: "always", how: ownershipHow },
    { label: "Proof of Revenue", needed: "if_earns", how: revenueHow },
  ];
  const trafficLabel = `Traffic: ${trafficWhat(categoryId)}`;
  if (trafficRequiredForBadge(categoryId)) {
    steps.push({
      label: trafficLabel,
      needed: "always",
      how: "Google Analytics (connect it here in the form, or screenshots and support@durqo.com as Viewer) and Search Console (data, screenshots and support@durqo.com added).",
    });
  } else if (category?.hasSeoData) {
    steps.push({
      label: trafficLabel,
      needed: "optional",
      how:
        categoryId === "newsletters"
          ? "Your subscriber list and open rates: give Durqo access to your newsletter tool, screenshots, a Loom or a live call. Not needed for the badge."
          : "Google Analytics and Search Console, or access, screenshots, a Loom or a live call. Not needed for the badge; when verified, buyers see “Traffic verified”.",
    });
  } else if (categoryId === "youtube-channels") {
    steps.push({ label: trafficLabel, needed: "optional", how: "Connect YouTube and it's verified automatically, or give YouTube Studio access, a Loom or a live call. Not needed for the badge." });
  } else if (categoryId !== "domains") {
    steps.push({ label: trafficLabel, needed: "optional", how: "Shown with access, screenshots, a Loom video or a live call. Not needed for the badge." });
  }
  return steps;
}
