// Step 8 (26 Dec 2026): Business Passport (basic). One page per business:
// what Durqo checked, how and when, plus a dated timeline. Built only from
// records Durqo holds; nothing typed by hand, nothing estimated.

import { CHECK_LABELS, methodLabel, type CheckType } from "@/lib/verification";

export type PassportVisibility = "private" | "signed_in" | "public";

export const VISIBILITY_LABEL: Record<PassportVisibility, string> = {
  private: "Hidden by Durqo",
  signed_in: "Anyone (public)",
  public: "Anyone (public)",
};

/** Who may open a Passport. 28 Dec 2026 (owner): every Passport is public;
 *  only a Durqo admin can hide one ("private"), and then only the owner and
 *  admins see it. Sellers can't change this. */
export function canViewPassport(
  visibility: PassportVisibility | null | undefined,
  viewer: { id: string | null; isAdmin: boolean },
  ownerId: string
): boolean {
  if (viewer.isAdmin) return true;
  if (viewer.id && viewer.id === ownerId) return true;
  return (visibility ?? "public") !== "private";
}

export type PassportCheckRow = {
  check_type: string;
  status: string;
  method: string | null;
  verified_at: string | null;
  expires_at: string | null;
  ended_at: string | null;
  ended_reason: string | null;
  period_start: string | null;
  period_end: string | null;
  public_summary?: string | null;
};

export type TimelineItem = { at: string; text: string; kind: "listing" | "check" | "connection" | "sale"; detail?: string };

const checkName = (t: string) => CHECK_LABELS[t as CheckType] ?? t;

export function buildTimeline(input: {
  listedAt: string;
  checks: PassportCheckRow[];
  connections: { label: string; connectedAt: string | null }[];
  soldOnDurqoAt: string | null;
  owners?: OwnerStep[];
  now: number;
}): TimelineItem[] {
  const out: TimelineItem[] = [{ at: input.listedAt, text: "Listed on Durqo", kind: "listing" }];
  for (const c of input.checks) {
    if (c.verified_at && c.status !== "rejected") {
      const how = methodLabel(c.method);
      out.push({ at: c.verified_at, text: `${checkName(c.check_type)} verified`, kind: "check", ...(how ? { detail: how } : {}) });
    }
    if (c.ended_at) {
      out.push({ at: c.ended_at, text: `${checkName(c.check_type)} check ended${c.ended_reason ? `: ${c.ended_reason}` : ""}`, kind: "check" });
    } else if (c.expires_at && new Date(c.expires_at).getTime() <= input.now && c.status === "verified") {
      out.push({ at: c.expires_at, text: `${checkName(c.check_type)} check expired and needs renewing`, kind: "check" });
    }
  }
  for (const k of input.connections) {
    if (k.connectedAt) out.push({ at: k.connectedAt, text: `${k.label} connected`, kind: "connection" });
  }
  // Step 21: each sale on Durqo names the next owner by number only.
  const handovers = (input.owners ?? []).filter((o) => o.via === "bought_on_durqo");
  for (const o of handovers) out.push({ at: o.since, text: `Sold on Durqo; Owner ${o.no} took over`, kind: "sale" });
  if (input.soldOnDurqoAt && !handovers.length) out.push({ at: input.soldOnDurqoAt, text: "Sold on Durqo", kind: "sale" });
  return out.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());
}

/** The check that counts now for each type (verified, not expired, not ended). */
export function currentChecks(checks: PassportCheckRow[], now: number): Partial<Record<CheckType, PassportCheckRow>> {
  const out: Partial<Record<CheckType, PassportCheckRow>> = {};
  for (const c of checks) {
    if (c.status !== "verified" || c.ended_at) continue;
    if (c.expires_at && new Date(c.expires_at).getTime() <= now) continue;
    const t = c.check_type as CheckType;
    const prev = out[t];
    if (!prev || new Date(c.verified_at ?? 0).getTime() > new Date(prev.verified_at ?? 0).getTime()) out[t] = c;
  }
  return out;
}

// ---------- Step 21 (Dec 26, 2026): Business Passport (full) ----------

// The chain of owners. Only numbers, dates and how the business changed
// hands: never a name, email or account of any owner.
export type OwnerStep = { no: number; since: string; until: string | null; via: "listed" | "bought_on_durqo"; certificateCode: string | null };

export function ownershipChain(
  rows: { owner_no: number; since: string; until: string | null; via: string; order_id: string | null }[],
  listing: { createdAt: string },
  certByOrder: Record<string, string> = {}
): OwnerStep[] {
  if (!rows.length) return [{ no: 1, since: listing.createdAt, until: null, via: "listed", certificateCode: null }];
  return [...rows]
    .sort((a, b) => a.owner_no - b.owner_no)
    .map((r) => ({
      no: r.owner_no,
      since: r.since,
      until: r.until,
      via: r.via === "bought_on_durqo" ? "bought_on_durqo" : "listed",
      certificateCode: r.order_id ? certByOrder[r.order_id] ?? null : null,
    }));
}

/** Who owns the business now: the newest owner on record, else the seller who listed it. */
export function currentOwnerId(rows: { owner_no: number; user_id: string; until: string | null }[], sellerId: string): string {
  const open = rows.filter((r) => !r.until).sort((a, b) => b.owner_no - a.owner_no)[0];
  return open?.user_id ?? sellerId;
}

// Monthly income read straight from connected sources, per currency, with
// missing months shown as 0 so gaps are visible.
export type IncomeSeries = { currency: string; providers: string[]; months: { month: string; amount: number }[]; total: number };

export function incomeHistory(
  points: { month: string; amount: number; currency: string; provider: string }[],
  maxMonths = 24
): IncomeSeries[] {
  const byCur = new Map<string, Map<string, number>>();
  const provs = new Map<string, Set<string>>();
  for (const p of points) {
    const cur = (p.currency || "USD").toUpperCase();
    const m = p.month.slice(0, 7);
    if (!byCur.has(cur)) byCur.set(cur, new Map());
    byCur.get(cur)!.set(m, (byCur.get(cur)!.get(m) ?? 0) + Number(p.amount || 0));
    if (!provs.has(cur)) provs.set(cur, new Set());
    provs.get(cur)!.add(p.provider);
  }
  const out: IncomeSeries[] = [];
  for (const [cur, map] of byCur) {
    const keys = [...map.keys()].sort();
    const last = keys[keys.length - 1];
    const [ly, lm] = last.split("-").map(Number);
    const firstAllowed = new Date(Date.UTC(ly, lm - maxMonths, 1));
    const first = keys[0] > firstAllowed.toISOString().slice(0, 7) ? keys[0] : firstAllowed.toISOString().slice(0, 7);
    const months: { month: string; amount: number }[] = [];
    const [fy, fm] = first.split("-").map(Number);
    for (let d = new Date(Date.UTC(fy, fm - 1, 1)); d.toISOString().slice(0, 7) <= last; d.setUTCMonth(d.getUTCMonth() + 1)) {
      const k = d.toISOString().slice(0, 7);
      months.push({ month: k, amount: Math.round((map.get(k) ?? 0) * 100) / 100 });
    }
    out.push({ currency: cur, providers: [...provs.get(cur)!].sort(), months, total: Math.round(months.reduce((a, b) => a + b.amount, 0) * 100) / 100 });
  }
  return out.sort((a, b) => b.total - a.total);
}
