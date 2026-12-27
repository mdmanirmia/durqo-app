"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { currentOwnerId, type PassportVisibility } from "@/lib/passport";

const ALLOWED: PassportVisibility[] = ["private", "signed_in", "public"];

// Step 8 (26 Dec 2026): the owner chooses who can open the Business Passport.
export async function setPassportVisibility(listingId: string, visibility: PassportVisibility) {
  if (!ALLOWED.includes(visibility)) return { ok: false, error: "Choose who can see it." };
  const supabase = await createClient();
  if (!supabase) return { ok: false, error: "Not available right now." };
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Please log in again." };
  const admin = createAdminClient();
  if (!admin) return { ok: false, error: "Not available right now." };
  const [{ data: l }, { data: owners }] = await Promise.all([
    admin.from("listings").select("seller_id, slug").eq("id", listingId).maybeSingle(),
    admin.from("passport_owners").select("owner_no, user_id, until").eq("listing_id", listingId),
  ]);
  // Step 21: after a sale on Durqo, the new owner decides (the old owner no longer can).
  if (!l || currentOwnerId(owners ?? [], l.seller_id as string) !== user.id) return { ok: false, error: "Listing not found." };
  const { error } = await admin
    .from("listing_passports")
    .upsert({ listing_id: listingId, visibility, updated_at: new Date().toISOString() }, { onConflict: "listing_id" });
  if (error) return { ok: false, error: "Couldn't save. Please try again." };
  revalidatePath(`/dashboard/seller/listings/${listingId}/edit`);
  if (l.slug) revalidatePath(`/passport/${l.slug}`);
  return { ok: true };
}
