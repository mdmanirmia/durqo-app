import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendEmail } from "@/lib/email";
import { listAllAuthUsers } from "@/lib/notifications";
import { CATEGORY_MAP } from "@/lib/categories";
import { renderValuationFollowupEmail, valuationFollowupSubject } from "@/lib/valuation-followup-email";

type AdminClient = NonNullable<ReturnType<typeof createAdminClient>>;

// Dec 21, 2026 (priority 3): about 2 days after a Free Valuation, email the
// person their estimate and a link to list the business for free. Skipped
// when that email address already belongs to an account with a listing.
// One email per address, ever (valuation_followups, migration 085). Run
// every 10 minutes with the order alerts (/api/hooks/order-alerts).
const H = 60 * 60 * 1000;
const SEND_AFTER = 48 * H;
const STOP_AFTER = 7 * 24 * H;
const MAX_PER_RUN = 20;

export async function sendValuationFollowups(admin: AdminClient) {
  const now = Date.now();
  const { data: leads, error } = await admin
    .from("valuation_leads")
    .select("id, created_at, name, email, category_id, estimated_low, estimated_high, monthly_revenue, monthly_profit")
    .gte("created_at", new Date(now - STOP_AFTER).toISOString())
    .lte("created_at", new Date(now - SEND_AFTER).toISOString())
    .order("created_at", { ascending: false });
  if (error || !leads?.length) return { sent: 0, error: error?.message };
  // 1 Jan 2027: no follow-up for a valuation made with profit above revenue
  // (entered before the form checked it); that estimate isn't meaningful.
  for (let i = leads.length - 1; i >= 0; i--) {
    if (Number(leads[i].monthly_profit ?? 0) > Number(leads[i].monthly_revenue ?? 0)) leads.splice(i, 1);
  }

  // Latest valuation per address.
  const byEmail = new Map<string, (typeof leads)[number]>();
  for (const l of leads) {
    const e = ((l.email as string | null) ?? "").trim().toLowerCase();
    if (e && !byEmail.has(e)) byEmail.set(e, l);
  }
  if (!byEmail.size) return { sent: 0 };

  const { data: done } = await admin.from("valuation_followups").select("email").in("email", [...byEmail.keys()]);
  const doneSet = new Set((done ?? []).map((d) => d.email as string));
  const due = [...byEmail.entries()].filter(([e]) => !doneSet.has(e)).slice(0, MAX_PER_RUN);
  if (!due.length) return { sent: 0 };

  // Which of these addresses have an account, and does it have a listing?
  const userIdByEmail = new Map<string, string>();
  for (const u of await listAllAuthUsers(admin)) {
    const e = (u.email ?? "").trim().toLowerCase();
    if (e) userIdByEmail.set(e, u.id);
  }
  const accountIds = due.map(([e]) => userIdByEmail.get(e)).filter((id): id is string => !!id);
  const { data: withListings } = accountIds.length
    ? await admin.from("listings").select("seller_id").in("seller_id", accountIds)
    : { data: [] as { seller_id: string }[] };
  const hasListing = new Set((withListings ?? []).map((r) => r.seller_id as string));

  let sent = 0;
  for (const [email, lead] of due) {
    const userId = userIdByEmail.get(email);
    // Claim first so a parallel run can't send twice. Someone who already
    // listed is marked as done without an email.
    const { error: claimError } = await admin.from("valuation_followups").insert({ email, lead_id: lead.id });
    if (claimError) continue;
    if (userId && hasListing.has(userId)) continue;

    const hasAccount = !!userId;
    const msg = {
      name: ((lead.name as string | null) ?? "").trim() || "there",
      categoryName: CATEGORY_MAP[lead.category_id as string]?.name ?? "Business",
      low: Number(lead.estimated_low),
      high: Number(lead.estimated_high),
      hasAccount,
      listUrl: hasAccount ? "https://www.durqo.com/dashboard/seller/listings/new" : "https://www.durqo.com/register?as=seller",
    };
    const { sent: ok } = await sendEmail(email, valuationFollowupSubject(msg), renderValuationFollowupEmail(msg));
    if (!ok) {
      await admin.from("valuation_followups").delete().eq("email", email);
      continue;
    }
    sent++;
  }
  return { sent };
}
