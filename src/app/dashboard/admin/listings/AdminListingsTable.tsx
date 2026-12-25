"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { Eye, PlaySquare, AlertTriangle, CheckCircle2, XCircle } from "lucide-react";
import { CATEGORY_MAP } from "@/lib/categories";
import { FEATURED_DAYS, FEATURED_PRICE_USD } from "@/lib/featured-config";
import { fmtUSD } from "@/lib/format";
import { Badge, StatusBadge } from "@/components/ui/Badge";
import { Tag } from "lucide-react";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import EmptyState from "@/components/ui/EmptyState";
import { setListingStatus, setListingGaVerified } from "../actions";
import { resolveListingAction } from "../listing-action-actions";
import ActionRequiredDialog, { type OpenActionRequest } from "./ActionRequiredDialog";
import RejectListingDialog from "./RejectListingDialog";

export interface AdminListingRow {
  id: string;
  slug: string;
  title: string;
  categoryId: string;
  status: string;
  price: number;
  sellerName: string;
  createdAt: string;
  // Google Analytics verification (Motion Invest / Flippa style — manual GA
  // "Viewer" access review). gaAccessConfirmed is the seller's own
  // self-declared checkbox from the listing form; gaVerified is admin-only,
  // set after an admin actually logs into the GA property and confirms the
  // submitted numbers look real (see setListingGaVerified in ../actions.ts).
  gaAccessConfirmed: boolean;
  gaVerified: boolean;
  loomVideoUrl?: string;
  // Dec 13, 2026: open "Action required" request, if any.
  action?: OpenActionRequest;
  // Dec 15, 2026: latest rejection reasons (Archived listings only).
  rejection?: { reasons: string[]; message: string; createdAt: string };
  // Dec 25, 2026: Featured placement. "requested" = the seller chose it when
  // submitting and hasn't paid yet; "active" = a paid week is running.
  featured?: { state: "requested" } | { state: "active"; until: string };
}

function featuredState(l: AdminListingRow) {
  const f = l.featured;
  if (!f) return null;
  if (f.state === "active") {
    return (
      <div className="mt-2">
        <span className="inline-flex items-center gap-1 rounded-full bg-amber-400 px-2 py-0.5 text-[0.7rem] font-bold text-amber-950">
          &#9733; Featured until {shortDate(f.until)}
        </span>
      </div>
    );
  }
  return (
    <div className="mt-2 flex max-w-[240px] flex-col items-start gap-1">
      <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[0.7rem] font-semibold text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200">
        &#9733; Wants Featured &middot; ${FEATURED_PRICE_USD} / {FEATURED_DAYS} days
      </span>
      <span className="text-[0.7rem] leading-snug text-ink-faint">
        {l.status === "pending_review" ? "Gets the payment link when you approve" : "Not paid yet"}
      </span>
    </div>
  );
}

const shortDate = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });

// Dec 15, 2026: shown under the Archived badge when the listing was rejected
// with reasons.
function rejectionState(l: AdminListingRow) {
  const r = l.rejection;
  if (!r) return null;
  const summary = [...r.reasons, ...(r.message ? [r.message] : [])].join("\n\n");
  return (
    <div className="mt-2 flex max-w-[240px] flex-col items-start gap-1" title={summary}>
      <span className="inline-flex items-center gap-1 rounded-full bg-danger-soft px-2 py-0.5 text-[0.7rem] font-semibold text-danger">
        <XCircle size={11} /> Rejected {shortDate(r.createdAt)}
      </span>
      <span className="line-clamp-2 text-[0.72rem] leading-snug text-ink-soft">{r.reasons[0] ?? r.message}</span>
      {r.reasons.length > 1 && <span className="text-[0.7rem] text-ink-faint">+{r.reasons.length - 1} more reason{r.reasons.length === 2 ? "" : "s"}</span>}
    </div>
  );
}

