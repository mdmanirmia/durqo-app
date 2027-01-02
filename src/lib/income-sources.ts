// 28 Dec 2026 (owner: "sob jaigai income source verify e stripe, woocommerce
// keno ... category wise change hobe"): which income connections fit each
// category. Stripe, WooCommerce, YouTube, Google AdSense and AdMob can be connected; the
// platforms each category really earns from are named as "coming later" so
// sellers know to use the other options meanwhile. Never claims a connection
// that doesn't exist.
// 28 Dec 2026: Google AdSense and AdMob can be connected too (signed in with Google, read-only).
export type IncomeConnect = "stripe" | "woocommerce" | "youtube" | "adsense" | "admob" | "paddle" | "lemonsqueezy" | "gumroad" | "envato";

export interface CategoryIncomeSources {
  /** Connections that work today, in the order shown. */
  connect: IncomeConnect[];
  /** Where this kind of business is usually paid, not connectable yet. */
  later: string[];
}

export const INCOME_SOURCES: Record<string, CategoryIncomeSources> = {
  websites: { connect: ["adsense", "stripe", "woocommerce"], later: ["Ezoic", "affiliate networks"] },
  "e-commerce": { connect: ["woocommerce", "stripe", "gumroad"], later: ["Shopify", "PayPal", "Daraz"] },
  "youtube-channels": { connect: ["youtube"], later: [] },
  "social-media-accounts": { connect: [], later: ["Facebook / Instagram creator payouts", "TikTok creator payouts"] },
  saas: { connect: ["stripe", "paddle", "lemonsqueezy"], later: ["PayPal", "App Store / Google Play"] },
  "ai-apps-tools": { connect: ["stripe", "paddle", "lemonsqueezy"], later: ["PayPal", "App Store / Google Play"] },
  "apps-tools": { connect: ["admob", "stripe", "paddle", "lemonsqueezy"], later: ["Google Play Console", "App Store Connect"] },
  "startup-business": { connect: ["stripe", "paddle", "lemonsqueezy", "gumroad"], later: ["PayPal", "bank feeds"] },
  "plugins-themes-extensions": { connect: ["envato", "woocommerce", "stripe", "lemonsqueezy", "gumroad", "paddle"], later: ["Freemius", "Chrome Web Store"] },
  domains: { connect: [], later: ["parking and sales platforms"] },
  "amazon-stores-kdp": { connect: [], later: ["Amazon Seller Central", "Amazon KDP"] },
  "service-business": { connect: ["stripe", "paddle", "gumroad"], later: ["PayPal", "bank feeds"] },
  "digital-agencies": { connect: ["stripe", "paddle"], later: ["PayPal", "bank feeds"] },
  games: { connect: ["admob", "stripe", "paddle"], later: ["Google Play Console", "Steam", "itch.io"] },
  newsletters: { connect: ["stripe", "gumroad", "lemonsqueezy"], later: ["Substack", "Beehiiv", "sponsor payouts"] },
  "crypto-blockchain": { connect: ["stripe"], later: ["exchange and wallet statements"] },
};

export function incomeSources(categoryId: string | null | undefined): CategoryIncomeSources {
  return (categoryId && INCOME_SOURCES[categoryId]) || { connect: ["stripe", "woocommerce"], later: [] };
}

export const INCOME_PROVIDER_NAME: Record<IncomeConnect, string> = { stripe: "Stripe", woocommerce: "WooCommerce", youtube: "YouTube", adsense: "Google AdSense", admob: "AdMob", paddle: "Paddle", lemonsqueezy: "Lemon Squeezy", gumroad: "Gumroad", envato: "Envato" };

/** "Stripe or WooCommerce" / "YouTube" / "" */
export function connectNames(categoryId: string | null | undefined): string {
  const c = incomeSources(categoryId).connect.map((x) => INCOME_PROVIDER_NAME[x]);
  return c.length > 1 ? `${c.slice(0, -1).join(", ")} or ${c[c.length - 1]}` : c[0] ?? "";
}
