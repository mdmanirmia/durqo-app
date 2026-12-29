import Link from "next/link";
import DashboardShell from "@/components/dashboard/DashboardShell";
import { ADMIN_NAV } from "@/lib/dashboard-nav";
import { requireAdmin } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { ADMIN_DECISION_DAYS, disputeDeadline } from "@/lib/risk";
import ReleaseHoldButton from "@/components/admin/ReleaseHoldButton";

// Step 10 (Dec 26, 2026): Risk & Disputes. Payouts on hold (and why), and
// every open Transfer Room issue with its time limits. Decisions are still
// made on the order / transfer pages; this page shows what is waiting.
export const dynamic = "force-dynamic";

const fmt = (d: string | Date) => new Date(d).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
const money = (n: unknown) => `$${Number(n ?? 0).toLocaleString("en-US", { maximumFractionDigits: 2 })}`;

// Request time for this server render (the page is dynamic per request).
function requestTime() {
  return Date.now();
}

export default async function RiskPage() {
  await requireAdmin();
  const admin = createAdminClient();
  const [{ data: holds }, { data: issues }] = admin
    ? await Promise.all([
        admin
          .from("orders")
          .select("id, amount, status, payout_hold_reason, created_at, listings(title)")
          .not("payout_hold_reason", "is", null)
          .order("created_at", { ascending: false })
          .limit(100),
        admin
          .from("asset_transfer_issues")
          .select("id, room_id, category, explanation, status, seller_response, created_at, asset_transfer_rooms(order_id)")
          .neq("status", "resolved")
          .order("created_at", { ascending: true })
          .limit(100),
      ])
    : [{ data: [] }, { data: [] }];
  const now = requestTime();

  return (
    <DashboardShell title="Admin Dashboard" nav={ADMIN_NAV} switchHref="/dashboard/buyer" switchLabel="Go to Buyer Dashboard">
      <h2 className="text-xl">Risk &amp; Disputes</h2>
      <p className="mt-1 max-w-3xl text-sm text-ink-soft">
        Payouts held by the automatic risk check or by an admin, and reported Transfer Room issues. The seller has 72 hours to
        answer an issue; you get an email when that passes and again if an issue is still open after {ADMIN_DECISION_DAYS} days.
      </p>

      <section className="mt-6 rounded-2xl border border-rule bg-paper-raised p-5">
        <h3 className="text-base font-semibold">Payouts on hold ({holds?.length ?? 0})</h3>
        {!holds?.length ? (
          <p className="mt-2 text-sm text-ink-soft">No payouts are on hold.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase text-ink-soft">
                <tr><th className="py-2 pr-4">Order</th><th className="py-2 pr-4">Amount</th><th className="py-2 pr-4">Why</th><th className="py-2 pr-4">Paid</th><th className="py-2"></th></tr>
              </thead>
              <tbody>
                {holds.map((o) => {
                  const l = (Array.isArray(o.listings) ? o.listings[0] : o.listings) as { title?: string } | null;
                  return (
                    <tr key={o.id as string} className="border-t border-rule align-top">
                      <td className="py-2 pr-4"><Link href="/dashboard/admin/orders" className="font-medium text-brand hover:underline">{l?.title ?? String(o.id).slice(0, 8)}</Link></td>
                      <td className="py-2 pr-4">{money(o.amount)}</td>
                      <td className="py-2 pr-4 text-ink-soft">{o.payout_hold_reason as string}</td>
                      <td className="py-2 pr-4 whitespace-nowrap text-ink-soft">{fmt(o.created_at as string)}</td>
                      <td className="py-2"><ReleaseHoldButton orderId={o.id as string} ownerHold={String(o.payout_hold_reason).startsWith("Owner hold")} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="mt-6 rounded-2xl border border-rule bg-paper-raised p-5">
        <h3 className="text-base font-semibold">Open disputes ({issues?.length ?? 0})</h3>
        {!issues?.length ? (
          <p className="mt-2 text-sm text-ink-soft">No open disputes.</p>
        ) : (
          <ul className="mt-3 space-y-3">
            {issues.map((i) => {
              const deadline = disputeDeadline(i.created_at as string);
              const days = Math.floor((now - new Date(i.created_at as string).getTime()) / 86400000);
              const late = !i.seller_response && now > deadline.getTime();
              const overdue = days >= ADMIN_DECISION_DAYS;
              return (
                <li key={i.id as string} className="rounded-xl border border-rule p-4 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Link href={`/dashboard/admin/transfers/${i.room_id}`} className="font-semibold text-brand hover:underline">
                      {String(i.category).replace(/_/g, " ")} · open {days} day{days === 1 ? "" : "s"}
                    </Link>
                    <span className={`text-xs font-semibold ${late || overdue ? "text-danger" : "text-amber-700"}`}>
                      {i.seller_response
                        ? overdue ? "Seller answered · decision overdue" : "Seller answered · ready to decide"
                        : late ? "Seller did not answer in 72h · decide now" : `Seller can answer until ${fmt(deadline)}`}
                    </span>
                  </div>
                  <p className="mt-1 line-clamp-2 text-ink-soft">{i.explanation as string}</p>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </DashboardShell>
  );
}
