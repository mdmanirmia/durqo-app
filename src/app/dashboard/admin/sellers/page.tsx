import Link from "next/link";
import DashboardShell from "@/components/dashboard/DashboardShell";
import { ADMIN_NAV } from "@/lib/dashboard-nav";
import { requireAdmin } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { loadSellerTracker } from "@/lib/seller-tracker.server";
import { STAGE_LABEL, STAGE_NEXT, STAGE_ORDER, type SellerStage } from "@/lib/seller-stages";
import AskToConnectButton from "./AskToConnectButton";

// Step 7 (Dec 26, 2026): Seller Tracker. Where every seller is between
// sign-up and a sale, how long they've been quiet, and which live listings
// still need a connection (with one-click "ask to connect / reconnect").
export const dynamic = "force-dynamic";

const STAGE_TONE: Record<SellerStage, string> = {
  account_only: "bg-paper-sunk text-ink-soft",
  draft: "bg-amber-50 text-amber-800",
  in_review: "bg-[#DBEAFE] text-[#1D4ED8]",
  action_required: "bg-danger-soft text-danger",
  live: "bg-brand-soft text-brand-strong",
  verified: "bg-[#ECFDF5] text-[#047857]",
  sold: "bg-[#EDE9FE] text-[#5B21B6]",
};

