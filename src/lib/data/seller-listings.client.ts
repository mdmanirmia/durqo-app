"use client";

import { createClient } from "@/lib/supabase/client";

export interface SellerListingRow {
  id: string;
  slug: string;
  title: string;
  categoryId: string;
  status: string;
  price: number;
  views: number;
}

export async function getMyListings(): Promise<SellerListingRow[]> {
  const supabase = createClient();
  if (!supabase) return [];
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) return [];

  const { data, error } = await supabase
    .from("listings")
    .select("id, slug, title, category_id, status, price, views")
    .eq("seller_id", userData.user.id)
    .order("created_at", { ascending: false });
  if (error || !data) return [];

  return data.map((l) => ({
    id: l.id,
    slug: l.slug,
    title: l.title,
    categoryId: l.category_id,
    status: l.status,
    price: Number(l.price),
    views: l.views,
  }));
}

// Powers the live "My Listings" nav badge in DashboardShell.tsx (2026-09-12
// fix — that badge used to be a hardcoded "3" for every seller regardless
// of how many listings they actually had). `head: true` avoids pulling back
// any rows, matching the count-only pattern already used by
// getUnreadMessageCount()/getWishlistCount().
export async function getMyListingsCount(): Promise<number> {
  const supabase = createClient();
  if (!supabase) return 0;
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) return 0;
  const { count, error } = await supabase
    .from("listings")
    .select("id", { count: "exact", head: true })
    .eq("seller_id", userData.user.id);
  if (error || count === null) return 0;
  return count;
}

// Dec 13, 2026: the seller's open admin "Action required" requests
// (listing_action_requests, RLS: seller reads only their own).
export interface MyOpenActionRequest {
  id: string;
  listingId: string;
  items: string[];
  message: string;
  createdAt: string;
  followUps: { at: string; note: string }[];
  sellerRespondedAt: string | null;
}

export async function getMyOpenActionRequests(): Promise<MyOpenActionRequest[]> {
  const supabase = createClient();
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("listing_action_requests")
    .select("id, listing_id, items, message, created_at, follow_ups, seller_responded_at")
    .is("resolved_at", null)
    .order("created_at", { ascending: false });
  if (error || !data) return [];
  return data.map((r) => ({
    id: r.id,
    listingId: r.listing_id,
    items: (r.items as string[] | null) ?? [],
    message: (r.message as string | null) ?? "",
    createdAt: r.created_at,
    followUps: Array.isArray(r.follow_ups) ? (r.follow_ups as { at: string; note: string }[]) : [],
    sellerRespondedAt: (r.seller_responded_at as string | null) ?? null,
  }));
}

// Dec 13, 2026: the seller portal's notification bell (SellerNotificationsBell).
// Open action requests with their listing's title/status.
export interface ActionNotification extends MyOpenActionRequest {
  listingTitle: string;
  listingStatus: string;
}

export async function getMyActionNotifications(): Promise<ActionNotification[]> {
  const requests = await getMyOpenActionRequests();
  if (requests.length === 0) return [];
  const supabase = createClient();
  if (!supabase) return [];
  const { data } = await supabase
    .from("listings")
    .select("id, title, status")
    .in("id", requests.map((r) => r.listingId));
  const byId = new Map((data ?? []).map((l) => [l.id as string, l]));
  return requests.map((r) => ({
    ...r,
    listingTitle: (byId.get(r.listingId)?.title as string | undefined) ?? "Your listing",
    listingStatus: (byId.get(r.listingId)?.status as string | undefined) ?? "",
  }));
}

// Dec 15, 2026: the latest rejection (with reasons) for each of the seller's
// listings (listing_rejections, migration 074). RLS limits this to the
// seller's own listings.
export interface MyListingRejection {
  listingId: string;
  reasons: string[];
  message: string;
  createdAt: string;
}

export async function getMyListingRejections(): Promise<MyListingRejection[]> {
  const supabase = createClient();
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("listing_rejections")
    .select("listing_id, reasons, message, created_at")
    .order("created_at", { ascending: false });
  if (error || !data) return [];
  const seen = new Set<string>();
  const out: MyListingRejection[] = [];
  for (const r of data) {
    const id = r.listing_id as string;
    if (seen.has(id)) continue;
    seen.add(id);
    out.push({
      listingId: id,
      reasons: (r.reasons as string[] | null) ?? [],
      message: (r.message as string | null) ?? "",
      createdAt: r.created_at as string,
    });
  }
  return out;
}
