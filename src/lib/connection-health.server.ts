import "server-only";
import type { createAdminClient } from "@/lib/supabase/admin";
import { sendEmail } from "@/lib/email";
import { esc } from "@/lib/listing-action-email";
import { getUserEmails } from "@/lib/notifications";
import { INCOME_PROVIDER_NAME } from "@/lib/income-sources";

type Admin = NonNullable<ReturnType<typeof createAdminClient>>;
const SITE = "https://www.durqo.com";

// 28 Dec 2026 (owner: "connected data mase mase nije theke refresh"): every
// connection is re-read automatically (daily sync, a new check about every
// 20 days). When one stops working (the seller removed Durqo's access, a key
// expired), the seller is emailed once so they can reconnect; nothing is
// guessed meanwhile. Account email (service), not marketing.
const SOURCES: { table: string; label: (row: Record<string, unknown>) => string; extraKey?: string }[] = [
  { table: "listing_ga_connections", label: () => "Google Analytics" },
  { table: "listing_youtube_connections", label: () => "YouTube" },
  { table: "listing_gsc_connections", label: () => "Google Search Console" },
  {
    table: "listing_income_connections",
    label: (r) => ((INCOME_PROVIDER_NAME as Record<string, string>))[String(r.provider)] ?? "income source",
    extraKey: "provider",
  },
];

export async function notifyBrokenConnections(admin: Admin): Promise<{ sent: number }> {
  let sent = 0;
  for (const src of SOURCES) {
    const { data: rows } = await admin
      .from(src.table)
      .select(`listing_id, error_message${src.extraKey ? `, ${src.extraKey}` : ""}`)
      .eq("status", "error")
      .is("broken_notified_at", null)
      .limit(50);
    if (!rows?.length) continue;
    const ids = [...new Set(rows.map((r) => (r as unknown as { listing_id: string }).listing_id))];
    const { data: listings } = await admin.from("listings").select("id, title, seller_id, status, is_form_draft").in("id", ids);
    const byId = new Map((listings ?? []).map((l) => [l.id as string, l]));
    const emails = await getUserEmails(admin, [...new Set((listings ?? []).map((l) => l.seller_id as string))]);
    for (const raw of rows) {
      const r = raw as unknown as Record<string, unknown> & { listing_id: string };
      const l = byId.get(r.listing_id);
      const to = l ? emails[l.seller_id as string] : undefined;
      let q = admin.from(src.table).update({ broken_notified_at: new Date().toISOString() }).eq("listing_id", r.listing_id);
      if (src.extraKey) q = q.eq(src.extraKey, r[src.extraKey] as string);
      if (!l || !to || l.status === "sold" || l.status === "archived") {
        await q; // nothing to tell; don't look again
        continue;
      }
      const name = src.label(r);
      const link = l.is_form_draft ? `${SITE}/dashboard/seller/listings/new?draft=${l.id}` : `${SITE}/dashboard/seller/listings/${l.id}/edit#get-verified`;
      const res = await sendEmail(
        to,
        `Reconnect ${name} for ${l.title || "your listing"}`,
        `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.6;color:#111827;max-width:560px">
          <p>Hi,</p>
          <p>Durqo couldn't read <b>${esc(name)}</b> for <b>${esc((l.title as string) || "your listing")}</b> during the regular update. This usually means access was removed or a key changed.</p>
          ${r.error_message ? `<p style="color:#475569;font-size:13px">What Google or the service said: ${esc(String(r.error_message).slice(0, 200))}</p>` : ""}
          <p>Your existing checks stay on the listing. Reconnect so the numbers keep updating:</p>
          <p><a href="${link}" style="display:inline-block;background:#10B981;color:#fff;text-decoration:none;font-weight:700;padding:11px 20px;border-radius:10px">Reconnect ${esc(name)}</a></p>
          <p>- Durqo</p>
        </div>`
      );
      if (res.sent) {
        await q;
        await admin.from("durqo_events").insert({ event: "connection_broken_notified", actor_id: l.seller_id, listing_id: l.id, data: { source: name } });
        sent++;
      }
    }
  }
  return { sent };
}
