import Link from "next/link";
import DashboardShell from "@/components/dashboard/DashboardShell";
import { ADMIN_NAV } from "@/lib/dashboard-nav";
import { requireAdmin } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { getUserEmails } from "@/lib/notifications";
import { fmtUSD2 } from "@/lib/format";

export const dynamic = "force-dynamic";

// Dec 21, 2026: admin view of Refer & Earn (migration 087). Who is
// referring, how many people joined through them, and every commission.
// Payouts themselves are handled on the Withdrawals page (kind "referral").
const fmtDate = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

export default async function AdminReferralsPage() {
  await requireAdmin();
  const admin = createAdminClient();
  if (!admin) return null;

  const [{ data: refs }, { data: commissions }, { data: visits }] = await Promise.all([
    admin.from("referrals").select("referred_user_id, referrer_id, created_at").order("created_at", { ascending: false }),
    admin.from("referral_commissions").select("*").order("created_at", { ascending: false }),
    admin.from("referral_visits").select("referrer_id"),
  ]);
  const ids = [...new Set([...(refs ?? []).flatMap((r) => [r.referrer_id as string, r.referred_user_id as string]), ...(commissions ?? []).map((c) => c.referrer_id as string), ...(visits ?? []).map((v) => v.referrer_id as string)].filter(Boolean))];
  const [{ data: profiles }, emails] = await Promise.all([
    ids.length ? admin.from("profiles").select("id, full_name").in("id", ids) : Promise.resolve({ data: [] as { id: string; full_name: string }[] }),
    getUserEmails(admin, ids),
  ]);
  const name = (id: string) => ((profiles ?? []).find((p) => p.id === id)?.full_name as string | undefined) || emails[id] || "Unknown";

  type Agg = { id: string; visits: number; joined: number; pending: number; payable: number; deals: number };
  const byReferrer = new Map<string, Agg>();
  const get = (id: string) => {
    if (!byReferrer.has(id)) byReferrer.set(id, { id, visits: 0, joined: 0, pending: 0, payable: 0, deals: 0 });
    return byReferrer.get(id)!;
  };
  for (const v of visits ?? []) get(v.referrer_id as string).visits++;
  for (const r of refs ?? []) get(r.referrer_id as string).joined++;
  for (const c of commissions ?? []) {
    if (c.status === "void") continue;
    const a = get(c.referrer_id as string);
    a.deals++;
    if (c.status === "pending") a.pending += Number(c.commission_usd);
    if (c.status === "payable") a.payable += Number(c.commission_usd);
  }
  const referrers = [...byReferrer.values()].sort((a, b) => b.joined - a.joined || b.visits - a.visits || b.payable - a.payable);
  const totalPayable = referrers.reduce((s, r) => s + r.payable, 0);
  const totalPending = referrers.reduce((s, r) => s + r.pending, 0);

  return (
    <DashboardShell title="Admin Dashboard" nav={ADMIN_NAV} switchHref="/dashboard/buyer" switchLabel="Go to Buyer Dashboard">
      <div className="flex flex-col gap-6">
        <div>
          <h2 className="text-xl">Refer &amp; Earn</h2>
          <p className="mt-1 text-sm text-ink-soft">
            25% of Durqo&rsquo;s success fee per completed deal. Payout requests appear on{" "}
            <Link href="/dashboard/admin/withdrawals" className="font-semibold text-brand-strong hover:underline">Withdrawals</Link> with a Refer &amp; Earn tag.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          {[
            ["Referrers", String(referrers.length)],
            ["Link visits", String((visits ?? []).length)],
            ["People joined", String((refs ?? []).length)],
            ["Pending (deals in progress)", fmtUSD2(totalPending)],
            ["Earned (completed deals)", fmtUSD2(totalPayable)],
          ].map(([k, v]) => (
            <div key={k} className="rounded-xl border border-rule bg-paper-raised p-4">
              <div className="text-xs text-ink-faint">{k}</div>
              <div className="mono mt-1 text-xl font-bold text-ink">{v}</div>
            </div>
          ))}
        </div>

        {/* Dec 22, 2026 ("Eita o dekho"): on phones the two tables were wider
            than the screen (Pending / Earned and the empty message were cut
            off). Phones now get cards; the tables stay from md up. */}
        <section className="overflow-hidden rounded-xl border border-rule bg-paper-raised">
          {referrers.length === 0 ? (
            <p className="px-4 py-10 text-center text-sm text-ink-faint">No referrals yet.</p>
          ) : (
            <>
              <ul className="divide-y divide-rule md:hidden">
                {referrers.map((r) => (
                  <li key={r.id} className="px-4 py-3">
                    <Link href={`/dashboard/admin/users/${r.id}`} className="font-semibold text-ink hover:text-brand-strong">{name(r.id)}</Link>
                    {emails[r.id] && <div className="truncate text-xs text-ink-faint">{emails[r.id]}</div>}
                    <dl className="mt-2.5 grid grid-cols-5 gap-1.5 text-center">
                      {[
                        ["Visits", String(r.visits)],
                        ["Joined", String(r.joined)],
                        ["Deals", String(r.deals)],
                        ["Pending", fmtUSD2(r.pending)],
                        ["Earned", fmtUSD2(r.payable)],
                      ].map(([k, v]) => (
                        <div key={k} className="min-w-0 rounded-lg bg-paper-sunk px-1 py-1.5">
                          <dd className="mono truncate text-[13px] font-bold text-ink">{v}</dd>
                          <dt className="text-[10px] uppercase tracking-wide text-ink-faint">{k}</dt>
                        </div>
                      ))}
                    </dl>
                  </li>
                ))}
              </ul>
              <table className="hidden w-full text-sm md:table">
                <thead className="border-b border-rule text-left text-xs text-ink-faint">
                  <tr><th className="px-4 py-3">Referrer</th><th className="px-4 py-3">Visits</th><th className="px-4 py-3">Joined</th><th className="px-4 py-3">Deals</th><th className="px-4 py-3">Pending</th><th className="px-4 py-3">Earned</th></tr>
                </thead>
                <tbody>
                  {referrers.map((r) => (
                    <tr key={r.id} className="border-b border-rule last:border-b-0">
                      <td className="px-4 py-3">
                        <Link href={`/dashboard/admin/users/${r.id}`} className="font-medium text-ink hover:text-brand-strong">{name(r.id)}</Link>
                        {emails[r.id] && <div className="text-xs text-ink-faint">{emails[r.id]}</div>}
                      </td>
                      <td className="mono px-4 py-3">{r.visits}</td>
                      <td className="mono px-4 py-3">{r.joined}</td>
                      <td className="mono px-4 py-3">{r.deals}</td>
                      <td className="mono px-4 py-3">{fmtUSD2(r.pending)}</td>
                      <td className="mono px-4 py-3 font-semibold">{fmtUSD2(r.payable)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
        </section>

        <section className="overflow-hidden rounded-xl border border-rule bg-paper-raised">
          <div className="border-b border-rule px-4 py-3 text-sm font-semibold text-ink">Recent sign-ups through referral links</div>
          {(refs ?? []).length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-ink-faint">Nobody has joined through a referral link yet.</p>
          ) : (
            <ul className="divide-y divide-rule">
              {(refs ?? []).slice(0, 50).map((r) => (
                <li key={r.referred_user_id as string} className="flex flex-col gap-0.5 px-4 py-2.5 text-sm sm:flex-row sm:items-center sm:gap-4">
                  <Link href={`/dashboard/admin/users/${r.referred_user_id}`} className="font-medium text-ink hover:text-brand-strong sm:w-1/3 sm:truncate">
                    {name(r.referred_user_id as string)}
                  </Link>
                  <span className="text-ink-soft sm:flex-1">referred by {name(r.referrer_id as string)}</span>
                  <span className="text-xs text-ink-faint sm:text-right">{fmtDate(r.created_at as string)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </DashboardShell>
  );
}