// Dec 13, 2026: shown under the status badge while a listing has an open
// "Action required" request.
function actionState(l: AdminListingRow) {
  const a = l.action;
  if (!a) return null;
  return (
    <div className="mt-2 flex max-w-[220px] flex-col items-start gap-1">
      <span className="inline-flex items-center gap-1 rounded-full bg-danger-soft px-2 py-0.5 text-[0.7rem] font-semibold text-danger">
        <AlertTriangle size={11} /> Action required
      </span>
      {a.previousStatus === "published" && l.status === "draft" && (
        <span className="text-[0.72rem] font-semibold leading-snug text-danger">Unpublished until resolved</span>
      )}
      <span className="text-[0.72rem] leading-snug text-ink-faint">
        Sent {shortDate(a.createdAt)}
        {a.followUpCount > 0 && ` · ${a.followUpCount} follow-up${a.followUpCount === 1 ? "" : "s"} (last ${shortDate(a.lastFollowUpAt ?? a.createdAt)})`}
      </span>
      {a.sellerRespondedAt ? (
        <span className="inline-flex items-center gap-1 rounded-full bg-brand-soft px-2 py-0.5 text-[0.7rem] font-semibold text-brand-strong" title={a.sellerResponse ?? undefined}>
          <CheckCircle2 size={11} /> Seller updated {shortDate(a.sellerRespondedAt)}
        </span>
      ) : (
        <span className="text-[0.72rem] font-medium text-ink-soft">Waiting for seller</span>
      )}
      {a.sellerResponse && <span className="line-clamp-2 text-[0.72rem] italic text-ink-soft">&ldquo;{a.sellerResponse}&rdquo;</span>}
    </div>
  );
}

const BTN_NEUTRAL =
  "rounded-md border border-rule-strong px-3 py-1.5 text-xs font-semibold text-ink-soft hover:border-brand-strong hover:text-brand-strong disabled:opacity-60";
const BTN_CONFIRM =
  "rounded-md bg-brand px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-hover disabled:opacity-60";
const BTN_ACTION =
  "rounded-md border border-[#F59E0B] bg-[#FFFBEB] px-3 py-1.5 text-xs font-semibold text-[#92400E] hover:bg-[#FEF3C7] disabled:opacity-60";
const BTN_DANGER =
  "rounded-md border border-danger px-3 py-1.5 text-xs font-semibold text-danger hover:bg-danger-soft disabled:opacity-60";

// Shared between the desktop table cell and the mobile card layout below so
// the GA badge/Loom-link/verify-button logic isn't duplicated between the
// two. Plain functions called as `{gaSection(...)}` rather than JSX
// components (`<GaSection />`) — the latter, defined inside a component's
// render body, would trip react-hooks/static-components.
function gaSection(l: AdminListingRow, busy: boolean, toggleGaVerified: (id: string, verified: boolean) => void) {
  return (
    <>
      {l.gaVerified ? (
        <Badge tone="brand">GA Verified</Badge>
      ) : l.gaAccessConfirmed ? (
        <Badge tone="gold">Access confirmed</Badge>
      ) : (
        <Badge tone="neutral">No access yet</Badge>
      )}
      {l.loomVideoUrl && (
        <a
          href={l.loomVideoUrl}
          target="_blank"
          rel="noreferrer"
          className="flex items-center gap-1 text-xs font-semibold text-brand-strong hover:text-brand-hover"
        >
          <PlaySquare size={12} /> Loom
        </a>
      )}
      {l.gaAccessConfirmed && (
        <button
          type="button"
          disabled={busy}
          onClick={() => toggleGaVerified(l.id, !l.gaVerified)}
          className={`${BTN_NEUTRAL} !px-2 !py-1`}
        >
          {l.gaVerified ? "Unverify" : "Mark GA Verified"}
        </button>
      )}
    </>
  );
}

