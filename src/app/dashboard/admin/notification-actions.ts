"use server";

// Dec 13, 2026 ("admin er portal e o notification thakbe, check korbe and
// approve korbe"): data for the admin portal's notification bell
// (AdminNotificationsBell). Admin-only; uses the service-role client.

import { requireAdmin } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { listActivity, type ActivityRow } from "@/lib/admin-activity";
import type { OpenActionRequest } from "./listings/ActionRequiredDialog";

export interface AdminNotifListing {
  listingId: string;
  title: string;
  slug: string;
  status: string;
  sellerName: string;
  price: number;
  // Dec 25, 2026: seller ticked "Feature this listing" ($5 / 7 days) when submitting.
  featuredRequested?: boolean;
}

export interface AdminNotifications {
  // Seller clicked "I've made the changes": admin needs to check.
  responded: (AdminNotifListing & { request: OpenActionRequest })[];
  // New listings waiting for review (no open Action required).
  inReview: (AdminNotifListing & { createdAt: string })[];
  // Action required sent, seller hasn't answered yet.
  waiting: (AdminNotifListing & { request: OpenActionRequest })[];
  // Resolved in the last 7 days (published again, approved, rejected...).
  recent: (AdminNotifListing & { resolvedAt: string; reason: string; previousStatus: string | null })[];
  // Dec 17, 2026: sellers who changed their legal name themselves in the
  // last 14 days (legal_name_changes, migration 077).
  legalNames: LegalNameChangeNotif[];
}

export interface LegalNameChangeNotif {
  id: string;
  userId: string;
  sellerName: string;
  oldName: string | null;
  newName: string | null;
  createdAt: string;
  verificationStatus: string;
}

async function getLegalNameChanges(admin: NonNullable<ReturnType<typeof createAdminClient>>): Promise<LegalNameChangeNotif[]> {
  const since = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString();
  const { data: rows } = await admin
    .from("legal_name_changes")
    .select("id, user_id, old_name, new_name, created_at")
    .gte("created_at", since)
    .order("created_at", { ascending: false })
    .limit(20);
  if (!rows?.length) return [];
  const ids = [...new Set(rows.map((r) => r.user_id as string))];
  const { data: profiles } = await admin.from("profiles").select("id, full_name, verification_status").in("id", ids);
  const byId = new Map((profiles ?? []).map((p) => [p.id as string, p]));
  return rows.map((r) => {
    const p = byId.get(r.user_id as string);
    return {
      id: r.id as string,
      userId: r.user_id as string,
      sellerName: (p?.full_name as string | null) || "Seller",
      oldName: (r.old_name as string | null) ?? null,
      newName: (r.new_name as string | null) ?? null,
      createdAt: r.created_at as string,
      verificationStatus: (p?.verification_status as string | null) ?? "unverified",
    };
  });
}

export async function getAdminNotifications(): Promise<AdminNotifications> {
  await requireAdmin();
  const admin = createAdminClient();
  const empty: AdminNotifications = { responded: [], inReview: [], waiting: [], recent: [], legalNames: [] };
  if (!admin) return empty;
  const legalNames = await getLegalNameChanges(admin);

  const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const [{ data: open }, { data: pending }, { data: resolved }] = await Promise.all([
    admin
      .from("listing_action_requests")
      .select("id, listing_id, items, message, created_at, last_emailed_at, follow_ups, seller_responded_at, seller_response, previous_status")
      .is("resolved_at", null)
      .order("created_at", { ascending: false }),
    admin.from("listings").select("id, created_at").eq("status", "pending_review").order("created_at", { ascending: false }).limit(50),
    admin
      .from("listing_action_requests")
      .select("listing_id, resolved_at, resolved_reason, previous_status")
      .not("resolved_at", "is", null)
      .gte("resolved_at", since)
      .order("resolved_at", { ascending: false })
      .limit(20),
  ]);

  const openByListing = new Map((open ?? []).map((r) => [r.listing_id as string, r]));
  const listingIds = [
    ...new Set([
      ...(open ?? []).map((r) => r.listing_id as string),
      ...(pending ?? []).map((l) => l.id as string),
      ...(resolved ?? []).map((r) => r.listing_id as string),
    ]),
  ];
  if (listingIds.length === 0) return { ...empty, legalNames };

  const { data: listings } = await admin.from("listings").select("id, title, slug, status, price, seller_id, featured_requested").in("id", listingIds);
  const sellerIds = [...new Set((listings ?? []).map((l) => l.seller_id as string))];
  const { data: sellers } = sellerIds.length ? await admin.from("profiles").select("id, full_name").in("id", sellerIds) : { data: [] };
  const sellerName = new Map((sellers ?? []).map((s) => [s.id as string, (s.full_name as string | null) ?? "Seller"]));
  const byId = new Map(
    (listings ?? []).map((l) => [
      l.id as string,
      {
        listingId: l.id as string,
        title: (l.title as string) || "Untitled listing",
        slug: l.slug as string,
        status: l.status as string,
        sellerName: sellerName.get(l.seller_id as string) ?? "Seller",
        price: Number(l.price ?? 0),
        featuredRequested: Boolean(l.featured_requested),
      },
    ])
  );

  const toRequest = (r: NonNullable<typeof open>[number]): OpenActionRequest => {
    const followUps = Array.isArray(r.follow_ups) ? (r.follow_ups as { at: string }[]) : [];
    return {
      id: r.id as string,
      items: (r.items as string[] | null) ?? [],
      message: (r.message as string | null) ?? "",
      createdAt: r.created_at as string,
      lastEmailedAt: (r.last_emailed_at as string | null) ?? null,
      followUpCount: followUps.length,
      lastFollowUpAt: followUps.length ? followUps[followUps.length - 1].at : null,
      sellerRespondedAt: (r.seller_responded_at as string | null) ?? null,
      sellerResponse: (r.seller_response as string | null) ?? null,
      previousStatus: (r.previous_status as string | null) ?? null,
    };
  };

  const responded: AdminNotifications["responded"] = [];
  const waiting: AdminNotifications["waiting"] = [];
  for (const r of open ?? []) {
    const l = byId.get(r.listing_id as string);
    if (!l) continue;
    (r.seller_responded_at ? responded : waiting).push({ ...l, request: toRequest(r) });
  }
  responded.sort((a, b) => (b.request.sellerRespondedAt ?? "").localeCompare(a.request.sellerRespondedAt ?? ""));

  const inReview = (pending ?? [])
    .filter((p) => !openByListing.has(p.id as string))
    .map((p) => byId.get(p.id as string) && { ...byId.get(p.id as string)!, createdAt: p.created_at as string })
    .filter(Boolean) as AdminNotifications["inReview"];

  const seenRecent = new Set<string>();
  const recent = (resolved ?? [])
    .filter((r) => {
      const id = r.listing_id as string;
      if (seenRecent.has(id) || openByListing.has(id)) return false;
      seenRecent.add(id);
      return byId.has(id);
    })
    .map((r) => ({
      ...byId.get(r.listing_id as string)!,
      resolvedAt: r.resolved_at as string,
      reason: (r.resolved_reason as string | null) ?? "",
      previousStatus: (r.previous_status as string | null) ?? null,
    }));

  return { responded, inReview, waiting, recent, legalNames };
}

// Dec 17, 2026: the bell's History tab (admin_activity, migration 078).
export async function getAdminActivity(limit = 40): Promise<ActivityRow[]> {
  await requireAdmin();
  const admin = createAdminClient();
  if (!admin) return [];
  return listActivity(admin, Math.min(Math.max(limit, 1), 200));
}
