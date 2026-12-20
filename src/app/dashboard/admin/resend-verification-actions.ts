"use server";

// Dec 15, 2026: admin "Resend verification" on the Users → Unverified tab.
// Supabase's own resend() needs a Turnstile token from the visitor, so
// instead this generates a fresh one-time link with the admin API and sends
// it in Durqo's branded email. The link lands on /auth/callback (token_hash
// branch), which confirms the email and signs the person in, exactly like
// the original signup link.

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendVerificationEmail } from "@/lib/verification-email";

async function resolveOrigin(): Promise<string> {
  const hdrs = await headers();
  const host = hdrs.get("host");
  return host ? `${host.includes("localhost") ? "http" : "https"}://${host}` : "https://www.durqo.com";
}

export async function resendVerificationEmails(userIds: string[]): Promise<{ sent: number; skipped: number }> {
  await requireAdmin();
  const admin = createAdminClient();
  if (!admin) throw new Error("Admin client unavailable");
  const origin = await resolveOrigin();

  let sent = 0;
  let skipped = 0;
  for (const id of (Array.isArray(userIds) ? userIds : []).slice(0, 50)) {
    try {
      const { data: lookup } = await admin.auth.admin.getUserById(id);
      const user = lookup?.user;
      if (!user?.email || user.email_confirmed_at) {
        skipped++;
        continue;
      }
      // Dec 19, 2026: shared email (link + one-time code), src/lib/verification-email.ts.
      if (await sendVerificationEmail(admin, user, origin, "admin")) sent++;
      else skipped++;
    } catch (err) {
      console.error("[admin] resendVerificationEmails failed for", id, err);
      skipped++;
    }
  }
  revalidatePath("/dashboard/admin/users");
  return { sent, skipped };
}