export default async function SellerTrackerPage({ searchParams }: { searchParams: Promise<{ stage?: string }> }) {
  await requireAdmin();
  const { stage } = await searchParams;
  const admin = createAdminClient();
  const sellers = admin ? await loadSellerTracker(admin) : [];
  const counts = Object.fromEntries(STAGE_ORDER.map((s) => [s, sellers.filter((x) => x.stage === s).length])) as Record<SellerStage, number>;
  const filter = STAGE_ORDER.includes(stage as SellerStage) ? (stage as SellerStage) : null;
  const shown = filter ? sellers.filter((s) => s.stage === filter) : sellers;
  const needConnection = sellers.flatMap((s) =>
    // 26 Dec 2026 (owner): not every business has traffic or revenue, so the
    // list is "not verified yet" (plus any broken connection), not "no Google Analytics".
    s.listings.filter((l) => l.status === "published" && (!l.isVerified || (l.gaStatus !== null && l.gaStatus !== "active"))).map((l) => ({ seller: s, listing: l }))
  );
  const max = Math.max(1, ...Object.values(counts));

  return (
    <DashboardShell title="Admin Dashboard" nav={ADMIN_NAV} switchHref="/dashboard/buyer" switchLabel="Go to Buyer Dashboard">
      <h2 className="text-xl">Seller Tracker</h2>
      <p className="mt-1 text-sm text-ink-soft">Where every seller is between signing up and selling. Click a stage to see those sellers.</p>

      <div className="mt-5 grid gap-2 rounded-2xl border border-rule bg-paper-raised p-4">
        {STAGE_ORDER.map((s) => (
          <Link key={s} href={filter === s ? "/dashboard/admin/sellers" : `/dashboard/admin/sellers?stage=${s}`} className={`grid grid-cols-[200px_1fr_48px] items-center gap-3 rounded-lg px-2 py-1.5 text-sm hover:bg-paper-sunk ${filter === s ? "bg-paper-sunk" : ""}`}>
            <span className="font-medium text-ink">{STAGE_LABEL[s]}</span>
            <span className="h-3 overflow-hidden rounded-full bg-paper-sunk">
              <span className="block h-full rounded-full bg-brand" style={{ width: `${(counts[s] / max) * 100}%` }} />
            </span>
            <span className="text-right font-semibold text-ink">{counts[s]}</span>
          </Link>
        ))}
      </div>

      <section className="mt-8">
        <h3 className="text-lg font-semibold text-ink">Live listings not verified yet ({needConnection.length})</h3>
        <p className="mt-0.5 text-sm text-ink-soft">
          Ask the seller to get verified: connect an account where one exists, send a Loom recording or join a live call. Only what the business has is checked: ownership always, revenue if it earns, traffic if it has traffic.
        </p>
        <div className="mt-3 overflow-x-auto rounded-2xl border border-rule bg-paper-raised">
          <table className="w-full text-sm">
            <thead className="border-b border-rule text-left text-xs uppercase tracking-wide text-ink-faint">
              <tr>
                <th className="px-4 py-2.5">Listing</th>
                <th className="px-4 py-2.5">Seller</th>
                <th className="px-4 py-2.5">Connection</th>
                <th className="px-4 py-2.5"></th>
              </tr>
            </thead>
            <tbody>
              {needConnection.map(({ seller, listing }) => (
                <tr key={listing.id} className="border-b border-rule last:border-0">
                  <td className="px-4 py-2.5">
                    <Link href={`/dashboard/admin/listings/${listing.id}/edit#verification`} className="font-semibold text-ink hover:underline">
                      {listing.title}
                    </Link>
                  </td>
                  <td className="px-4 py-2.5 text-ink-soft">{seller.name}</td>
                  <td className="px-4 py-2.5">
                    {listing.gaStatus ? (
                      <span className="font-semibold text-danger">Broken ({listing.gaStatus})</span>
                    ) : listing.gaStatus === null ? (
                      <span className="text-ink-soft">No Google Analytics</span>
                    ) : (
                      <span className="text-brand-strong">Google Analytics working</span>
                    )}
                    {listing.pendingVideos > 0 && <span className="ml-2 text-xs text-brand-strong">· video waiting</span>}
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    {listing.openProofRequest ? (
                      <span className="text-xs text-ink-faint">Asked, waiting</span>
                    ) : (
                      <AskToConnectButton listingId={listing.id} broken={!!listing.gaStatus} />
                    )}
                  </td>
                </tr>
              ))}
              {needConnection.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-4 py-4 text-center text-ink-soft">Every live listing is verified.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="mt-8">
        <h3 className="text-lg font-semibold text-ink">
          {filter ? STAGE_LABEL[filter] : "All sellers"} ({shown.length})
        </h3>
        {filter && <p className="mt-0.5 text-sm text-ink-soft">Next step: {STAGE_NEXT[filter]}.</p>}
        <div className="mt-3 overflow-x-auto rounded-2xl border border-rule bg-paper-raised">
          <table className="w-full text-sm">
            <thead className="border-b border-rule text-left text-xs uppercase tracking-wide text-ink-faint">
              <tr>
                <th className="px-4 py-2.5">Seller</th>
                <th className="px-4 py-2.5">Stage</th>
                <th className="px-4 py-2.5">Listings</th>
                <th className="px-4 py-2.5">Signed up</th>
                <th className="px-4 py-2.5 text-right">Quiet for</th>
              </tr>
            </thead>
            <tbody>
              {shown.slice(0, 300).map((s) => (
                <tr key={s.id} className="border-b border-rule last:border-0 align-top">
                  <td className="px-4 py-2.5">
                    <Link href={`/dashboard/admin/users/${s.id}`} className="font-semibold text-ink hover:underline">
                      {s.name}
                    </Link>
                    <div className="text-xs text-ink-faint">
                      {s.email ?? "no email"}
                      {!s.emailConfirmed && " · email not confirmed"}
                      {s.country ? ` · ${s.country}` : ""}
                    </div>
                  </td>
                  <td className="px-4 py-2.5">
                    <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${STAGE_TONE[s.stage]}`}>{STAGE_LABEL[s.stage]}</span>
                  </td>
                  <td className="px-4 py-2.5 text-ink-soft">
                    {s.listings.length === 0
                      ? "—"
                      : s.listings.map((l) => (
                          <div key={l.id}>
                            <Link href={`/dashboard/admin/listings/${l.id}/edit`} className="hover:underline">
                              {l.title}
                            </Link>{" "}
                            <span className="text-xs text-ink-faint">({l.status.replace("_", " ")})</span>
                          </div>
                        ))}
                  </td>
                  <td className="px-4 py-2.5 text-ink-soft">{new Date(s.signedUp).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}</td>
                  <td className="px-4 py-2.5 text-right text-ink-soft">{s.daysQuiet} days</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {shown.length > 300 && <p className="mt-2 text-xs text-ink-faint">Showing the 300 most recently active.</p>}
      </section>
    </DashboardShell>
  );
}
