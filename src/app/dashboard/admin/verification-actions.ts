"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { logActivity } from "@/lib/admin-activity";
import {
  CHECK_LABELS,
  DEFAULT_VALIDITY_DAYS,
  METHODS_AVAILABLE_NOW,
  REVENUE_STATUS_LABELS,
  methodLabel,
  type CheckType,
  type RevenueStatus,
} from "@/lib/verification";

// Listing verification framework: admin-only actions (Dec 26, 2026).
// Every decision is a new history row (listing_verifications) plus an
// audit event written by the database, and an Activity History entry.
// Only admins (requireAdmin, checked against the database on each call)
// can record or end a check; users have no access to these tables.

const TYPES: CheckType[] = ["ownership", "revenue", "profit", "traffic"];

async function context(listingId: string) {
  const actor = await requireAdmin();
  const admin = createAdminClient();
  if (!admin) throw new Error("Admin data source unavailable.");
  const { data: listing } = await admin.from("listings").select("id, title, slug").eq("id", listingId).maybeSingle();
  if (!listing) throw new Error("Listing not found.");
  return { actor, admin, listing };
}

function refresh(slug: string | null, listingId: string) {
  revalidatePath(`/dashboard/admin/listings/${listingId}/edit`);
  revalidatePath("/dashboard/admin/listings");
  if (slug) revalidatePath(`/listing/${slug}`);
  revalidatePath("/buy");
  revalidatePath("/");
}

export type RecordCheckInput = {
  listingId: string;
  type: CheckType;
  method: string;
  assetControl?: boolean;
  rightToSell?: boolean;
  periodStart?: string;
  periodEnd?: string;
  publicSummary?: string;
  internalNotes?: string;
  validDays?: number;
  // Ownership: the admin confirmed the connected Analytics property belongs to this website.
  gaPropertyMatches?: boolean;
};

export async function recordListingCheck(input: RecordCheckInput) {
  const { actor, admin, listing } = await context(input.listingId);
  if (!TYPES.includes(input.type)) throw new Error("Unknown check.");

  // 26 Dec 2026 (owner decision): every check comes from a connected source.
  // Only the methods that exist today can be recorded (no documents or screenshots).
  if (!METHODS_AVAILABLE_NOW[input.type].includes(input.method)) {
    throw new Error(
      input.type === "revenue"
        ? "Income is verified only from a connected income source (Stripe arrives with Step 13). Until then it shows as reported by the seller."
        : input.type === "profit"
          ? "Profit is shown as reported by the seller; expenses cannot be connected."
          : "Choose how this was checked."
    );
  }

  let ownershipSummary: string | null = null;
  if (input.type === "ownership" || input.type === "traffic") {
    // The seller signed in with Google and connected the property (listing_ga_connections).
    const { data: conn } = await admin
      .from("listing_ga_connections")
      .select("status, ga_property_id")
      .eq("listing_id", listing.id)
      .maybeSingle();
    if (!conn || conn.status !== "active" || !conn.ga_property_id) {
      throw new Error("This check needs an active Google Analytics connection on this listing. Ask the seller to connect or reconnect it.");
    }
    if (!input.gaPropertyMatches) {
      throw new Error("Confirm that the connected Analytics property belongs to this listing's website.");
    }
    if (input.type === "ownership" && !input.rightToSell) {
      throw new Error("Confirm that nothing suggests another owner, licence or platform rule blocks the sale.");
    }
    ownershipSummary =
      input.type === "ownership"
        ? "The seller connected this website's Google Analytics, showing they control the site."
        : "Visitors read from the website's Google Analytics, connected by the seller.";
  }
  let periodStart: string | null = null;
  let periodEnd: string | null = null;
  if (input.type !== "ownership") {
    if (!input.periodStart || !input.periodEnd) throw new Error("Enter the first and last month checked.");
    periodStart = `${input.periodStart.slice(0, 7)}-01`;
    const [y, m] = input.periodEnd.slice(0, 7).split("-").map(Number);
    periodEnd = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10); // last day of that month
    if (periodEnd < periodStart) throw new Error("The last month is before the first month.");
  }

  const days = Math.min(Math.max(Math.round(input.validDays ?? DEFAULT_VALIDITY_DAYS[input.type]), 1), 730);
  // Financial checks run from the end of the period checked, not today.
  const base = periodEnd && input.type !== "traffic" ? new Date(`${periodEnd}T23:59:59Z`) : new Date();
  const expiresAt = new Date(base.getTime() + days * 86400000).toISOString();

  const { error } = await admin.from("listing_verifications").insert({
    listing_id: listing.id,
    check_type: input.type,
    status: "verified",
    source_kind: "connected_source",
    provider: input.method === "ga4_connected" ? "ga4" : input.method === "stripe_connected" ? "stripe" : null,
    method: input.method,
    asset_control: input.type === "ownership" ? true : null,
    right_to_sell: input.type === "ownership" ? true : null,
    period_start: periodStart,
    period_end: periodEnd,
    public_summary: input.publicSummary?.trim().slice(0, 240) || ownershipSummary,
    internal_notes: input.internalNotes?.trim().slice(0, 2000) || null,
    verified_by: actor.id,
    expires_at: expiresAt,
  });
  if (error) throw new Error(error.message);

  await logActivity(admin, {
    kind: "listing_check_verified",
    actorId: actor.id,
    actorName: actor.full_name,
    subjectType: "listing",
    subjectId: listing.id,
    subjectLabel: listing.title,
    title: `${CHECK_LABELS[input.type]} verified`,
    details: [methodLabel(input.method), periodStart && periodEnd ? `${periodStart} to ${periodEnd}` : "", `valid ${days} days`]
      .filter(Boolean)
      .join(" · "),
    link: `/dashboard/admin/listings/${listing.id}/edit`,
  });
  refresh(listing.slug, listing.id);
}