function actionButtons(
  l: AdminListingRow,
  busy: boolean,
  updateStatus: (id: string, status: string) => void,
  requestArchive: (id: string, title: string, kind: "reject" | "delete") => void,
  actionHandlers: { open: (l: AdminListingRow) => void; follow: (l: AdminListingRow) => void; resolve: (l: AdminListingRow) => void }
) {
  const canRequest = l.status === "draft" || l.status === "pending_review" || l.status === "published";
  return (
    <>
      {/* Sep 21, 2026 ("listing publish korar age, pore, admin theke ...
          preview dekhar system" — an all-status preview system): works for
          every status, not just Live — getListingBySlug (listings.server.ts)
          now lets a confirmed admin load any listing regardless of its own
          RLS-scoped visibility rules. Opens in a new tab so reviewing a
          pending listing doesn't lose this filtered table view. */}
      <Link href={`/listing/${l.slug}`} target="_blank" rel="noreferrer" className={`${BTN_NEUTRAL} flex items-center gap-1`}>
        <Eye size={13} /> Preview
      </Link>
      <Link href={`/dashboard/admin/listings/${l.id}/edit`} className={BTN_NEUTRAL}>
        Edit
      </Link>
      {l.action ? (
        <>
          <button type="button" disabled={busy} onClick={() => actionHandlers.follow(l)} className={BTN_ACTION}>
            Follow up
          </button>
          <button type="button" disabled={busy} onClick={() => actionHandlers.resolve(l)} className={BTN_NEUTRAL}>
            Mark resolved
          </button>
        </>
      ) : (
        canRequest && (
          <button type="button" disabled={busy} onClick={() => actionHandlers.open(l)} className={`${BTN_ACTION} flex items-center gap-1`}>
            <AlertTriangle size={12} /> Action required
          </button>
        )
      )}
      {l.status === "draft" && (
        <button type="button" disabled={busy} onClick={() => updateStatus(l.id, "published")} className={BTN_CONFIRM}>
          Publish
        </button>
      )}
      {l.status === "pending_review" && (
        <>
          <button type="button" disabled={busy} onClick={() => updateStatus(l.id, "published")} className={BTN_CONFIRM}>
            Approve
          </button>
          <button type="button" disabled={busy} onClick={() => requestArchive(l.id, l.title, "reject")} className={BTN_DANGER}>
            Reject
          </button>
        </>
      )}
      {l.status === "published" && (
        <>
          <button type="button" disabled={busy} onClick={() => updateStatus(l.id, "sold")} className={BTN_NEUTRAL}>
            Mark as Sold
          </button>
          <button type="button" disabled={busy} onClick={() => updateStatus(l.id, "draft")} className={BTN_NEUTRAL}>
            Unpublish
          </button>
        </>
      )}
      {l.status === "sold" && (
        <button type="button" disabled={busy} onClick={() => updateStatus(l.id, "published")} className={BTN_NEUTRAL}>
          Revert to Published
        </button>
      )}
      {/* pending_review already has its own "Reject" button right above,
          which does exactly the same thing (archive) — showing "Delete" too
          for that status was a redundant second button with a confusingly
          different label for the same action (2026-09-13 audit fix). */}
      {l.status !== "archived" && l.status !== "pending_review" && (
        <button type="button" disabled={busy} onClick={() => requestArchive(l.id, l.title, "delete")} className={BTN_DANGER}>
          Delete
        </button>
      )}
      {l.status === "archived" && (
        <button type="button" disabled={busy} onClick={() => updateStatus(l.id, "draft")} className={BTN_NEUTRAL}>
          Restore
        </button>
      )}
    </>
  );
}

