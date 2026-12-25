"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { Eye, EyeOff, PlaySquare, AlertTriangle, CheckCircle2, XCircle, Pencil, MoreHorizontal, BarChart3, BadgeCheck, RotateCcw, Trash2, Search, Globe } from "lucide-react";
import { CATEGORY_MAP } from "@/lib/categories";
import { CATEGORY_ICONS } from "@/lib/category-icons";
import { CATEGORY_ACCENTS } from "@/lib/category-accents";
import { FEATURED_DAYS, FEATURED_PRICE_USD } from "@/lib/featured-config";
import { fmtUSD } from "@/lib/format";
import { Tag } from "lucide-react";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import EmptyState from "@/components/ui/EmptyState";
import { setListingStatus, setListingGaVerified } from "../actions";
import { deleteArchivedListings } from "../listing-delete-actions";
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
  // Dec 25, 2026: Archived listings with orders can't be deleted permanently.
  hasOrders?: boolean;
}

const canDelete = (l: AdminListingRow) => l.status === "archived" && !l.hasOrders;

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

const BTN_ICON =
  "inline-flex h-8 w-8 items-center justify-center rounded-lg border border-rule text-ink-soft transition-colors hover:border-rule-strong hover:bg-paper-sunk hover:text-ink";
const BTN_BASE = "inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors disabled:opacity-60";
const BTN_TONE = {
  go: "bg-brand text-white hover:bg-brand-hover",
  warn: "border border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200",
  neutral: "border border-rule text-ink-soft hover:border-rule-strong hover:text-ink",
} as const;

type RowAct = { label: string; onClick: () => void; tone?: "danger" | "warn"; icon?: React.ReactNode };
type RowPrimary = { label: string; onClick: () => void; tone: keyof typeof BTN_TONE };

// Dec 25, 2026 ("ei part er design khub e sundor kore koro, khub e hijibiji
// lagse"): each row keeps Preview, Edit and at most two main buttons; every
// other action lives in the "More" menu. Same actions as before, none removed.
function rowActions(
  l: AdminListingRow,
  updateStatus: (id: string, status: string) => void,
  requestArchive: (id: string, title: string, kind: "reject" | "delete") => void,
  actionHandlers: { open: (l: AdminListingRow) => void; follow: (l: AdminListingRow) => void; resolve: (l: AdminListingRow) => void },
  toggleGaVerified: (id: string, verified: boolean) => void,
  deleteForever: (l: AdminListingRow) => void
) {
  const primary: RowPrimary[] = [];
  const menu: RowAct[] = [];
  const canRequest = l.status === "draft" || l.status === "pending_review" || l.status === "published";

  if (l.status === "pending_review") primary.push({ label: "Approve", tone: "go", onClick: () => updateStatus(l.id, "published") });
  if (l.status === "draft") primary.push({ label: "Publish", tone: "go", onClick: () => updateStatus(l.id, "published") });
  if (l.status === "archived") primary.push({ label: "Restore", tone: "neutral", onClick: () => updateStatus(l.id, "draft") });

  if (l.action) {
    primary.push({ label: "Follow up", tone: "warn", onClick: () => actionHandlers.follow(l) });
    menu.push({ label: "Mark resolved", icon: <CheckCircle2 size={14} />, onClick: () => actionHandlers.resolve(l) });
  } else if (canRequest) {
    menu.push({ label: "Action required", tone: "warn", icon: <AlertTriangle size={14} />, onClick: () => actionHandlers.open(l) });
  }
  if (l.gaAccessConfirmed) {
    menu.push({
      label: l.gaVerified ? "Remove GA verified" : "Mark GA verified",
      icon: <BarChart3 size={14} />,
      onClick: () => toggleGaVerified(l.id, !l.gaVerified),
    });
  }
  if (l.status === "published") {
    menu.push({ label: "Mark as sold", icon: <BadgeCheck size={14} />, onClick: () => updateStatus(l.id, "sold") });
    menu.push({ label: "Unpublish", icon: <EyeOff size={14} />, onClick: () => updateStatus(l.id, "draft") });
  }
  if (l.status === "sold") menu.push({ label: "Revert to published", icon: <RotateCcw size={14} />, onClick: () => updateStatus(l.id, "published") });
  if (l.status === "pending_review") menu.push({ label: "Reject", tone: "danger", icon: <XCircle size={14} />, onClick: () => requestArchive(l.id, l.title, "reject") });
  if (l.status !== "archived" && l.status !== "pending_review")
    menu.push({ label: "Delete", tone: "danger", icon: <Trash2 size={14} />, onClick: () => requestArchive(l.id, l.title, "delete") });
  if (canDelete(l)) menu.push({ label: "Delete permanently", tone: "danger", icon: <Trash2 size={14} />, onClick: () => deleteForever(l) });
  return { primary, menu };
}

