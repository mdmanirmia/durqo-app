"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Plus, BarChart3, CheckCircle2, RefreshCw, AlertCircle, Wallet, Tag, Eye, LayoutList, Sparkles } from "lucide-react";
import DashboardShell from "@/components/dashboard/DashboardShell";
import { SELLER_NAV } from "@/lib/dashboard-nav";
import { CATEGORY_MAP } from "@/lib/categories";
import { fmtUSD } from "@/lib/format";
import DeleteDraftButton from "@/components/dashboard/DeleteDraftButton";
import { getMyListings, getMyOpenActionRequests, getMyListingRejections, type SellerListingRow, type MyOpenActionRequest, type MyListingRejection } from "@/lib/data/seller-listings.client";
import RejectedListingCard from "@/components/dashboard/RejectedListingCard";
import ActionRequestCard from "@/components/dashboard/ActionRequestCard";
import { getAvailableBalance } from "@/lib/data/earnings.client";
import { getGaConnectionStatuses, type GaConnectionStatus } from "@/lib/data/ga-connection.client";
import { StatusBadge } from "@/components/ui/Badge";
import Button from "@/components/ui/Button";
import ConnectedBadge from "@/components/ConnectedBadge";

// Module-level (not defined inside SellerOverview's render body) so its
// identity never changes across renders — a function component created
// fresh on every render trips react-hooks/static-components. Shared between
// the desktop table cell and the mobile card layout below so the GA
// status/connect/sync logic isn't duplicated between the two.
function GaStatusCell({
  hasSeoData,
  ga,
  listingId,
  onSync,
}: {
  hasSeoData: boolean | undefined;
  ga: GaConnectionStatus | undefined;
  listingId: string;
  onSync: (listingId: string) => void;
}) {
  if (!hasSeoData) {
    return <span className="text-xs text-ink-faint">-</span>;
  }
  if (!ga || ga.status === "disconnected") {
    return (
      <a
        href={`/api/google-analytics/connect?listingId=${listingId}`}
        className="flex w-fit items-center gap-1.5 rounded-md border border-rule-strong px-2.5 py-1 text-xs font-semibold text-ink-soft hover:border-brand-strong hover:text-brand-strong"
      >
        <BarChart3 size={13} /> Connect
      </a>
    );
  }
  if (ga.status === "pending_property_selection") {
    return (
      <Link
        href={`/dashboard/seller/listings/ga-connect?listingId=${listingId}`}
        className="text-xs font-semibold text-brand-strong hover:underline"
      >
        Choose property &rarr;
      </Link>
    );
  }
  if (ga.status === "error") {
    return (
      <div className="flex items-center gap-1.5 text-xs text-danger" title={ga.errorMessage}>
        <AlertCircle size={13} /> Sync error
        <button type="button" onClick={() => onSync(listingId)} className="ml-1 text-ink-faint hover:text-ink">
          <RefreshCw size={12} />
        </button>
      </div>
    );
  }
  if (ga.status === "syncing") {
    return (
      <span className="flex items-center gap-1.5 text-xs text-ink-faint">
        <RefreshCw size={12} className="animate-spin" /> Syncing…
      </span>
    );
  }
  return (
    <div className="flex items-center gap-1.5">
      <ConnectedBadge size="sm" />
      <button type="button" onClick={() => onSync(listingId)} aria-label="Sync now" className="text-ink-faint hover:text-ink">
        <RefreshCw size={12} />
      </button>
    </div>
  );
}

