import "server-only";
import { matchQuestion, type AssistantEntry, type AssistantLink } from "./knowledge";
import { getSiteIndex, type SiteSection } from "./site-index";
import { liveListingAnswer } from "./live-data";

// Answers a visitor's question from (1) the hand-written entries in
// knowledge.ts, which also cover dashboard-only features, and (2) every
// public page of the site (site-index.ts). Banglish words are mapped to the
// English words the pages use before searching.

const SYNONYMS: Record<string, string[]> = {
  tulbo: ["withdraw", "withdrawal", "payout"], tolbo: ["withdraw", "payout"], tulte: ["withdraw"], tolte: ["withdraw"],
  bikri: ["sell", "selling"], bechte: ["sell"], bechbo: ["sell"], bikrir: ["sell"],
  kinbo: ["buy", "buying"], kinte: ["buy"], kena: ["buy"], kinar: ["buy"],
  taka: ["payment", "bdt", "money"], takay: ["bdt"], dollar: ["usd"], dollare: ["usd"],
  boost: ["featured"], boosting: ["featured"], feature: ["featured"], promote: ["featured"], promotion: ["featured"],
  lav: ["benefit", "featured"], labh: ["benefit"], suvidha: ["benefit"],
  ferot: ["refund"], somossa: ["issue", "problem"], vul: ["issue", "wrong"],
  kotodin: ["days", "long"], din: ["days"], somoy: ["time", "days"],
  dam: ["price", "worth", "valuation"], mullo: ["value", "valuation"],
  nirapod: ["safe", "secure"], verify: ["verification", "verified"], nid: ["national", "identity", "verification"],
  jogajog: ["contact", "support"], account: ["account", "register"], khulbo: ["register", "account"],
  fee: ["fee", "success", "charge"], charge: ["fee", "charge"], commission: ["fee"],
  listing: ["listing", "listings"], post: ["listing", "list"],
};

const STOP = new Set(
  "the a an is are i my me to do does can how what of for in on it and or be will with this that your you we our from at by as if any ki kivabe ami amar er e te ta hobe kore korte korbo please plz durqo jabe jai kora ache naki koto kono sob eita oita eta ota ke ka ar r ba".split(" ")
);

function tokens(q: string): string[] {
  const base = q
    .toLowerCase()
    .replace(/[’']/g, "")
    .replace(/[^\p{L}\p{N}\s$৳]/gu, " ")
    .split(/\s+/)
    .filter((t) => t && !STOP.has(t));
  const out: string[] = [];
  for (const t of base) {
    out.push(t);
    for (const s of SYNONYMS[t] ?? []) out.push(s);
    if (t.endsWith("s") && t.length > 4) out.push(t.slice(0, -1));
  }
  return [...new Set(out)];
}

let idfCache: { n: number; idf: Map<string, number> } | null = null;
function idfFor(index: SiteSection[]) {
  if (idfCache && idfCache.n === index.length) return idfCache.idf;
  const df = new Map<string, number>();
  for (const s of index) {
    const seen = new Set((s.heading + " " + s.text).toLowerCase().split(/[^\p{L}\p{N}]+/u));
    for (const w of seen) df.set(w, (df.get(w) ?? 0) + 1);
  }
  const idf = new Map<string, number>();
  for (const [w, d] of df) idf.set(w, Math.log(1 + index.length / d));
  idfCache = { n: index.length, idf };
  return idf;
}

function scoreSection(s: SiteSection, toks: string[], idf: Map<string, number>) {
  const head = ` ${s.heading.toLowerCase()} `;
  const page = ` ${s.page.toLowerCase()} `;
  const body = ` ${s.text.toLowerCase()}`;
  let score = 0;
  let hits = 0;
  for (const t of toks) {
    const w = idf.get(t) ?? 0;
    if (!w) continue;
    const inHead = head.includes(` ${t}`);
    const inPage = page.includes(` ${t}`);
    const count = body.split(` ${t}`).length - 1;
    if (inHead || inPage || count) hits++;
    score += w * ((inHead ? 3 : 0) + (inPage ? 1.5 : 0) + Math.min(count, 3));
  }
  // Needs at least two different words of the question (or one, if the
  // question is a single word) so one stray word like "today" doesn't answer.
  const need = toks.length >= 2 ? 2 : 1;
  if (hits < need) return 0;
  return score * (1 + hits / Math.max(3, toks.length));
}

function excerpt(text: string, toks: string[]) {
  const raw = text.match(/[^.!?]+[.!?]+/g) ?? [text];
  const sentences = raw.filter((x, i) => raw.findIndex((y) => y.trim() === x.trim()) === i);
  const scored = sentences.map((s, i) => ({ s: s.trim(), i, n: toks.filter((t) => s.toLowerCase().includes(t)).length }));
  const best = scored.filter((x) => x.n > 0).sort((a, b) => b.n - a.n).slice(0, 3).sort((a, b) => a.i - b.i);
  const picked = (best.length ? best : scored.slice(0, 3)).map((x) => x.s).join(" ");
  return picked.length > 600 ? picked.slice(0, 600).replace(/\s+\S*$/, "") + "…" : picked;
}

export type AssistantReply =
  | { kind: "answer"; title: string; text: string; links: AssistantLink[]; related: { id: string; q: string }[] }
  | { kind: "none"; related: { id: string; q: string }[] };

const rel = (es: AssistantEntry[]) => es.map((e) => ({ id: e.id, q: e.q }));

export async function answerQuestion(question: string): Promise<AssistantReply> {
  const curated = matchQuestion(question);
  // Questions about what's for sale right now come from live listings.
  const live = await liveListingAnswer(question);
  if (live) return { kind: "answer", title: live.title, text: live.text, links: live.links, related: [] };
  const bestCurated = curated[0];
  const index = await getSiteIndex();
  const toks = tokens(question);
  const idf = idfFor(index);
  const ranked = toks.length
    ? index
        .map((s) => ({ s, score: scoreSection(s, toks, idf) }))
        .filter((x) => x.score > 0)
        .sort((a, b) => b.score - a.score)
    : [];
  const bestSite = ranked[0];

  // Hand-written entries win when they clearly match; otherwise the best
  // page section, if it matches well enough.
  if (bestCurated && (bestCurated.score >= 4 || (bestCurated.score >= 2 && (!bestSite || bestSite.score < 18)))) {
    const e = bestCurated.entry;
    const links = [...(e.links ?? [])];
    if (bestSite && bestSite.score >= 9 && !links.some((l) => l.href === bestSite.s.href)) {
      links.push({ href: bestSite.s.href, label: `More on “${bestSite.s.page}”` });
    }
    return { kind: "answer", title: e.q, text: e.a, links: links.slice(0, 3), related: rel(curated.slice(1, 3).filter((m) => m.score >= 2).map((m) => m.entry)) };
  }
  if (bestSite && bestSite.score >= 6) {
    const s = bestSite.s;
    const more = ranked.find((x) => x.s.href !== s.href && x.score >= bestSite.score * 0.6);
    const links: AssistantLink[] = [{ href: s.href, label: `Read more: ${s.page}` }];
    if (more) links.push({ href: more.s.href, label: more.s.page });
    return { kind: "answer", title: s.heading, text: excerpt(s.text, toks), links, related: rel(curated.slice(0, 2).map((m) => m.entry)) };
  }
  return { kind: "none", related: rel(curated.slice(0, 2).map((m) => m.entry)) };
}
