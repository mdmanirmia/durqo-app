"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { cleanPrefs } from "@/lib/alert-preferences";
import { CATEGORIES } from "@/lib/categories";

// Step 1 (CASL), Dec 26, 2026: the signed-in person turns marketing emails
// on or off from Account settings. Written by the server so the time and
// source are recorded (users can't change these columns directly, migration 100).
export async function setMarketingConsent(on: boolean) {
  const supabase = await createClient();
  if (!supabase) return { ok: false };
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false };
  const admin = createAdminClient();
  if (!admin) return { ok: false };
  const { error } = await admin
    .from("profiles")
    .update({
      marketing_consent: on,
      marketing_consent_at: new Date().toISOString(),
      marketing_consent_source: "account_settings",
      // Turning emails back on also clears an earlier unsubscribe.
      listing_alerts_opt_out: !on,
    })
    .eq("id", user.id);
  revalidatePath("/dashboard/buyer/account");
  revalidatePath("/dashboard/seller/account");
  return { ok: !error };
}

// Step 9 (Dec 26, 2026): what the daily new-listing email should include.
export async function saveAlertPreferences(input: { categoryIds: string[]; minPrice: number | null; maxPrice: number | null; earningOnly: boolean }) {
  const supabase = await createClient();
  if (!supabase) return { ok: false };
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false };
  const admin = createAdminClient();
  if (!admin) return { ok: false };
  const p = cleanPrefs(input, CATEGORIES.map((c) => c.id));
  const { error } = await admin.from("buyer_alert_preferences").upsert(
    { user_id: user.id, category_ids: p.categoryIds, min_price: p.minPrice, max_price: p.maxPrice, earning_only: p.earningOnly, updated_at: new Date().toISOString() },
    { onConflict: "user_id" }
  );
  revalidatePath("/dashboard/buyer/account");
  revalidatePath("/dashboard/seller/account");
  return { ok: !error };
}
