import "server-only";
import type { createAdminClient } from "@/lib/supabase/admin";
import { sendEmail, ADMIN_EMAIL } from "@/lib/email";
import { ADMIN_DECISION_DAYS, SELLER_RESPONSE_HOURS } from "@/lib/risk";

type AdminClient = NonNullable<ReturnType<typeof createAdminClient>>;

// Step 10 (26 Dec 2026): time limits on Transfer Room disputes.
//  - Seller didn't answer within 72 hours: tell the admin it's theirs to decide now.
//  - Still not decided after 5 days: remind the admin.
// Each notice is sent once per issue (recorded in durqo_events).
export async function enforceDisputeDeadlines(admin: AdminClient) {
  const now = Date.now();
  const { data: issues } = await admin
    .from("asset_transfer_issues")
    .select("id, room_id, status, seller_response, created_at")
    .neq("status", "resolved");
  if (!issues?.length) return { sent: 0 };
  const { data: done } = await admin.from("durqo_events").select("data").in("event", ["dispute_deadline_notice"]);
  const sentKeys = new Set((done ?? []).map((d) => `${(d.data as { kind?: string; issue?: string })?.kind}:${(d.data as { issue?: string })?.issue}`));
  let sent = 0;
  for (const i of issues) {
    const age = now - new Date(i.created_at as string).getTime();
    const link = `https://www.durqo.com/dashboard/admin/transfers/${i.room_id}`;
    if (!i.seller_response && age > SELLER_RESPONSE_HOURS * 3600000 && !sentKeys.has(`no_answer:${i.id}`)) {
      await sendEmail(ADMIN_EMAIL, "Dispute: the seller did not answer in 72 hours", `<p>A buyer's reported issue got no answer from the seller within 72 hours. Please review and decide.</p><p><a href="${link}">Open the transfer</a></p>`);
      await admin.from("durqo_events").insert({ event: "dispute_deadline_notice", data: { kind: "no_answer", issue: i.id } });
      sent++;
    }
    if (age > ADMIN_DECISION_DAYS * 86400000 && !sentKeys.has(`admin_overdue:${i.id}`)) {
      await sendEmail(ADMIN_EMAIL, `Dispute waiting ${ADMIN_DECISION_DAYS} days for a decision`, `<p>A Transfer Room issue has been open for ${ADMIN_DECISION_DAYS} days. The buyer's money is still held. Please decide.</p><p><a href="${link}">Open the transfer</a></p>`);
      await admin.from("durqo_events").insert({ event: "dispute_deadline_notice", data: { kind: "admin_overdue", issue: i.id } });
      sent++;
    }
  }
  return { sent };
}
