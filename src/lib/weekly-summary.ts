import "server-only";
import type { createAdminClient } from "@/lib/supabase/admin";
import { sendEmail, ADMIN_EMAIL } from "@/lib/email";
import { loadHealth } from "@/lib/admin-health.server";
import { HEALTH_RULES, weeklySummaryDue, type PeriodNumbers } from "@/lib/admin-health";

type AdminClient = NonNullable<ReturnType<typeof createAdminClient>>;

const row = (label: string, now: number | string, before: number | undefined, rule: string) => {
  const diff = typeof now === "number" && before != null ? (now === before ? "same" : `${now > before ? "+" : ""}${now - before}`) : "";
  return `<tr><td style="padding:8px 12px;border-bottom:1px solid #e5e7eb"><b>${label}</b><br/><span style="color:#6b7280;font-size:12px">${rule}</span></td>
  <td style="padding:8px 12px;border-bottom:1px solid #e5e7eb;font-size:18px;font-weight:600;text-align:right">${now}</td>
  <td style="padding:8px 12px;border-bottom:1px solid #e5e7eb;color:#6b7280;text-align:right">${diff}</td></tr>`;
};

// Step 11 (26 Dec 2026): one summary email to the admin every Monday
// (after 13:00 UTC), with last week's numbers vs the week before. Sent once
// per week (recorded in durqo_events as weekly_summary_sent).
export async function sendWeeklySummary(admin: AdminClient, nowDate = new Date()) {
  const due = weeklySummaryDue(nowDate);
  if (!due) return { sent: false };
  const { data: already } = await admin
    .from("durqo_events")
    .select("id")
    .eq("event", "weekly_summary_sent")
    .contains("data", { week: due })
    .limit(1);
  if (already?.length) return { sent: false };

  const h = await loadHealth(admin, nowDate.getTime());
  const { current: c, previous: p } = h.periods["7d"];
  const prev = (k: keyof PeriodNumbers) => p?.[k];
  const html = `<p>Durqo, the last 7 days (change vs the 7 days before):</p>
  <table style="border-collapse:collapse;width:100%;max-width:620px;font-family:Arial,sans-serif;font-size:14px">
  ${row("Real buyers", c.realBuyers, prev("realBuyers"), HEALTH_RULES.realBuyers)}
  ${row("New sellers", c.newSellers, prev("newSellers"), HEALTH_RULES.newSellers)}
  ${row("New accounts", c.newAccounts, prev("newAccounts"), HEALTH_RULES.newAccounts)}
  ${row("Valuation requests", c.valuations, prev("valuations"), HEALTH_RULES.valuations)}
  ${row("Offers made", c.offers, prev("offers"), HEALTH_RULES.offers)}
  ${row("Offers accepted", c.offersAccepted, prev("offersAccepted"), HEALTH_RULES.offers)}
  ${row("Verified listings", `${h.verifiedListings} of ${h.liveListings}`, undefined, HEALTH_RULES.verifiedListings)}
  ${row("Earning listings", `${h.earningListings} of ${h.liveListings}`, undefined, HEALTH_RULES.earningListings)}
  ${row("Sales on Durqo (all time)", h.salesOnDurqo, undefined, HEALTH_RULES.sales)}
  </table>
  <p><a href="https://www.durqo.com/dashboard/admin">Open the admin dashboard</a></p>`;
  await sendEmail(ADMIN_EMAIL, `Durqo weekly summary: ${c.realBuyers} real buyers, ${c.newSellers} new sellers`, html);
  await admin.from("durqo_events").insert({ event: "weekly_summary_sent", data: { week: due } });
  return { sent: true };
}
