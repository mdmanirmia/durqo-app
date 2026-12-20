import "server-only";
import type { createAdminClient } from "@/lib/supabase/admin";
import { sendVerificationEmail } from "@/lib/verification-email";

type AdminClient = NonNullable<ReturnType<typeof createAdminClient>>;

// Dec 19, 2026 ("1 and 2 aksathe"): many new accounts never verify their
// email. Anyone still unverified gets a fresh link + code by email:
// - "1h": 1 to 6 hours after signing up;
// - "24h": 24 to 48 hours after signing up.
// Each at most once (verification_reminders). Only accounts created from
// Dec 19, 2026, so switching this on doesn't email older signups.
const HOUR = 60 * 60 * 1000;
const RULES = [
  { kind: "1h" as const, from: 1 * HOUR, to: 6 * HOUR },
  { kind: "24h" as const, from: 24 * HOUR, to: 48 * HOUR },
];
const STARTS = Date.parse("2026-12-19T00:00:00Z");
const ORIGIN = "https://www.durqo.com";

export async function remindUnverifiedUsers(admin: AdminClient) {
  const now = Date.now();
  const due: { user: Awaited<ReturnType<AdminClient["auth"]["admin"]["listUsers"]>>["data"]["users"][number]; kind: "1h" | "24h" }[] = [];

  for (let page = 1; page <= 20; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error || !data?.users?.length) break;
    for (const u of data.users) {
      if (u.email_confirmed_at || !u.email) continue;
      const created = Date.parse(u.created_at);
      if (!(created >= STARTS)) continue;
      const age = now - created;
      const rule = RULES.find((r) => age >= r.from && age < r.to);
      if (rule) due.push({ user: u, kind: rule.kind });
    }
    if (data.users.length < 1000) break;
  }
  if (!due.length) return { reminded: 0 };

  const { data: sentRows } = await admin
    .from("verification_reminders")
    .select("user_id, kind")
    .in("user_id", due.map((d) => d.user.id));
  const already = new Set((sentRows ?? []).map((r) => `${r.user_id}:${r.kind}`));

  let reminded = 0;
  for (const { user, kind } of due) {
    if (already.has(`${user.id}:${kind}`)) continue;
    // Claim first so overlapping runs can't send twice.
    const { error: claimErr } = await admin.from("verification_reminders").insert({ user_id: user.id, kind });
    if (claimErr) continue;
    try {
      if (await sendVerificationEmail(admin, user, ORIGIN, kind)) reminded++;
      else await admin.from("verification_reminders").delete().eq("user_id", user.id).eq("kind", kind);
    } catch (err) {
      console.error("[verify-reminders] failed for", user.id, err);
      await admin.from("verification_reminders").delete().eq("user_id", user.id).eq("kind", kind);
    }
  }
  return { reminded };
}