// "More" menu. Positioned fixed so the table's horizontal scroll can't clip it.
function RowMenu({ items, disabled }: { items: RowAct[]; disabled: boolean }) {
  const [pos, setPos] = useState<{ top: number; right: number } | null>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!pos) return;
    const close = () => setPos(null);
    const onDown = (e: MouseEvent) => {
      const t = e.target as HTMLElement;
      if (!t.closest("[data-row-menu]")) close();
    };
    document.addEventListener("mousedown", onDown);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("mousedown", onDown);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [pos]);
  if (items.length === 0) return null;
  return (
    <>
      <button
        ref={btnRef}
        type="button"
        data-row-menu
        disabled={disabled}
        aria-label="More actions"
        title="More actions"
        onClick={() => {
          if (pos) return setPos(null);
          const r = btnRef.current!.getBoundingClientRect();
          setPos({ top: r.bottom + 6, right: window.innerWidth - r.right });
        }}
        className={`${BTN_ICON} ${pos ? "border-rule-strong bg-paper-sunk text-ink" : ""} disabled:opacity-60`}
      >
        <MoreHorizontal size={16} />
      </button>
      {pos && (
        <div
          data-row-menu
          role="menu"
          style={{ top: pos.top, right: pos.right }}
          className="fixed z-50 w-52 overflow-hidden rounded-xl border border-rule bg-paper-raised py-1.5 shadow-xl"
        >
          {items.map((it) => (
            <button
              key={it.label}
              type="button"
              role="menuitem"
              onClick={() => {
                setPos(null);
                it.onClick();
              }}
              className={`flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-[13px] font-medium transition-colors hover:bg-paper-sunk ${
                it.tone === "danger" ? "text-danger" : it.tone === "warn" ? "text-amber-700 dark:text-amber-300" : "text-ink"
              }`}
            >
              <span className="opacity-80">{it.icon}</span>
              {it.label}
            </button>
          ))}
        </div>
      )}
    </>
  );
}

function rowButtons(l: AdminListingRow, busy: boolean, acts: ReturnType<typeof rowActions>) {
  return (
    <>
      <Link href={`/listing/${l.slug}`} target="_blank" rel="noreferrer" className={BTN_ICON} title="Preview" aria-label="Preview">
        <Eye size={15} />
      </Link>
      <Link href={`/dashboard/admin/listings/${l.id}/edit`} className={BTN_ICON} title="Edit" aria-label="Edit">
        <Pencil size={14} />
      </Link>
      {acts.primary.map((p) => (
        <button key={p.label} type="button" disabled={busy} onClick={p.onClick} className={`${BTN_BASE} ${BTN_TONE[p.tone]}`}>
          {busy ? "…" : p.label}
        </button>
      ))}
      <RowMenu items={acts.menu} disabled={busy} />
    </>
  );
}

