import "server-only";
import { Resend } from "resend";

// Optional transactional email — degrades gracefully (logs + skips) until
// RESEND_API_KEY is set, the same null-guard pattern used for Stripe
// (src/lib/stripe.ts) and the Supabase admin client elsewhere in this
// codebase, so the app keeps building/running without it.
//
// Get a free key at https://resend.com. Until a sending domain is verified
// there, EMAIL_FROM must stay on their shared onboarding@resend.dev
// address — which only delivers to the Resend account's own verified
// email, a sandbox limitation on Resend's side, not a bug here. See
// .env.example.
const resend = process.env.RESEND_API_KEY ? new Resend(process.env.RESEND_API_KEY) : null;
const FROM = process.env.EMAIL_FROM || "Durqo <onboarding@resend.dev>";

// Sep 2026 email-notifications build: every admin-facing notification
// (new seller account, listing update, purchase, contact form) goes to this
// one fixed inbox rather than a dynamically-resolved list of admin users —
// that's what was actually requested, and it keeps delivery working even if
// no `profiles.role = "admin"` row exists yet. submitVerification() below in
// dashboard/seller/verification/actions.ts predates this and still resolves
// admin emails dynamically; that's left as-is since it's a different,
// already-shipped flow, not part of this pass.
export const ADMIN_EMAIL = "support@durqo.com";
// Test environment: every email goes only to the owner (src/lib/test-env.ts).
import { redirectForTest } from "@/lib/test-env";

export async function sendEmail(
  to: string | string[],
  subject: string,
  html: string,
  replyTo?: string | string[],
  headers?: Record<string, string>
): Promise<{ sent: boolean }> {
  if (!resend) {
    console.warn(`[email] RESEND_API_KEY not set - skipping "${subject}" to`, to);
    return { sent: false };
  }
  ({ to, subject, html } = redirectForTest({ to, subject, html }));
  try {
    const { error } = await resend.emails.send({ from: FROM, to, subject, html, ...(replyTo ? { replyTo } : {}), ...(headers ? { headers } : {}) });
    if (error) {
      console.error("[email] send failed:", error);
      return { sent: false };
    }
    return { sent: true };
  } catch (err) {
    console.error("[email] send threw:", err);
    return { sent: false };
  }
}

// Dec 25, 2026: bulk sends (new-listing alerts). Resend's batch endpoint
// takes up to 100 emails per call; each item keeps its own recipient so
// nobody sees anyone else's address. Returns how many went out per chunk.
export interface BatchEmail {
  to: string;
  subject: string;
  html: string;
  headers?: Record<string, string>;
}

export async function sendEmailBatch(items: BatchEmail[]): Promise<{ sent: string[]; failed: string[] }> {
  const out = { sent: [] as string[], failed: [] as string[] };
  if (!resend) {
    console.warn(`[email] RESEND_API_KEY not set - skipping batch of ${items.length}`);
    out.failed.push(...items.map((i) => i.to));
    return out;
  }
  for (let i = 0; i < items.length; i += 100) {
    const chunk = items.slice(i, i + 100);
    try {
      const { error } = await resend.batch.send(chunk.map((orig) => redirectForTest(orig)).map((c) => ({ from: FROM, to: c.to, subject: c.subject, html: c.html, ...(c.headers ? { headers: c.headers } : {}) })));
      if (error) {
        console.error("[email] batch failed:", error);
        out.failed.push(...chunk.map((c) => c.to));
      } else out.sent.push(...chunk.map((c) => c.to));
    } catch (err) {
      console.error("[email] batch threw:", err);
      out.failed.push(...chunk.map((c) => c.to));
    }
  }
  return out;
}
