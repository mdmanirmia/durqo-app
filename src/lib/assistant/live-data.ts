import "server-only";
import { getMarketplaceRows } from "@/lib/data/listings.server";
import { CATEGORIES, CATEGORY_MAP } from "@/lib/categories";
import type { AssistantLink } from "./knowledge";

// Dec 23, 2026 ("koita website ache ekhon buy korar jonno… vul answer
// dilo"): questions about what's for sale right now are answered from the
// live listings table, the same published listings the marketplace shows.

const COUNT_WORDS = /\b(koita|koyta|koto ?gula|koto ?gulo|kotogulo|kotogula|how many|number of|count|available|for sale|ache|ase|achhe|list(?:ed|ing)s? (?:now|right now)|ekhon)\b/i;

// Words visitors use for each category (English + Banglish).
const ALIASES: Record<string, string[]> = {
  websites: ["website", "websites", "site", "sites", "blog", "blogs", "web site"],
  "e-commerce": ["ecommerce", "e-commerce", "online store", "store", "stores", "shop", "shopify", "dokan"],
  "youtube-channels": ["youtube", "youtube channel", "channel", "channels", "yt"],
  "social-media-accounts": ["social media", "facebook", "facebook page", "instagram", "tiktok", "twitter", "social"],
  saas: ["saas", "software"],
  "ai-apps-tools": ["ai", "ai tool", "ai tools", "ai app", "ai apps"],
  "apps-tools": ["app", "apps", "android", "ios", "mobile app"],
  "startup-business": ["startup", "startups"],
  "plugins-themes-extensions": ["plugin", "plugins", "theme", "themes", "extension", "extensions", "wordpress"],
  domains: ["domain", "domains"],
  "amazon-stores-kdp": ["amazon", "kdp", "fba"],
  "service-business": ["service business", "service", "services"],
  "digital-agencies": ["agency", "agencies"],
  games: ["game", "games"],
  newsletters: ["newsletter", "newsletters"],
  "crypto-blockchain": ["crypto", "blockchain", "nft"],
};

function findCategory(q: string): string | null {
  const text = ` ${q.toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, " ").replace(/\s+/g, " ")} `;
  let best: { id: string; len: number } | null = null;
  for (const c of CATEGORIES) {
    for (const a of [c.name.toLowerCase(), ...(ALIASES[c.id] ?? [])]) {
      if (text.includes(` ${a} `) && (!best || a.length > best.len)) best = { id: c.id, len: a.length };
    }
  }
  return best?.id ?? null;
}

const usd = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;

export type LiveAnswer = { title: string; text: string; links: AssistantLink[] };

export async function liveListingAnswer(question: string): Promise<LiveAnswer | null> {
  if (!COUNT_WORDS.test(question)) return null;
  // Sellers asking about their own business ("amar website ache, bikri korbo")
  // and how-to questions are not stock questions.
  if (/\b(amar|my|sell|selling|bikri|bechbo|bechte|becha|list korbo|kivabe|kibhabe|how (?:do|can|to)|fee|charge|lage)\b/i.test(question)) return null;
  const categoryId = findCategory(question);
  // "ache" alone is too common to mean a count question without a category
  // or an explicit count word.
  if (!categoryId && !/\b(koita|koyta|koto ?gul[ao]|how many|number of|count|listings?)\b/i.test(question)) return null;

  const rows = await getMarketplaceRows();
  if (!rows) return null;
  if (categoryId) {
    const name = CATEGORY_MAP[categoryId]?.name ?? categoryId;
    const inCat = rows.filter((r) => r.category_id === categoryId);
    const prices = inCat.map((r) => Number(r.discounted_price ?? r.price)).filter((p) => p > 0).sort((a, b) => a - b);
    const n = inCat.length;
    let text: string;
    if (n === 0) {
      text = `There are no ${name} listed for sale on Durqo right now. New listings are added often, so check back soon, or browse other categories.`;
    } else {
      text = `There ${n === 1 ? "is" : "are"} ${n} ${n === 1 ? name.replace(/s$/, "") : name} listed for sale on Durqo right now`;
      if (prices.length === 1) text += `, priced at ${usd(prices[0])}.`;
      else if (prices.length > 1) text += `, priced from ${usd(prices[0])} to ${usd(prices[prices.length - 1])}.`;
      else text += ".";
    }
    return {
      title: `${name} for sale right now`,
      text,
      links: [{ href: `/buy/${categoryId}`, label: `See all ${name}` }],
    };
  }

  const byCat = new Map<string, number>();
  for (const r of rows) byCat.set(r.category_id, (byCat.get(r.category_id) ?? 0) + 1);
  const top = [...byCat.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([id, n]) => `${CATEGORY_MAP[id]?.name ?? id} ${n}`)
    .join(", ");
  return {
    title: "Businesses for sale right now",
    text: `There are ${rows.length} businesses listed for sale on Durqo right now${top ? `: ${top}${byCat.size > 6 ? ", and more" : ""}` : ""}.`,
    links: [{ href: "/buy", label: "Browse all listings" }],
  };
}
