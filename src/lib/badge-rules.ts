// 28 Dec 2026 (owner): the Add New Business form shows, for the chosen
// category only, what earns the Verified badge and how each part is proved.
// The rule itself lives in compute_listing_verified (migration 126) and
// missingForBadge in verification.ts; this file only words it per category.
import { ownershipGuide } from "@/lib/ownership-guide";
import { CATEGORY_MAP } from "@/lib/categories";
import { trafficRequiredForBadge } from "@/lib/verification";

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

export type BadgeStep = { label: string; needed: "always" | "if_earns" | "optional"; how: string };

export function badgeSteps(categoryId: string): BadgeStep[] {
  const guide = ownershipGuide(categoryId);
  const category = CATEGORY_MAP[categoryId];
  const ownershipHow = guide.access
    ? `${guide.access} Or upload documents or screenshots in your name, a Loom recording or a live call.`
    : "Upload documents or screenshots in your name, a Loom recording or a live call.";
  const revenueHow = `Enter the last 12 months, then verify: an income image or document for each month (${
    REVENUE_SOURCES[categoryId] ?? "payout or bank statements"
  }), connect Stripe or WooCommerce, a Loom video or a live call. No revenue yet? This step is skipped.`;
  const steps: BadgeStep[] = [
    { label: "Business ownership", needed: "always", how: ownershipHow },
    { label: "Proof of Revenue", needed: "if_earns", how: revenueHow },
  ];
  if (trafficRequiredForBadge(categoryId)) {
    steps.push({
      label: "Traffic",
      needed: "always",
      how: "Google Analytics (connect it here in the form, or screenshots and support@durqo.com as Viewer) and Search Console (data, screenshots and support@durqo.com added).",
    });
  } else if (category?.hasSeoData) {
    steps.push({ label: "Traffic", needed: "optional", how: "Google Analytics and Search Console. Not needed for the badge; when verified, buyers see “Traffic verified”." });
  } else if (categoryId === "youtube-channels") {
    steps.push({ label: "Traffic", needed: "optional", how: "Channel views, by YouTube Studio access or a Loom video. Not needed for the badge." });
  } else if (categoryId !== "domains") {
    steps.push({ label: "Traffic", needed: "optional", how: "Shown by a Loom video or a live call. Not needed for the badge." });
  }
  return steps;
}
