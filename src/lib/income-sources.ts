// 28 Dec 2026 (owner: "sob jaigai income source verify e stripe, woocommerce
// keno ... category wise change hobe"): which income connections fit each
// category. Only Stripe, WooCommerce and YouTube can be connected today; the
// platforms each category really earns from are named as "coming later" so
// sellers know to use the other options meanwhile. Never claims a connection
// that doesn't exist.
export type IncomeConnect = "stripe" | "woocommerce" | "youtube";

export interface CategoryIncomeSources {
  /** Connections that work today, in the order shown. */
  connect: IncomeConnect[];
  /** Where this kind of business is usually paid, not connectable yet. */
  later: string[];
}

export const INCOME_SOURCES: Record<string, CategoryIncomeSources> = {
  websites: { connect: ["stripe", "woocommerce"], later: ["Google AdSense", "Ezoic", "affiliate networks"] },
  "e-commerce": { connect: ["woocommerce", "stripe"], later: ["Shopify", "PayPal", "Daraz"] },
  "youtube-channels": { connect: ["youtube"], later: [] },
  "social-media-accounts": { connect: [], later: ["Facebook / Instagram creator payouts", "TikTok creator payouts"] },
  saas: { connect: ["stripe"], later: ["Paddle", "Lemon Squeezy", "PayPal"] },
  "ai-apps-tools": { connect: ["stripe"], later: ["Paddle", "Lemon Squeezy", "PayPal"] },
  "apps-tools": { connect: ["stripe"], later: ["Google Play Console", "App Store Connect", "AdMob"] },
  "startup-business": { connect: ["stripe"], later: ["PayPal", "bank feeds"] },
  "plugins-themes-extensions": { connect: ["woocommerce", "stripe"], later: ["Envato", "Freemius", "Chrome Web Store"] },
  domains: { connect: [], later: ["parking and sales platforms"] },
  "amazon-stores-kdp": { connect: [], later: ["Amazon Seller Central", "Amazon KDP"] },
  "service-business": { connect: ["stripe"], later: ["PayPal", "bank feeds"] },
  "digital-agencies": { connect: ["stripe"], later: ["PayPal", "bank feeds"] },
  games: { connect: ["stripe"], later: ["Google Play Console", "Steam", "itch.io"] },
  newsletters: { connect: ["stripe"], later: ["Substack", "Beehiiv", "sponsor payouts"] },
  "crypto-blockchain": { connect: ["stripe"], later: ["exchange and wallet statements"] },
};

export function incomeSources(categoryId: string | null | undefined): CategoryIncomeSources {
  return (categoryId && INCOME_SOURCES[categoryId]) || { connect: ["stripe", "woocommerce"], later: [] };
}

const NAME: Record<IncomeConnect, string> = { stripe: "Stripe", woocommerce: "WooCommerce", youtube: "YouTube" };

/** "Stripe or WooCommerce" / "YouTube" / "" */
export function connectNames(categoryId: string | null | undefined): string {
  const c = incomeSources(categoryId).connect.map((x) => NAME[x]);
  return c.length > 1 ? `${c.slice(0, -1).join(", ")} or ${c[c.length - 1]}` : c[0] ?? "";
}
