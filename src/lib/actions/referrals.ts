"use server";

import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { claimReferral } from "@/lib/referrals";
import { REF_COOKIE } from "@/lib/referral-config";

// Dec 21, 2026: called once by <ReferralClaimer /> when a signed-in visitor
// still has a Refer & Earn cookie. Links a newly created account to its
// referrer, then forgets the cookie.
export async function claimReferralFromCookie(): Promise<void> {
  const jar = await cookies();
  const value = jar.get(REF_COOKIE)?.value;
  if (!value) return;
  const supabase = await createClient();
  const admin = createAdminClient();
  if (!supabase || !admin) return;
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;
  try {
    const done = await claimReferral(admin, { id: user.id, created_at: user.created_at }, value);
    if (done) jar.delete(REF_COOKIE);
  } catch (err) {
    console.error("[referrals] claim failed:", err);
  }
}
