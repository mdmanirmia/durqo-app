import "server-only";
import type { createAdminClient } from "@/lib/supabase/admin";
import { sendEmail, ADMIN_EMAIL } from "@/lib/email";
import { esc, shell } from "@/lib/listing-action-email";

type AdminClient = NonNullable<ReturnType<typeof createAdminClient>>;

// Dec 19, 2026: one branded "verify your email" email for the admin
// "Resend verification" button and the automatic 1-hour / 24-hour reminders.
// It carries both a one-click link and the one-time code, which can be typed
// on durqo.com/verify-email (works in any browser, including in-app ones).

export type VerifyEmailKind = "admin" | "1h" | "24h";

function firstName(name: string) {
  const parts = (name || "there").trim().split(/\s+/);
  return parts.length > 1 && /^(md\.?|mohammad|mohammed|muhammad|mohd\.?)$/i.test(parts[0]) ? parts[1] : parts[0];
}

const COPY: Record<VerifyEmailKind, { badge: string; heading: string; intro: string; subject: string }> = {
  admin: {
    badge: "One step left",
    heading: "Verify your email to start using Durqo",
    intro: "You created a Durqo account but haven't verified your email yet.",
    subject: "Verify your email to start using Durqo",
  },
  "1h": {
    badge: "One step left",
    heading: "Finish setting up your Durqo account",
    intro: "You created a Durqo account an hour ago, but your email isn't verified yet, so you can't log in.",
    subject: "Finish setting up your Durqo account",
  },
  "24h": {
    badge: "Reminder",
    heading: "Your Durqo account is waiting",
    intro: "You signed up for Durqo yesterday but haven't verified your email yet. It takes a few seconds.",
    subject: "Your Durqo account is waiting: verify your email",
  },
};

export function renderVerifyEmail(kind: VerifyEmailKind, name: string, link: string, code: string | null, origin: string) {
  const c = COPY[kind];
  const codeBlock = code
    ? `<tr><td style="padding:4px 28px 8px;text-align:center">
          <div style="font-size:12px;line-height:18px;color:#64748B">Or enter this code at <a href="${origin}/verify-email" style="color:#047857;text-decoration:none;font-weight:700">durqo.com/verify-email</a></div>
          <div style="display:inline-block;margin-top:8px;padding:10px 18px;border-radius:12px;background:#F1F5F9;border:1px solid #E2E8F0;font-family:Menlo,Consolas,monospace;font-size:26px;letter-spacing:6px;font-weight:700;color:#0B1324">${esc(code)}</div>
        </td></tr>`
    : "";
  const body = `
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
        <tr><td style="background:#0B1324;padding:26px 28px">
          <span style="display:inline-block;padding:5px 12px;border-radius:999px;background:#D1FAE5;color:#065F46;font-size:12px;font-weight:700">${c.badge}</span>
          <div style="margin-top:14px;font-size:22px;line-height:28px;font-weight:800;color:#ffffff;letter-spacing:-.01em">${c.heading}</div>
        </td></tr>
        <tr><td style="padding:24px 28px 4px">
          <p style="margin:0 0 12px;font-size:15px;line-height:23px;color:#0F172A">Hi ${esc(firstName(name))},</p>
          <p style="margin:0 0 6px;font-size:14px;line-height:22px;color:#334155">${c.intro} Click the button below to verify it. You'll be signed in straight away.</p>
        </td></tr>
        <tr><td align="center" style="padding:22px 28px 14px">
          <a href="${link}" style="display:inline-block;background:#10B981;color:#ffffff;font-size:14px;font-weight:700;text-decoration:none;padding:13px 26px;border-radius:12px">Verify my email</a>
        </td></tr>
        ${codeBlock}
        <tr><td style="padding:10px 28px 24px;font-size:12px;line-height:18px;color:#64748B;text-align:center">Only the newest link and code work. If they have expired, log in at durqo.com and we'll send a new one.</td></tr>
        <tr><td style="padding:0 28px 26px">
          <div style="border-top:1px solid #EEF2F7;padding-top:16px;font-size:13px;line-height:20px;color:#64748B">Didn't sign up for Durqo? You can ignore this email. Questions? Reply to this email or write to <a href="mailto:support@durqo.com" style="color:#047857;text-decoration:none">support@durqo.com</a>.</div>
        </td></tr>
      </table>`;
  return {
    subject: c.subject,
    html: shell({
      tag: "Verify your email",
      body,
      footer: `You received this because this address was used to sign up on Durqo. Durqo &middot; <a href="https://www.durqo.com" style="color:#94A3B8">durqo.com</a>`,
    }),
  };
}

/** Fresh link + code for an unverified account, sent in Durqo's branded email. */
export async function sendVerificationEmail(
  admin: AdminClient,
  user: { email?: string | null; email_confirmed_at?: string | null; user_metadata?: Record<string, unknown> | null },
  origin: string,
  kind: VerifyEmailKind
): Promise<boolean> {
  if (!user.email || user.email_confirmed_at) return false;
  const { data, error } = await admin.auth.admin.generateLink({ type: "magiclink", email: user.email });
  const hashed = data?.properties?.hashed_token;
  if (error || !hashed) return false;
  const code = data?.properties?.email_otp ?? null;
  const link = `${origin}/auth/callback?token_hash=${encodeURIComponent(hashed)}&type=email`;
  const name = (user.user_metadata?.full_name as string | undefined) ?? "";
  const { subject, html } = renderVerifyEmail(kind, name, link, code, origin);
  const res = await sendEmail(user.email, subject, html, ADMIN_EMAIL);
  return res.sent;
}