// Compact GA state: one small pill, plus a Loom link when there is one.
function gaPill(l: AdminListingRow) {
  const pill = l.gaVerified
    ? { text: "Verified", cls: "bg-brand-soft text-brand-strong", icon: <CheckCircle2 size={12} /> }
    : l.gaAccessConfirmed
      ? { text: "Access given", cls: "bg-amber-50 text-amber-800 dark:bg-amber-500/10 dark:text-amber-200", icon: <BarChart3 size={12} /> }
      : { text: "No access", cls: "bg-paper-sunk text-ink-faint", icon: <BarChart3 size={12} /> };
  return (
    <div className="flex flex-col items-start gap-1.5">
      <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[0.72rem] font-semibold ${pill.cls}`}>
        {pill.icon} {pill.text}
      </span>
      {l.loomVideoUrl && (
        <a href={l.loomVideoUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[0.72rem] font-semibold text-ink-soft hover:text-ink">
          <PlaySquare size={12} /> Loom video
        </a>
      )}
    </div>
  );
}

// Category tile, same icon and accent colour as the marketplace cards.
function categoryTile(l: AdminListingRow, size = 44) {
  const Icon = CATEGORY_ICONS[l.categoryId] ?? Globe;
  const c = CATEGORY_ACCENTS[l.categoryId] ?? "#10B981";
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-xl"
      style={{ width: size, height: size, background: `${c}14`, color: c, boxShadow: `inset 0 0 0 1px ${c}26` }}
    >
      <Icon size={Math.round(size * 0.45)} strokeWidth={1.9} />
    </span>
  );
}

const STATUS_STYLE: Record<string, { label: string; dot: string; cls: string }> = {
  draft: { label: "Draft", dot: "bg-slate-400", cls: "bg-paper-sunk text-ink-soft" },
  pending_review: { label: "In review", dot: "bg-amber-500", cls: "bg-amber-50 text-amber-800 dark:bg-amber-500/10 dark:text-amber-200" },
  published: { label: "Live", dot: "bg-emerald-500", cls: "bg-emerald-50 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-200" },
  sold: { label: "Sold", dot: "bg-slate-800 dark:bg-slate-200", cls: "bg-slate-100 text-slate-800 dark:bg-white/10 dark:text-slate-100" },
  archived: { label: "Archived", dot: "bg-slate-300", cls: "bg-paper-sunk text-ink-faint" },
};
function statusPill(status: string) {
  const st = STATUS_STYLE[status] ?? { label: status, dot: "bg-slate-400", cls: "bg-paper-sunk text-ink-soft" };
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${st.cls}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${st.dot} ${status === "published" ? "shadow-[0_0_0_3px_rgba(16,185,129,.18)]" : ""}`} />
      {st.label}
    </span>
  );
}