export default function SellerOverview() {
  const [myListings, setMyListings] = useState<SellerListingRow[] | null>(null);
  const [actionRequests, setActionRequests] = useState<MyOpenActionRequest[]>([]);
  const [rejections, setRejections] = useState<MyListingRejection[]>([]);
  const [balance, setBalance] = useState<number | null>(null);
  const [gaStatuses, setGaStatuses] = useState<Record<string, GaConnectionStatus>>({});
  const [gaNotice, setGaNotice] = useState<{ kind: "error" | "success"; text: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    getMyListings().then((data) => {
      if (!cancelled) setMyListings(data);
    });
    getMyOpenActionRequests().then((data) => {
      if (!cancelled) setActionRequests(data);
    });
    getMyListingRejections().then((data) => {
      const cutoff = Date.now() - 60 * 86_400_000;
      if (!cancelled) setRejections(data.filter((r) => new Date(r.createdAt).getTime() >= cutoff));
    });
    // Matches the seller Earnings page's "Available to withdraw" exactly
    // (net of Success Fee, excluding orders already claimed by a
    // withdrawal request) — this card used to sum every completed order's
    // raw amount regardless of withdrawal_id, so it kept showing the full
    // balance even after a withdrawal was approved/paid out.
    getAvailableBalance().then((b) => {
      if (!cancelled) setBalance(b.netAmount);
    });
    getGaConnectionStatuses().then((data) => {
      if (!cancelled) setGaStatuses(data);
    });

    // The Google Analytics connect/callback API routes redirect back here
    // with ?ga_error=... or ?ga_connected=1 — surfaced as a one-time banner
    // rather than useSearchParams, so this page doesn't need a Suspense
    // boundary just for this. Deferred a tick (Promise.resolve().then)
    // rather than calling setState synchronously in the effect body, per
    // the react-hooks/set-state-in-effect rule.
    Promise.resolve().then(() => {
      if (cancelled) return;
      const params = new URLSearchParams(window.location.search);
      const error = params.get("ga_error");
      const connected = params.get("ga_connected");
      if (error) setGaNotice({ kind: "error", text: error });
      else if (connected) setGaNotice({ kind: "success", text: "Google Analytics connected - stats are syncing." });
      if (error || connected) window.history.replaceState({}, "", window.location.pathname);
    });

    return () => {
      cancelled = true;
    };
  }, []);

  async function handleSync(listingId: string) {
    setGaStatuses((prev) => ({ ...prev, [listingId]: { ...prev[listingId], status: "syncing" } }));
    const res = await fetch("/api/google-analytics/sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ listingId }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      setGaNotice({ kind: "error", text: body.error ?? "Sync failed." });
    }
    const fresh = await getGaConnectionStatuses();
    setGaStatuses(fresh);
  }

  const publishedCount = (myListings ?? []).filter((l) => l.status === "published").length;
  const actionByListing = new Map(actionRequests.map((r) => [r.listingId, r]));
  const listingById = new Map((myListings ?? []).map((l) => [l.id, l]));
  // Dec 15, 2026: rejected listings (still archived) with their reasons.
  // `rejections` only holds decisions from the last 60 days (see the effect).
  const rejectionByListing = new Map(rejections.map((r) => [r.listingId, r]));
  const recentRejections = rejections.filter((r) => listingById.get(r.listingId)?.status === "archived");

  return (
    <DashboardShell title="Seller Dashboard" icon="store" nav={SELLER_NAV} switchHref="/dashboard/buyer" switchLabel="Go to Buyer Dashboard">
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="grid grid-cols-2 gap-3 sm:flex sm:gap-4">
          <div className="flex items-center gap-3 rounded-2xl border border-rule bg-paper-raised px-4 py-3 shadow-[var(--shadow-card)] transition-all hover:-translate-y-0.5 hover:border-rule-strong hover:shadow-[var(--shadow-lift)]">
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-strong text-white">
              <Wallet size={18} />
            </div>
            <div className="min-w-0">
              <div className="mono text-xl font-semibold text-brand-strong">{balance === null ? "…" : fmtUSD(balance)}</div>
              <div className="text-xs text-ink-faint">Available balance</div>
            </div>
          </div>
          <div className="flex items-center gap-3 rounded-2xl border border-rule bg-paper-raised px-4 py-3 shadow-[var(--shadow-card)] transition-all hover:-translate-y-0.5 hover:border-rule-strong hover:shadow-[var(--shadow-lift)]">
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand-hover">
              <Tag size={18} />
            </div>
            <div className="min-w-0">
              <div className="mono text-xl font-semibold">{myListings === null ? "…" : publishedCount}</div>
              <div className="text-xs text-ink-faint">Published listings</div>
            </div>
          </div>
        </div>
        {/* Sep 19, 2026 request: hover color for this specific CTA picked from
            the site owner's reference screenshot (#55B685) — kept scoped to
            this one button via `!` (rather than changing Button.tsx's shared
            "primary" hover:bg-brand-hover) so every other primary CTA
            site-wide (homepage hero, Sell a Business, checkout, etc.) keeps
            its existing darker hover shade. */}
        <Button href="/dashboard/seller/listings/new" className="w-full justify-center hover:!bg-[#55B685] sm:w-auto">
          <Plus size={15} /> Add New Business
        </Button>
      </div>

      {gaNotice && (
        <div
          className={`mb-4 flex items-center gap-2 rounded-md border px-3 py-2.5 text-sm ${
            gaNotice.kind === "error" ? "border-danger/30 bg-danger-soft text-danger" : "border-brand/30 bg-brand-soft text-brand-hover"
          }`}
        >
          {gaNotice.kind === "error" ? <AlertCircle size={15} /> : <CheckCircle2 size={15} />}
          {gaNotice.text}
        </div>
      )}

      {/* Dec 13, 2026: open admin "Action required" requests. */}
      {actionRequests.length > 0 && myListings && (
        <div className="mb-8 grid gap-4">
          {actionRequests.map((r) => {
            const l = listingById.get(r.listingId);
            return (
              <ActionRequestCard
                key={r.id}
                request={{ ...r, listingTitle: l?.title ?? "Your listing", listingStatus: l?.status ?? "" }}
              />
            );
          })}
        </div>
      )}

      {recentRejections.length > 0 && (
        <div className="mb-8 grid gap-4">
          {recentRejections.map((r) => (
            <RejectedListingCard
              key={r.listingId}
              listingTitle={listingById.get(r.listingId)?.title ?? "Your listing"}
              reasons={r.reasons}
              message={r.message}
              createdAt={r.createdAt}
            />
          ))}
        </div>
      )}

      <div className="mb-4 flex items-center gap-2.5">
        <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-brand-soft text-brand-hover">
          <LayoutList size={15} />
        </div>
        <h2 className="text-xl">My Listings</h2>
      </div>
      {myListings === null ? (
        <p className="text-sm text-ink-faint">Loading&hellip;</p>
      ) : myListings.length === 0 ? (
        <p className="text-sm text-ink-faint">You haven&rsquo;t listed a business yet.</p>
      ) : (
        <>
          {/* Desktop: unchanged table, horizontal-scroll fallback only. */}
          <div className="hidden overflow-x-auto rounded-2xl border border-rule bg-paper-raised shadow-[var(--shadow-card)] md:block">
            <table className="w-full min-w-[640px] border-collapse text-sm">
              <thead>
                <tr className="border-b border-rule bg-paper-raised text-left text-ink-faint">
                  <th className="px-4 py-3 font-medium">Name</th>
                  <th className="px-4 py-3 font-medium">Category</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Price</th>
                  <th className="px-4 py-3 font-medium">Google Analytics</th>
                  <th className="px-4 py-3 font-medium"></th>
                </tr>
              </thead>
              <tbody>
                {myListings.map((l) => {
                  const hasSeoData = CATEGORY_MAP[l.categoryId]?.hasSeoData;
                  const ga = gaStatuses[l.id];
                  return (
                    <tr key={l.id} className="border-b border-rule last:border-b-0">
                      <td className="px-4 py-3 font-medium text-ink">{l.title}</td>
                      <td className="px-4 py-3 text-ink-soft">{CATEGORY_MAP[l.categoryId]?.name ?? l.categoryId}</td>
                      <td className="px-4 py-3">
                        <StatusBadge status={l.status} />
                        {l.isFormDraft && <div className="mt-1.5 text-xs text-ink-faint">Saved, not submitted yet</div>}
                        {actionByListing.has(l.id) && (
                          <div className="mt-1.5 flex items-center gap-1 text-xs font-semibold text-danger">
                            <AlertCircle size={12} /> Action required
                          </div>
                        )}
                        {l.status === "archived" && rejectionByListing.has(l.id) && (
                          <div className="mt-1.5 flex items-center gap-1 text-xs font-semibold text-danger">
                            <AlertCircle size={12} /> Not approved
                          </div>
                        )}
                      </td>
                      <td className="mono px-4 py-3">{l.isFormDraft && !l.price ? "-" : fmtUSD(l.price)}</td>
                      <td className="px-4 py-3">
                        {l.isFormDraft ? <span className="text-xs text-ink-faint">-</span> : <GaStatusCell hasSeoData={hasSeoData} ga={ga} listingId={l.id} onSync={handleSync} />}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-3">
                          {l.isFormDraft ? (
                            <>
                              <Link href={`/dashboard/seller/listings/new?draft=${l.id}`} className="text-sm font-semibold text-brand-hover hover:text-brand-strong">
                                Continue editing
                              </Link>
                              <DeleteDraftButton listingId={l.id} onDeleted={() => setMyListings((prev) => (prev ?? []).filter((x) => x.id !== l.id))} />
                            </>
                          ) : (
                            <Link href={`/dashboard/seller/listings/${l.id}/edit`} className="text-sm font-semibold text-ink-soft hover:text-brand-strong">Edit</Link>
                          )}
                          {/* Dec 21, 2026: paid Featured placement ($5 / 7 days). */}
                          {l.status === "published" && (
                            <Link href={`/dashboard/seller/listings/${l.id}/feature`} className="flex items-center gap-1 text-sm font-semibold text-amber-700 hover:text-amber-800">
                              <Sparkles size={13} /> Feature
                            </Link>
                          )}
                          {/* Sep 21, 2026 ("... seller theke o [preview]"):
                              already worked for a seller's own draft/pending
                              listing thanks to RLS (seller_id = auth.uid()),
                              regardless of status — just relabeled to make
                              that "works at every stage" behavior explicit,
                              and opened in a new tab so it reads as a
                              preview rather than a navigate-away. */}
                          {!l.isFormDraft && (
                            <Link href={`/listing/${l.slug}`} target="_blank" rel="noreferrer" className="flex items-center gap-1 text-sm font-semibold text-brand-strong">
                              <Eye size={13} /> Preview
                            </Link>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile: same data as a stacked card list instead of a
              horizontally-scrolling table (site owner, Sep 11 2026: seller
              dashboard tables were overflowing off-screen on phones). */}
          <div className="grid gap-3 md:hidden">
            {myListings.map((l) => {
              const hasSeoData = CATEGORY_MAP[l.categoryId]?.hasSeoData;
              const ga = gaStatuses[l.id];
              return (
                <div key={l.id} className="min-w-0 rounded-2xl border border-rule bg-paper-raised p-4 shadow-[var(--shadow-card)]">
                  <div className="mb-3 flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate font-medium text-ink">{l.title}</div>
                      <div className="text-xs text-ink-faint">{CATEGORY_MAP[l.categoryId]?.name ?? l.categoryId}</div>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <StatusBadge status={l.status} />
                      {l.isFormDraft && <span className="text-xs text-ink-faint">Saved, not submitted yet</span>}
                      {actionByListing.has(l.id) && (
                        <span className="flex items-center gap-1 text-xs font-semibold text-danger">
                          <AlertCircle size={12} /> Action required
                        </span>
                      )}
                      {l.status === "archived" && rejectionByListing.has(l.id) && (
                        <span className="flex items-center gap-1 text-xs font-semibold text-danger">
                          <AlertCircle size={12} /> Not approved
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="mb-3 flex flex-col gap-2 text-sm">
                    <div>
                      <div className="text-xs text-ink-faint">Price</div>
                      <div className="mono">{fmtUSD(l.price)}</div>
                    </div>
                    <div>
                      <div className="mb-1 text-xs text-ink-faint">Google Analytics</div>
                      {l.isFormDraft ? <span className="text-xs text-ink-faint">-</span> : <GaStatusCell hasSeoData={hasSeoData} ga={ga} listingId={l.id} onSync={handleSync} />}
                    </div>
                  </div>
                  <div className="flex items-center gap-4 border-t border-rule pt-3">
                    {l.isFormDraft ? (
                      <>
                        <Link href={`/dashboard/seller/listings/new?draft=${l.id}`} className="text-sm font-semibold text-brand-hover hover:text-brand-strong">
                          Continue editing
                        </Link>
                        <DeleteDraftButton listingId={l.id} onDeleted={() => setMyListings((prev) => (prev ?? []).filter((x) => x.id !== l.id))} />
                      </>
                    ) : (
                      <Link href={`/dashboard/seller/listings/${l.id}/edit`} className="text-sm font-semibold text-ink-soft hover:text-brand-strong">Edit</Link>
                    )}
                    {l.status === "published" && (
                      <Link href={`/dashboard/seller/listings/${l.id}/feature`} className="flex items-center gap-1 text-sm font-semibold text-amber-700 hover:text-amber-800">
                        <Sparkles size={13} /> Feature
                      </Link>
                    )}
                    {!l.isFormDraft && (
                      <Link href={`/listing/${l.slug}`} target="_blank" rel="noreferrer" className="flex items-center gap-1 text-sm font-semibold text-brand-strong">
                        <Eye size={13} /> Preview
                      </Link>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </DashboardShell>
  );
}
