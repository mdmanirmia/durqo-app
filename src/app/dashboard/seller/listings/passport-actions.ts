"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { logActivity } from "@/lib/admin-activity";

// 28 Dec 2026 (owner): every Business Passport is public. Sellers can't hide
// it; only a Durqo admin can hide one (and show it again).
export async function setPassportHidden(listingId: string, hidden: boolean, reason = "") {
  const actor = await requireAdmin();
  const admin = createAdminClient();
  if (!admin) return { ok: false, error: "Not available right now." };
  const { data: l } = await admin.from("listings").select("slug, title").eq("id", listingId).maybeSingle();
  if (!l) return { ok: false, error: "Listing not found." };
  const { error } = await admin.from("listing_passports").upsert(
    {
      listing_id: listingId,
      visibility: hidden ? "private" : "public",
      hidden_by: hidden ? actor.id : null,
      hidden_reason: hidden ? reason.trim().slice(0, 300) || null : null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "listing_id" }
  );
  if (error) return { ok: false, error: "Couldn't save. Please try again." };
  await logActivity(admin, {
    kind: hidden ? "passport_hidden" : "passport_shown",
    actorId: actor.id,
    actorName: actor.full_name,
    subjectType: "listing",
    subjectId: listingId,
    subjectLabel: (l.title as string) ?? null,
    title: hidden ? "Business Passport hidden" : "Business Passport shown again",
    details: hidden && reason.trim() ? reason.trim().slice(0, 300) : undefined,
    link: `/dashboard/admin/listings/${listingId}/edit`,
  });
  revalidatePath(`/dashboard/admin/listings/${listingId}/edit`);
  revalidatePath(`/dashboard/seller/listings/${listingId}/edit`);
  if (l.slug) {
    revalidatePath(`/passport/${l.slug}`);
    revalidatePath(`/listing/${l.slug}`);
  }
  return { ok: true };
}
