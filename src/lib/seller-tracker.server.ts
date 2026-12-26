import "server-only";
import type { createAdminClient } from "@/lib/supabase/admin";
import { listAllAuthUsers } from "@/lib/notifications";
import { daysSince, sellerStage, type SellerStage } from "@/lib/seller-stages";

type AdminClient = NonNullable<ReturnType<typeof createAdminClient>>;

export type TrackerListing = {
  id: string;
  title: string;
  status: string;
  isVerified: boolean;
  actionRequired: boolean;
  gaStatus: string | null;
  openProofRequest: boolean;
  pendingVideos: number;
};

export type TrackerSeller = {
  id: string;
  name: string;
  email: string | null;
  emailConfirmed: boolean;
  country: string | null;
  signedUp: string;
  stage: SellerStage;
  lastActivity: string;
  daysQuiet: number;
  listings: TrackerListing[];
};

// Step 7 (26 Dec 2026): every seller account with its stage, listings and
// connection status, for the admin Seller Tracker.
export async function loadSellerTracker(admin: AdminClient): Promise<TrackerSeller[]> {
  const [{ data: profiles }, { data: listings }, { data: actions }, { data: ga }, { data: reqs }, { data: vids }, users] = await Promise.all([
    admin.from("profiles").select("id, full_name, role, country, created_at").neq("role", "admin"),
    admin.from("listings").select("id, title, status, seller_id, is_verified, created_at, updated_at"),
    admin.from("listing_action_requests").select("listing_id").is("resolved_at", null),
    admin.from("listing_ga_connections").select("listing_id, status"),
    admin.from("listing_verification_requests").select("listing_id").is("resolved_at", null),
    admin.from("listing_verification_videos").select("listing_id").eq("status", "pending"),
    listAllAuthUsers(admin),
  ]);
  const actionSet = new Set((actions ?? []).map((a) => a.listing_id as string));
  const gaBy = new Map((ga ?? []).map((g) => [g.listing_id as string, g.status as string]));
  const reqSet = new Set((reqs ?? []).map((r) => r.listing_id as string));
  const vidCount = new Map<string, number>();
  for (const v of vids ?? []) vidCount.set(v.listing_id as string, (vidCount.get(v.listing_id as string) ?? 0) + 1);
  const userBy = new Map(users.map((u) => [u.id, u]));

  const bySeller = new Map<string, { l: TrackerListing; updated: string }[]>();
  for (const l of listings ?? []) {
    const arr = bySeller.get(l.seller_id as string) ?? [];
    arr.push({
      updated: (l.updated_at as string) ?? (l.created_at as string),
      l: {
        id: l.id as string,
        title: (l.title as string) || "Untitled listing",
        status: l.status as string,
        isVerified: !!l.is_verified,
        actionRequired: actionSet.has(l.id as string),
        gaStatus: gaBy.get(l.id as string) ?? null,
        openProofRequest: reqSet.has(l.id as string),
        pendingVideos: vidCount.get(l.id as string) ?? 0,
      },
    });
    bySeller.set(l.seller_id as string, arr);
  }

  const out: TrackerSeller[] = [];
  for (const p of profiles ?? []) {
    const mine = bySeller.get(p.id as string) ?? [];
    // Sellers: seller accounts, plus anyone who has listed something.
    if (p.role !== "seller" && mine.length === 0) continue;
    const u = userBy.get(p.id as string);
    const last = [p.created_at as string, ...mine.map((m) => m.updated)].filter(Boolean).sort().pop() ?? (p.created_at as string);
    out.push({
      id: p.id as string,
      name: ((p.full_name as string | null) ?? "").trim() || u?.email || "Seller",
      email: u?.email ?? null,
      emailConfirmed: !!u?.email_confirmed_at,
      country: (p.country as string | null) ?? null,
      signedUp: p.created_at as string,
      stage: sellerStage(mine.map((m) => m.l)),
      lastActivity: last,
      daysQuiet: daysSince(last) ?? 0,
      listings: mine.map((m) => m.l),
    });
  }
  return out.sort((a, b) => (a.lastActivity < b.lastActivity ? 1 : -1));
}
