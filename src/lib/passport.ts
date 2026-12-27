// Step 8 (26 Dec 2026): Business Passport (basic). One page per business:
// what Durqo checked, how and when, plus a dated timeline. Built only from
// records Durqo holds; nothing typed by hand, nothing estimated.

import { CHECK_LABELS, methodLabel, type CheckType } from "@/lib/verification";

export type PassportVisibility = "private" | "signed_in" | "public";

export const VISIBILITY_LABEL: Record<PassportVisibility, string> = {
  private: "Only me (and Durqo)",
  signed_in: "Signed-in Durqo members",
  public: "Anyone with the link",
};

/** Who may open a Passport. The owner and Durqo admins always can. */
export function canViewPassport(
  visibility: PassportVisibility | null | undefined,
  viewer: { id: string | null; isAdmin: boolean },
  ownerId: string
): boolean {
  if (viewer.isAdmin) return true;
  if (viewer.id && viewer.id === ownerId) return true;
  const v = visibility ?? "private";
  if (v === "public") return true;
  if (v === "signed_in") return !!viewer.id;
  return false;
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

export type TimelineItem = { at: string; text: string; kind: "listing" | "check" | "connection" | "sale" };

const checkName = (t: string) => CHECK_LABELS[t as CheckType] ?? t;

export function buildTimeline(input: {
  listedAt: string;
  checks: PassportCheckRow[];
  connections: { label: string; connectedAt: string | null }[];
  soldOnDurqoAt: string | null;
  now: number;
}): TimelineItem[] {
  const out: TimelineItem[] = [{ at: input.listedAt, text: "Listed on Durqo", kind: "listing" }];
  for (const c of input.checks) {
    if (c.verified_at && c.status !== "rejected") {
      const how = methodLabel(c.method);
      out.push({ at: c.verified_at, text: `${checkName(c.check_type)} checked by Durqo${how ? ` (${how})` : ""}`, kind: "check" });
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
  if (input.soldOnDurqoAt) out.push({ at: input.soldOnDurqoAt, text: "Sold on Durqo", kind: "sale" });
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
