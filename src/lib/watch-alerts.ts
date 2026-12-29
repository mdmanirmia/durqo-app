// Step 19 (Dec 26, 2026): reasons to come back. Pure rules, shared by the
// sender and the tests.
//
// Saved-listing alerts: when a business someone saved drops in price or is
// sold, they get one email. A price change waits SETTLE_MINUTES so a seller
// who types a wrong price and fixes it straight away doesn't trigger an
// email. Changes older than MAX_AGE_DAYS are dropped without an email (for
// example ones recorded while this feature wasn't running yet).

export const SETTLE_MINUTES = 60;
export const MAX_AGE_DAYS = 3;
export const REPEAT_DAYS = 7; // at most one price-drop email per listing per person per week
export const MIN_DROP_PCT = 1; // smaller cuts aren't worth an email

export type PriceChange = { old_price: number | null; new_price: number | null; new_status: string | null; changed_at: string };
export type WatchAlert = { kind: "sold" } | { kind: "price_drop"; from: number; to: number; pct: number };

// What to tell people, given the waiting changes (oldest first) and the
// listing as it is now.
export function summarizeChanges(changes: PriceChange[], current: { status: string; price: number | null }): WatchAlert | null {
  if (!changes.length) return null;
  if (current.status === "sold" && changes.some((c) => c.new_status === "sold")) return { kind: "sold" };
  if (current.status !== "published") return null;
  const from = changes[0].old_price;
  const to = current.price;
  if (from == null || to == null || from <= 0 || to >= from) return null;
  const exact = ((from - to) / from) * 100;
  if (exact < MIN_DROP_PCT) return null;
  return { kind: "price_drop", from, to, pct: Math.round(exact) };
}

// Ready to process: the newest change for the listing has settled.
export function settled(changes: { changed_at: string }[], now: number) {
  if (!changes.length) return false;
  const newest = Math.max(...changes.map((c) => Date.parse(c.changed_at)));
  return now - newest >= SETTLE_MINUTES * 60_000;
}

export function tooOld(changedAt: string, now: number) {
  return now - Date.parse(changedAt) > MAX_AGE_DAYS * 86_400_000;
}

// Monthly seller report: sent from the 1st of the month at 14:00 UTC (8 pm
// in Bangladesh) about the month before; if a run is missed it still goes
// out up to the 7th.
export const REPORT_HOUR_UTC = 14;
export function reportPeriod(now: Date): { month: string; label: string; from: string; to: string } | null {
  const d = now.getUTCDate();
  if (d > 7 || (d === 1 && now.getUTCHours() < REPORT_HOUR_UTC)) return null;
  const to = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const from = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
  const month = `${from.getUTCFullYear()}-${String(from.getUTCMonth() + 1).padStart(2, "0")}`;
  const label = from.toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
  return { month, label, from: from.toISOString(), to: to.toISOString() };
}

// "+40% vs October", "same as October", or nothing when there's no base.
export function changeText(now: number, before: number, prevLabel: string) {
  if (before === 0) return now > 0 ? `new this month` : "";
  if (now === before) return `same as ${prevLabel}`;
  if (now === 0) return `down from ${before} in ${prevLabel}`;
  const pct = Math.round(((now - before) / before) * 100);
  return `${pct > 0 ? "+" : ""}${pct}% vs ${prevLabel}`;
}

export type ListingNumbers = { views: number; views_before: number; saves: number; savers_total: number; messages: number; questions: number; offers: number };

// One honest, practical tip per listing, based only on its own numbers.
export function reportTip(n: ListingNumbers, verified: boolean): string {
  if (n.views === 0) return "No one viewed it this month. Share the link on Facebook, LinkedIn or WhatsApp groups where buyers look.";
  if (!verified) return "Verified listings earn more trust. Connect your income source or send proof to get the Verified badge.";
  if (n.views >= 20 && n.messages + n.questions + n.offers === 0)
    return "People look but don't get in touch. A clear first paragraph and recent income figures usually help.";
  if (n.savers_total > 0 && n.offers === 0)
    return `${n.savers_total} ${n.savers_total === 1 ? "person has" : "people have"} saved it. A small price cut tells them by email.`;
  return "Answer messages and questions quickly; buyers often decide within a day.";
}