export async function endListingCheck(listingId: string, verificationId: string, reason: string) {
  const { actor, admin, listing } = await context(listingId);
  const why = reason.trim();
  if (why.length < 5) throw new Error("Write a short reason.");
  const { data: row, error } = await admin
    .from("listing_verifications")
    .update({ status: "revoked", ended_reason: `${why} (by ${actor.full_name ?? "admin"})`.slice(0, 500) })
    .eq("id", verificationId)
    .eq("listing_id", listingId)
    .eq("status", "verified")
    .select("check_type")
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!row) throw new Error("This check is no longer active.");

  await logActivity(admin, {
    kind: "listing_check_ended",
    actorId: actor.id,
    actorName: actor.full_name,
    subjectType: "listing",
    subjectId: listing.id,
    subjectLabel: listing.title,
    title: `${CHECK_LABELS[row.check_type as CheckType]} check revoked`,
    details: why,
    link: `/dashboard/admin/listings/${listing.id}/edit`,
  });
  refresh(listing.slug, listing.id);
}

export async function setRevenueStatus(listingId: string, status: RevenueStatus | null) {
  const { actor, admin, listing } = await context(listingId);
  if (status !== null && !["revenue", "pre_revenue", "not_disclosed"].includes(status)) throw new Error("Unknown status.");
  const { error } = await admin
    .from("listings")
    .update({ revenue_status: status, revenue_status_set_at: new Date().toISOString(), revenue_status_set_by: actor.id })
    .eq("id", listingId);
  if (error) throw new Error(error.message);
  await logActivity(admin, {
    kind: "listing_revenue_status_set",
    actorId: actor.id,
    actorName: actor.full_name,
    subjectType: "listing",
    subjectId: listing.id,
    subjectLabel: listing.title,
    title: `Revenue status: ${status ? REVENUE_STATUS_LABELS[status] : "not set"}`,
    link: `/dashboard/admin/listings/${listing.id}/edit`,
  });
  refresh(listing.slug, listing.id);
}
