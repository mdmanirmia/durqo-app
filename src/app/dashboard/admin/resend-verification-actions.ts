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
import { sendEmail, ADMIN_EMAIL } from "@/lib/email";
import { esc, shell } from "@/lib/listing-action-email";

async function resolveOrigin(): Promise<string> {
  const hdrs = await headers();
  const host = hdrs.get("host");
  return host ? `${host.includes("localhost") ? "http" : "https"}://${host}` : "https://www.durqo.com";
}

function renderVerifyEmail(name: string, link: string) {
  const parts = (name || "there").trim().split(/\s+/);
  const first = parts.length > 1 && /^(md\.?|mohammad|mohammed|muhammad|mohd\.?)$/i.test(parts[0]) ? parts[1] : parts[0];
  const body = `
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
        <tr><td style="background:#0B1324;padding:26px 28px">
          <span style="display:inline-block;padding:5px 12px;border-radius:999px;background:#D1FAE5;color:#065F46;font-size:12px;font-weight:700">One step left</span>
          <div style="margin-top:14px;font-size:22px;line-height:28px;font-weight:800;color:#ffffff;letter-spacing:-.01em">Verify your email to start using Durqo</div>
        </td></tr>
        <tr><td style="padding:24px 28px 4px">
          <p style="margin:0 0 12px;font-size:15px;line-height:23px;color:#0F172A">Hi ${esc(first)},</p>
          <p style="margin:0 0 6px;font-size:14px;line-height:22px;color:#334155">You created a Durqo account but haven't verified your email yet. Click the button below to verify it. You'll be signed in straight away.</p>
        </td></tr>
        <tr><td align="center" style="padding:22px 28px 10px">
          <a href="${link}" style="display:inline-block;background:#10B981;color:#ffffff;font-size:14px;font-weight:700;text-decoration:none;padding:13px 26px;border-radius:12px">Verify my email</a>
        </td></tr>
        <tr><td style="padding:6px 28px 24px;font-size:12px;line-height:18px;color:#64748B;text-align:center">This link works once. If it has expired, just log in at durqo.com and we'll help you from there.</td></tr>
        <tr><td style="padding:0 28px 26px">
          <div style="border-top:1px solid #EEF2F7;padding-top:16px;font-size:13px;line-height:20px;color:#64748B">Didn't sign up for Durqo? You can ignore this email. Questions? Reply to this email or write to <a href="mailto:support@durqo.com" style="color:#047857;text-decoration:none">support@durqo.com</a>.</div>
        </td></tr>
      </table>`;
  return shell({
    tag: "Verify your email",
    body,
    footer: `You received this because this address was used to sign up on Durqo. Durqo &middot; <a href="https://www.durqo.com" style="color:#94A3B8">durqo.com</a>`,
  });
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
      const { data: linkData, error } = await admin.auth.admin.generateLink({ type: "magiclink", email: user.email });
      const hashed = linkData?.properties?.hashed_token;
      if (error || !hashed) {
        skipped++;
        continue;
      }
      const link = `${origin}/auth/callback?token_hash=${encodeURIComponent(hashed)}&type=email`;
      const name = (user.user_metadata?.full_name as string | undefined) ?? "";
      const res = await sendEmail(user.email, "Verify your email to start using Durqo", renderVerifyEmail(name, link), ADMIN_EMAIL);
      if (res.sent) sent++;
      else skipped++;
    } catch (err) {
      console.error("[admin] resendVerificationEmails failed for", id, err);
      skipped++;
    }
  }
  revalidatePath("/dashboard/admin/users");
  return { sent, skipped };
}
