import "server-only";
import { parse } from "node-html-parser";
import { unstable_cache } from "next/cache";

// Dec 23, 2026 ("full website e ki ki ache sob kisu jante ei assistant…
// ja add korbo and ja update korbo sob kisu jante"): the assistant reads
// Durqo's own public pages. Every few hours (and after each deploy, since
// the cache starts empty) it fetches sitemap.xml plus the help pages,
// splits each page into heading + text sections, and searches those.
// New pages in the sitemap and edits to existing pages are picked up
// automatically. Nothing outside durqo.com is contacted.

export type SiteSection = { id: string; page: string; href: string; heading: string; text: string };

const SITE = (process.env.NEXT_PUBLIC_SITE_URL || "https://www.durqo.com").replace(/\/$/, "");

// Help pages that aren't in the sitemap but are public.
const EXTRA_ROUTES = [
  "/how-to-buy", "/ways-to-buy", "/how-to-sell", "/payments", "/buyer-faq", "/seller-faq", "/transfer-room", "/report-an-issue",
  "/verify-before-buying", "/seller-payouts", "/listing-review", "/whats-included", "/after-you-pay", "/earn", "/valuation",
];
const SKIP = [/^\/listing\//, /^\/dashboard/, /^\/seller\//, /^\/api\//, /^\/zz-/];

const clean = (t: string) =>
  t
    .replace(/\s+/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&rsquo;|&#x27;|&#39;|&lsquo;/g, "'")
    .replace(/&quot;|&ldquo;|&rdquo;/g, '"')
    .replace(/&nbsp;/g, " ")
    .replace(/&mdash;/g, "—")
    .replace(/&ndash;/g, "–")
    .trim();

function sectionsFromHtml(html: string, href: string): SiteSection[] {
  const root = parse(html);
  const main = root.querySelector("main") ?? root.querySelector("body");
  if (!main) return [];
  main.querySelectorAll("script,style,svg,noscript,form,nav").forEach((n) => n.remove());
  const page = clean(main.querySelector("h1")?.text ?? href);
  const out: SiteSection[] = [];
  let heading = page;
  let parts: string[] = [];
  const flush = () => {
    const text = clean(parts.join(" "));
    if (text.length > 40) out.push({ id: `${href}#${out.length}`, page, href, heading, text: text.slice(0, 1400) });
  };
  const BLOCK = "div,p,li,ul,ol,h1,h2,h3,h4,table,button,dl,section,article";
  for (const el of main.querySelectorAll("h2,h3,h4,p,li,dt,dd,td,summary,button,div")) {
    const tag = el.tagName.toLowerCase();
    const t = clean(el.text);
    if (!t) continue;
    const isQuestion = t.endsWith("?") && t.length < 180;
    if (tag === "h2" || tag === "h3" || ((tag === "button" || tag === "summary" || tag === "h4" || tag === "dt") && isQuestion)) {
      flush();
      heading = t;
      parts = [];
      continue;
    }
    if (tag === "button") continue;
    // Only leaf-ish blocks, so nested text isn't counted twice.
    if (el.querySelector(tag === "div" ? BLOCK : "p,li")) continue;
    const line = /[.!?:]$/.test(t) ? t : `${t}.`;
    if (parts[parts.length - 1] !== line && !parts.includes(line)) parts.push(line);
  }
  flush();
  return out;
}

async function fetchText(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, { headers: { "user-agent": "DurqoAssistantIndexer/1.0" }, cache: "no-store", signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  }
}

async function crawl(): Promise<SiteSection[]> {
  const routes = new Set<string>(EXTRA_ROUTES);
  const sitemap = await fetchText(`${SITE}/sitemap.xml`);
  if (sitemap) {
    for (const m of sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)) {
      try {
        const path = new URL(m[1]).pathname.replace(/\/$/, "") || "/";
        if (!SKIP.some((re) => re.test(path))) routes.add(path);
      } catch {}
    }
  }
  const list = [...routes];
  const sections: SiteSection[] = [];
  for (let i = 0; i < list.length; i += 6) {
    const batch = await Promise.all(list.slice(i, i + 6).map(async (r) => [r, await fetchText(SITE + r)] as const));
    for (const [r, html] of batch) if (html) sections.push(...sectionsFromHtml(html, r));
  }
  const seen = new Set<string>();
  return sections.filter((s) => {
    const k = `${s.heading}|${s.text.slice(0, 140)}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

export const getSiteIndex = unstable_cache(
  async () => {
    const live = await crawl();
    if (live.length > 20) return live;
    // Fallback: snapshot generated at build time from the same pages.
    const snap = (await import("./site-index.json")).default as SiteSection[];
    return snap;
  },
  ["durqo-assistant-site-index-v1"],
  { revalidate: 6 * 60 * 60 }
);