export default function AdminListingsTable({ rows }: { rows: AdminListingRow[] }) {
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [errorId, setErrorId] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [confirmTarget, setConfirmTarget] = useState<{ id: string; title: string; kind: "reject" | "delete" } | null>(null);
  const [actionMode, setActionMode] = useState<Parameters<typeof ActionRequiredDialog>[0]["mode"]>(null);
  const [resolveTarget, setResolveTarget] = useState<AdminListingRow | null>(null);
  const [rejectTarget, setRejectTarget] = useState<{ id: string; title: string } | null>(null);

  const actionHandlers = {
    open: (l: AdminListingRow) => setActionMode({ kind: "new", listingId: l.id, title: l.title, live: l.status === "published" }),
    follow: (l: AdminListingRow) => l.action && setActionMode({ kind: "follow", title: l.title, request: l.action }),
    resolve: (l: AdminListingRow) => setResolveTarget(l),
  };

  function confirmResolve() {
    const target = resolveTarget;
    if (!target?.action) return;
    setPendingId(target.id);
    setErrorId(null);
    startTransition(async () => {
      try {
        await resolveListingAction(target.action!.id);
      } catch {
        setErrorId(target.id);
      } finally {
        setPendingId(null);
        setResolveTarget(null);
      }
    });
  }

  function updateStatus(id: string, status: string) {
    setPendingId(id);
    setErrorId(null);
    startTransition(async () => {
      try {
        await setListingStatus(id, status as never);
      } catch {
        setErrorId(id);
      } finally {
        setPendingId(null);
      }
    });
  }

  function toggleGaVerified(id: string, verified: boolean) {
    setPendingId(id);
    setErrorId(null);
    startTransition(async () => {
      try {
        await setListingGaVerified(id, verified);
      } catch {
        setErrorId(id);
      } finally {
        setPendingId(null);
      }
    });
  }

  function requestArchive(id: string, title: string, kind: "reject" | "delete") {
    // Dec 15, 2026: Reject now asks for the reasons and emails them to the
    // seller (RejectListingDialog); Delete keeps the simple confirm.
    if (kind === "reject") setRejectTarget({ id, title });
    else setConfirmTarget({ id, title, kind });
  }

  if (rows.length === 0) {
    return <EmptyState icon={Tag} title="No listings match this filter" body="Try a different status filter, or check back once a seller submits one." />;
  }

  return (
    <>
      {/* Desktop: unchanged table, horizontal-scroll fallback only. */}
      <div className="hidden overflow-x-auto rounded-xl border border-rule md:block">
        <table className="w-full min-w-[820px] border-collapse text-sm">
          <thead>
            <tr className="border-b border-rule bg-paper-raised text-left text-ink-faint">
              <th className="px-4 py-3 font-medium">Name</th>
              <th className="px-4 py-3 font-medium">Seller</th>
              <th className="px-4 py-3 font-medium">Category</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">GA</th>
              <th className="px-4 py-3 font-medium">Price</th>
              <th className="px-4 py-3 font-medium">Listed</th>
              <th className="px-4 py-3 font-medium"></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((l) => {
              const busy = isPending && pendingId === l.id;
              return (
                <tr key={l.id} className="border-b border-rule align-top last:border-b-0 hover:bg-paper-sunk">
                  <td className="px-4 py-3 font-medium text-ink">
                    <Link href={`/listing/${l.slug}`} className="hover:text-brand-strong">{l.title}</Link>
                  </td>
                  <td className="px-4 py-3 text-ink-soft">{l.sellerName}</td>
                  <td className="px-4 py-3 text-ink-soft">{CATEGORY_MAP[l.categoryId]?.name ?? l.categoryId}</td>
                  <td className="px-4 py-3">
                    <StatusBadge status={l.status} />
                    {actionState(l)}
                    {rejectionState(l)}
                    {featuredState(l)}
                    {errorId === l.id && <div className="mt-1 text-xs text-danger">Action failed - try again.</div>}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-col items-start gap-1.5">{gaSection(l, busy, toggleGaVerified)}</div>
                  </td>
                  <td className="mono px-4 py-3">{fmtUSD(l.price)}</td>
                  <td className="mono px-4 py-3 text-ink-faint">{l.createdAt}</td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap justify-end gap-2">{actionButtons(l, busy, updateStatus, requestArchive, actionHandlers)}</div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Mobile: same data as a stacked card list. */}
      <div className="grid gap-3 md:hidden">
        {rows.map((l) => {
          const busy = isPending && pendingId === l.id;
          return (
            <div key={l.id} className="min-w-0 rounded-xl border border-rule bg-paper-raised p-4">
              <div className="mb-2 flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <Link href={`/listing/${l.slug}`} className="block truncate font-medium text-ink hover:text-brand-strong">
                    {l.title}
                  </Link>
                  <div className="text-xs text-ink-faint">
                    {l.sellerName} &middot; {CATEGORY_MAP[l.categoryId]?.name ?? l.categoryId}
                  </div>
                </div>
                <StatusBadge className="shrink-0" status={l.status} />
              </div>
              {l.action && <div className="-mt-1 mb-3">{actionState(l)}</div>}
              {l.rejection && <div className="-mt-1 mb-3">{rejectionState(l)}</div>}
              {l.featured && <div className="-mt-1 mb-3">{featuredState(l)}</div>}
              {errorId === l.id && <div className="mb-2 text-xs text-danger">Action failed - try again.</div>}
              <div className="mb-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                <div>
                  <div className="text-xs text-ink-faint">Price</div>
                  <div className="mono">{fmtUSD(l.price)}</div>
                </div>
                <div>
                  <div className="text-xs text-ink-faint">Listed</div>
                  <div className="mono text-ink-faint">{l.createdAt}</div>
                </div>
              </div>
              <div className="mb-3 flex flex-wrap items-center gap-1.5">{gaSection(l, busy, toggleGaVerified)}</div>
              <div className="flex flex-wrap gap-2 border-t border-rule pt-3">{actionButtons(l, busy, updateStatus, requestArchive, actionHandlers)}</div>
            </div>
          );
        })}
      </div>

      <ActionRequiredDialog mode={actionMode} onClose={() => setActionMode(null)} />
      <ConfirmDialog
        open={resolveTarget !== null}
        title={`Mark "${resolveTarget?.title}" as resolved?`}
        body={
          resolveTarget?.action?.previousStatus === "published" && resolveTarget.status === "draft"
            ? "This listing was live before the request. Marking it resolved publishes it again right away, and the seller and support@durqo.com get a \"live again\" email."
            : "Use this when the seller has fixed everything. It clears the Action required flag. Approving a listing in review also resolves it automatically."
        }
        confirmLabel={resolveTarget?.action?.previousStatus === "published" && resolveTarget.status === "draft" ? "Resolve & publish" : "Mark resolved"}
        busy={isPending && pendingId === resolveTarget?.id}
        onConfirm={confirmResolve}
        onCancel={() => setResolveTarget(null)}
      />
      <RejectListingDialog target={rejectTarget} onClose={() => setRejectTarget(null)} />
      <ConfirmDialog
        open={confirmTarget !== null}
        title={confirmTarget?.kind === "reject" ? `Reject "${confirmTarget.title}"?` : `Delete "${confirmTarget?.title}"?`}
        body={
          confirmTarget?.kind === "reject"
            ? "The seller will get an email saying this listing wasn't approved. It moves to Archived and can be restored later if needed."
            : "This moves the listing to Archived - it comes off the marketplace immediately, but nothing is permanently erased and it can be restored from the Archived filter."
        }
        confirmLabel={confirmTarget?.kind === "reject" ? "Reject listing" : "Delete listing"}
        danger
        busy={isPending && pendingId === confirmTarget?.id}
        onConfirm={() => {
          if (confirmTarget) updateStatus(confirmTarget.id, "archived");
          setConfirmTarget(null);
        }}
        onCancel={() => setConfirmTarget(null)}
      />
    </>
  );
}