function metaLine(l: AdminListingRow) {
  const listed = new Date(l.createdAt + "T00:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  return (
    <div className="mt-1 flex flex-wrap items-center gap-x-1.5 text-xs text-ink-faint">
      <span className="font-medium text-ink-soft">{l.sellerName}</span>
      <span>&middot;</span>
      <span>{CATEGORY_MAP[l.categoryId]?.name ?? l.categoryId}</span>
      <span>&middot;</span>
      <span>{listed}</span>
    </div>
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
  const [q, setQ] = useState("");
  // Dec 25, 2026: permanent delete of Archived listings, one or many.
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [purge, setPurge] = useState<AdminListingRow[] | null>(null);
  const [purgeNote, setPurgeNote] = useState<string | null>(null);
  const needle = q.trim().toLowerCase();
  const shown = needle
    ? rows.filter((l) => `${l.title} ${l.sellerName} ${CATEGORY_MAP[l.categoryId]?.name ?? ""}`.toLowerCase().includes(needle))
    : rows;
  const deletable = shown.filter(canDelete);
  const selectedRows = rows.filter((l) => selected.has(l.id) && canDelete(l));
  const allSelected = deletable.length > 0 && deletable.every((l) => selected.has(l.id));
  function toggleSelect(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }
  function toggleAll() {
    setSelected(allSelected ? new Set() : new Set(deletable.map((l) => l.id)));
  }
  function confirmPurge() {
    const targets = purge ?? [];
    if (!targets.length) return;
    setPendingId(targets[0].id);
    startTransition(async () => {
      try {
        const res = await deleteArchivedListings(targets.map((l) => l.id));
        const skipped = res.skipped.length ? ` ${res.skipped.length} skipped: ${res.skipped.map((x) => `"${x.title}" (${x.reason})`).join(", ")}` : "";
        setPurgeNote(`Deleted ${res.deleted.length} listing${res.deleted.length === 1 ? "" : "s"} permanently.${skipped}`);
        setSelected(new Set());
      } catch {
        setPurgeNote("Couldn't delete. Please try again.");
      } finally {
        setPendingId(null);
        setPurge(null);
      }
    });
  }
  const checkbox = (l: AdminListingRow) =>
    l.status === "archived" ? (
      <input
        type="checkbox"
        checked={selected.has(l.id)}
        disabled={!canDelete(l)}
        onChange={() => toggleSelect(l.id)}
        title={canDelete(l) ? "Select to delete permanently" : "Has orders, can't be deleted"}
        aria-label={`Select ${l.title}`}
        className="mt-1 h-4 w-4 shrink-0 cursor-pointer accent-[#DC2626] disabled:cursor-not-allowed disabled:opacity-40"
      />
    ) : (
      <span className="inline-block h-4 w-4 shrink-0" />
    );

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
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <label className="relative w-full max-w-sm">
          <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-faint" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search by listing, seller or category"
            className="w-full rounded-xl border border-rule bg-paper-raised py-2.5 pl-10 pr-3 text-sm text-ink shadow-sm outline-none transition-colors placeholder:text-ink-faint focus:border-brand"
          />
        </label>
        <span className="text-xs font-medium text-ink-faint">
          {shown.length} listing{shown.length === 1 ? "" : "s"}
        </span>
      </div>
      {purgeNote && (
        <div className="mb-4 flex items-start justify-between gap-3 rounded-xl border border-rule bg-paper-raised px-4 py-3 text-sm text-ink-soft">
          <span>{purgeNote}</span>
          <button type="button" onClick={() => setPurgeNote(null)} className="text-xs font-semibold text-ink-faint hover:text-ink">
            Dismiss
          </button>
        </div>
      )}
      {deletable.length > 0 && (
        <div className={`mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 ${selectedRows.length ? "border-danger/40 bg-danger-soft" : "border-rule bg-paper-raised"}`}>
          <label className="flex cursor-pointer items-center gap-2.5 text-sm font-semibold text-ink">
            <input type="checkbox" checked={allSelected} onChange={toggleAll} className="h-4 w-4 cursor-pointer accent-[#DC2626]" />
            {selectedRows.length ? `${selectedRows.length} archived listing${selectedRows.length === 1 ? "" : "s"} selected` : `Select all archived (${deletable.length})`}
          </label>
          <div className="flex items-center gap-2">
            {selectedRows.length > 0 && (
              <button type="button" onClick={() => setSelected(new Set())} className={`${BTN_BASE} ${BTN_TONE.neutral}`}>
                Clear
              </button>
            )}
            <button
              type="button"
              disabled={!selectedRows.length || isPending}
              onClick={() => setPurge(selectedRows)}
              className={`${BTN_BASE} bg-danger text-white hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40`}
            >
              <Trash2 size={14} /> Delete permanently
            </button>
          </div>
        </div>
      )}
      {shown.length === 0 && <div className="rounded-2xl border border-dashed border-rule p-10 text-center text-sm text-ink-faint">No listings match &ldquo;{q}&rdquo;.</div>}

      {/* Desktop table */}
      <div className={`${shown.length ? "md:block" : ""} hidden overflow-x-auto rounded-2xl border border-rule bg-paper-raised shadow-[0_1px_2px_rgba(15,23,42,.04),0_12px_32px_-18px_rgba(15,23,42,.18)]`}>
        <table className="w-full min-w-[860px] border-collapse text-sm">
          <thead>
            <tr className="border-b border-rule bg-paper-sunk/50 text-left text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-faint">
              <th className="px-5 py-3.5 font-semibold">Listing</th>
              <th className="px-4 py-3.5 font-semibold">Status</th>
              <th className="whitespace-nowrap px-4 py-3.5 font-semibold">Analytics</th>
              <th className="px-4 py-3.5 text-right font-semibold">Price</th>
              <th className="px-5 py-3.5 text-right font-semibold">Actions</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((l) => {
              const busy = isPending && pendingId === l.id;
              const acts = rowActions(l, updateStatus, requestArchive, actionHandlers, toggleGaVerified, (x) => setPurge([x]));
              return (
                <tr key={l.id} className="border-b border-rule align-top transition-colors last:border-b-0 hover:bg-paper-sunk/60">
                  <td className="max-w-[400px] px-5 py-4">
                    <div className="flex items-start gap-3.5">
                      {deletable.length > 0 && checkbox(l)}
                      {categoryTile(l)}
                      <div className="min-w-0">
                        <Link href={`/listing/${l.slug}`} target="_blank" rel="noreferrer" className="line-clamp-2 font-semibold leading-snug text-ink hover:text-brand">
                          {l.title}
                        </Link>
                        {metaLine(l)}
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-4">
                    {statusPill(l.status)}
                    {actionState(l)}
                    {rejectionState(l)}
                    {featuredState(l)}
                    {l.status === "archived" && l.hasOrders && <div className="mt-2 text-[0.72rem] text-ink-faint">Has orders, can&apos;t be deleted</div>}
                    {errorId === l.id && <div className="mt-1 text-xs text-danger">Action failed - try again.</div>}
                  </td>
                  <td className="px-4 py-4">{gaPill(l)}</td>
                  <td className="whitespace-nowrap px-4 py-4 text-right text-[15px] font-bold tabular-nums text-ink">{fmtUSD(l.price)}</td>
                  <td className="px-5 py-4">
                    <div className="flex items-center justify-end gap-1.5">{rowButtons(l, busy, acts)}</div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Mobile cards */}
      <div className="grid gap-3 md:hidden">
        {shown.map((l) => {
          const busy = isPending && pendingId === l.id;
          const acts = rowActions(l, updateStatus, requestArchive, actionHandlers, toggleGaVerified, (x) => setPurge([x]));
          return (
            <div key={l.id} className="min-w-0 rounded-2xl border border-rule bg-paper-raised p-4 shadow-[0_8px_24px_-16px_rgba(15,23,42,.25)]">
              <div className="flex items-start gap-3">
                {deletable.length > 0 && checkbox(l)}
                {categoryTile(l, 40)}
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-3">
                    <Link href={`/listing/${l.slug}`} target="_blank" rel="noreferrer" className="line-clamp-2 break-words font-semibold leading-snug text-ink [overflow-wrap:anywhere]">
                      {l.title}
                    </Link>
                    <div className="shrink-0 font-bold tabular-nums text-ink">{fmtUSD(l.price)}</div>
                  </div>
                  {metaLine(l)}
                </div>
              </div>
              <div className="mt-3 flex flex-wrap items-start gap-2">
                {statusPill(l.status)}
                {gaPill(l)}
              </div>
              {(l.action || l.rejection || l.featured) && (
                <div className="mt-1">
                  {actionState(l)}
                  {rejectionState(l)}
                  {featuredState(l)}
                </div>
              )}
              {l.status === "archived" && l.hasOrders && <div className="mt-2 text-[0.72rem] text-ink-faint">Has orders, can&apos;t be deleted</div>}
              {errorId === l.id && <div className="mt-2 text-xs text-danger">Action failed - try again.</div>}
              <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-rule pt-3">{rowButtons(l, busy, acts)}</div>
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
        open={purge !== null}
        title={
          purge?.length === 1
            ? `Permanently delete "${purge[0].title}"?`
            : `Permanently delete ${purge?.length ?? 0} archived listings?`
        }
        body="This can't be undone. The listing is erased with its images, files, stats, FAQs, messages, comments and wishlist saves. Listings with orders are never deleted."
        confirmLabel={purge && purge.length > 1 ? `Delete ${purge.length} forever` : "Delete forever"}
        danger
        busy={isPending && !!purge && pendingId === purge[0]?.id}
        onConfirm={confirmPurge}
        onCancel={() => setPurge(null)}
      />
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
