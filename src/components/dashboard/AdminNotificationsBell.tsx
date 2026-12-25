"use client";

import { FEATURED_DAYS, FEATURED_PRICE_USD } from "@/lib/featured-config";
// Dec 13, 2026 ("admin er portal e o notification thakbe, check korbe and
// approve korbe"): notification bell in the admin portal's header band.
// Sections: sellers who said their Action required changes are done,
// listings waiting for review, requests still waiting on the seller, and
// what was resolved in the last 7 days. Admin can preview, approve &
// publish, send Action required or a follow-up straight from the panel.

import { useCallback, useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AlertTriangle, Bell, CheckCircle2, Clock, Eye, FileClock, IdCard, X } from "lucide-react";
import { getAdminNotifications, getAdminActivity, type AdminNotifications } from "@/app/dashboard/admin/notification-actions";
import AdminActivityList from "@/components/dashboard/AdminActivityList";
import type { ActivityRow } from "@/lib/admin-activity";
import { setListingStatus } from "@/app/dashboard/admin/actions";
import { resolveListingAction } from "@/app/dashboard/admin/listing-action-actions";
import ActionRequiredDialog from "@/app/dashboard/admin/listings/ActionRequiredDialog";
import { fmtUSD } from "@/lib/format";

const fmt = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });

const BTN = "inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold disabled:opacity-60";
const BTN_GHOST = `${BTN} border border-rule-strong text-ink-soft hover:text-ink`;
const BTN_GO = `${BTN} bg-brand text-white hover:bg-brand-hover`;
const BTN_WARN = `${BTN} border border-[#F59E0B] bg-[#FFFBEB] text-[#92400E] hover:bg-[#FEF3C7]`;

function SectionTitle({ icon, children, count }: { icon: React.ReactNode; children: React.ReactNode; count: number }) {
  return (
    <div className="flex items-center gap-2 bg-paper-sunk px-4 py-2 text-xs font-semibold text-ink-soft">
      {icon}
      {children}
      <span className="ml-auto rounded-full bg-paper-raised px-1.5 py-0.5 text-[0.65rem] text-ink-faint">{count}</span>
    </div>
  );
}

function recentLabel(r: AdminNotifications["recent"][number]) {
  if (r.reason === "archived") return { text: "Rejected / archived", tone: "text-ink-soft" };
  if (r.previousStatus === "published" && (r.reason === "published" || r.reason === "resolved_republished")) return { text: "Live again", tone: "text-brand-strong" };
  if (r.reason === "published") return { text: "Approved & published", tone: "text-brand-strong" };
  return { text: "Resolved", tone: "text-brand-strong" };
}

export function AdminNotificationsPanel({
  data,
  busyId,
  onApprove,
  onResolve,
  onAction,
  onFollow,
  onNavigate,
}: {
  data: AdminNotifications;
  busyId: string | null;
  onApprove: (listingId: string) => void;
  onResolve: (requestId: string, listingId: string) => void;
  onAction: (l: { listingId: string; title: string; status: string }) => void;
  onFollow: (l: AdminNotifications["waiting"][number]) => void;
  onNavigate: () => void;
}) {
  const nothing = !data.responded.length && !data.inReview.length && !data.waiting.length && !data.recent.length && !data.legalNames.length;
  if (nothing) {
    return (
      <div className="px-6 py-10 text-center">
        <Bell size={22} className="mx-auto text-ink-faint" />
        <p className="mt-2 text-sm font-semibold text-ink">No notifications</p>
        <p className="mt-1 text-xs text-ink-faint">New listings to review and seller updates will show here.</p>
      </div>
    );
  }
  const preview = (slug: string) => (
    <Link href={`/listing/${slug}`} target="_blank" rel="noreferrer" className={BTN_GHOST}>
      <Eye size={12} /> Preview
    </Link>
  );

  return (
    <>
      {data.responded.length > 0 && (
        <>
          <SectionTitle icon={<CheckCircle2 size={13} className="text-brand" />} count={data.responded.length}>
            Seller updated, ready to check
          </SectionTitle>
          {data.responded.map((n) => {
            const paused = n.request.previousStatus === "published" && n.status === "draft";
            const busy = busyId === n.listingId;
            return (
              <div key={n.request.id} className="border-b border-rule px-4 py-3.5">
                <div className="flex items-baseline justify-between gap-2">
                  <p className="text-sm font-semibold text-ink">{n.title}</p>
                  <span className="shrink-0 text-[0.7rem] text-ink-faint">{fmt(n.request.sellerRespondedAt!)}</span>
                </div>
                <p className="text-xs text-ink-faint">
                  {n.sellerName} &middot; {paused ? "Was live, unpublished until resolved" : n.status === "pending_review" ? "In review" : n.status === "draft" ? "Draft" : n.status}
                </p>
                {n.request.items.length > 0 && (
                  <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-xs text-ink-soft">
                    {n.request.items.map((i) => (
                      <li key={i}>{i}</li>
                    ))}
                  </ul>
                )}
                {n.request.sellerResponse && (
                  <p className="mt-2 rounded-md bg-brand-soft px-2.5 py-1.5 text-xs italic text-ink">&ldquo;{n.request.sellerResponse}&rdquo;</p>
                )}
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {preview(n.slug)}
                  {paused ? (
                    <button type="button" disabled={busy} onClick={() => onResolve(n.request.id, n.listingId)} className={BTN_GO}>
                      {busy ? "Working…" : "Resolve & publish"}
                    </button>
                  ) : n.status === "published" ? (
                    <button type="button" disabled={busy} onClick={() => onResolve(n.request.id, n.listingId)} className={BTN_GO}>
                      {busy ? "Working…" : "Mark resolved"}
                    </button>
                  ) : (
                    <button type="button" disabled={busy} onClick={() => onApprove(n.listingId)} className={BTN_GO}>
                      {busy ? "Working…" : "Approve & publish"}
                    </button>
                  )}
                  <button type="button" disabled={busy} onClick={() => onFollow(n)} className={BTN_WARN}>
                    Still needs work
                  </button>
                </div>
              </div>
            );
          })}
        </>
      )}

      {data.inReview.length > 0 && (
        <>
          <SectionTitle icon={<FileClock size={13} className="text-[#C99A1B]" />} count={data.inReview.length}>
            New listings to review
          </SectionTitle>
          {data.inReview.map((n) => {
            const busy = busyId === n.listingId;
            return (
              <div key={n.listingId} className="border-b border-rule px-4 py-3.5">
                <div className="flex items-baseline justify-between gap-2">
                  <p className="text-sm font-semibold text-ink">{n.title}</p>
                  <span className="shrink-0 text-[0.7rem] text-ink-faint">{fmt(n.createdAt)}</span>
                </div>
                <p className="text-xs text-ink-faint">
                  {n.sellerName} &middot; {fmtUSD(n.price)}
                </p>
                {n.featuredRequested && <FeaturedTag />}
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {preview(n.slug)}
                  <button type="button" disabled={busy} onClick={() => onApprove(n.listingId)} className={BTN_GO}>
                    {busy ? "Working…" : "Approve & publish"}
                  </button>
                  <button type="button" disabled={busy} onClick={() => onAction(n)} className={BTN_WARN}>
                    <AlertTriangle size={11} /> Action required
                  </button>
                </div>
              </div>
            );
          })}
        </>
      )}

      {data.waiting.length > 0 && (
        <>
          <SectionTitle icon={<Clock size={13} className="text-danger" />} count={data.waiting.length}>
            Waiting for seller
          </SectionTitle>
          {data.waiting.map((n) => {
            const paused = n.request.previousStatus === "published" && n.status === "draft";
            return (
              <div key={n.request.id} className="border-b border-rule px-4 py-3">
                <div className="flex items-baseline justify-between gap-2">
                  <p className="text-sm font-semibold text-ink">{n.title}</p>
                  <span className="shrink-0 text-[0.7rem] text-ink-faint">Sent {fmt(n.request.createdAt)}</span>
                </div>
                <p className="text-xs text-ink-faint">
                  {n.sellerName}
                  {paused && " · Unpublished until resolved"}
                  {n.request.followUpCount > 0 && ` · ${n.request.followUpCount} follow-up${n.request.followUpCount === 1 ? "" : "s"}`}
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {preview(n.slug)}
                  <button type="button" onClick={() => onFollow(n)} className={BTN_WARN}>
                    Follow up
                  </button>
                </div>
              </div>
            );
          })}
        </>
      )}

      {data.legalNames.length > 0 && (
        <>
          <SectionTitle icon={<IdCard size={13} className="text-[#2563EB]" />} count={data.legalNames.length}>
            Legal name changed by seller
          </SectionTitle>
          {data.legalNames.map((n) => (
            <Link
              key={n.id}
              href="/dashboard/admin/verification"
              onClick={onNavigate}
              className="block border-b border-rule px-4 py-2.5 last:border-b-0 hover:bg-paper-sunk"
            >
              <span className="flex items-baseline justify-between gap-2">
                <span className="truncate text-sm font-semibold text-ink">{n.sellerName}</span>
                <span className="shrink-0 text-[0.7rem] text-ink-faint">{fmt(n.createdAt)}</span>
              </span>
              <span className="mt-0.5 block text-xs text-ink-soft">
                <span className="line-through decoration-ink-faint/60">{n.oldName || "(none)"}</span>
                <span className="mx-1.5 text-ink-faint">&rarr;</span>
                <span className="font-semibold text-ink">{n.newName || "(none)"}</span>
              </span>
              <span className="mt-0.5 block text-[0.7rem] font-semibold text-[#2563EB]">
                {n.verificationStatus === "pending" ? "Waiting for review - check it against the ID" : "Check it on the Verification page"}
              </span>
            </Link>
          ))}
        </>
      )}

      {data.recent.length > 0 && (
        <>
          <SectionTitle icon={<CheckCircle2 size={13} className="text-ink-faint" />} count={data.recent.length}>
            Resolved in the last 7 days
          </SectionTitle>
          {data.recent.map((n) => {
            const label = recentLabel(n);
            return (
              <Link
                key={n.listingId}
                href={`/listing/${n.slug}`}
                target="_blank"
                rel="noreferrer"
                onClick={onNavigate}
                className="flex items-baseline justify-between gap-2 border-b border-rule px-4 py-2.5 last:border-b-0 hover:bg-paper-sunk"
              >
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium text-ink">{n.title}</span>
                  <span className={`text-xs font-semibold ${label.tone}`}>{label.text}</span>
                </span>
                <span className="shrink-0 text-[0.7rem] text-ink-faint">{fmt(n.resolvedAt)}</span>
              </Link>
            );
          })}
        </>
      )}
    </>
  );
}

function seenKey(id: string, stamp: string) {
  return `durqo-admin-notif-seen-${id}-${stamp}`;
}

export default function AdminNotificationsBell({ onToast }: { onToast?: (t: { title: string; body: string; href: string }) => void }) {
  const pathname = usePathname();
  const router = useRouter();
  const [data, setData] = useState<AdminNotifications | null>(null);
  const [open, setOpen] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<Parameters<typeof ActionRequiredDialog>[0]["mode"]>(null);
  const [, startTransition] = useTransition();
  // Dec 17, 2026: "To do" (what needs checking) and "History" (what was
  // done, written out; admin_activity).
  const [tab, setTab] = useState<"todo" | "history">("todo");
  const [history, setHistory] = useState<ActivityRow[] | null>(null);
  const loadHistory = useCallback(async () => {
    const rows = await getAdminActivity(40).catch(() => null);
    if (rows) setHistory(rows);
  }, []);

  const load = useCallback(async (withToast: boolean) => {
    const d = await getAdminNotifications().catch(() => null);
    if (!d) return;
    setData(d);
    if (!withToast || !onToast) return;
    // One-time popup for the newest seller update or new listing to review.
    const candidates = [
      ...d.responded.map((n) => ({
        href: "/dashboard/admin/listings",
        key: seenKey(n.request.id, n.request.sellerRespondedAt ?? ""),
        title: `Seller updated "${n.title}"`,
        body: n.request.sellerResponse || "They say the Action required changes are done. Open notifications to check and approve.",
      })),
      ...d.inReview.map((n) => ({
        href: "/dashboard/admin/listings",
        key: seenKey(n.listingId, "review"),
        title: `New listing to review: "${n.title}"`,
        body: `${n.sellerName} · ${fmtUSD(n.price)}`,
      })),
      ...d.legalNames.map((n) => ({
        key: seenKey(n.id, "legal-name"),
        title: `${n.sellerName} changed their legal name`,
        body: `${n.oldName || "(none)"} → ${n.newName || "(none)"}`,
        href: "/dashboard/admin/verification",
      })),
    ];
    const fresh = candidates.find((c) => {
      try {
        return !window.localStorage.getItem(c.key);
      } catch {
        return false;
      }
    });
    if (fresh) {
      onToast({ title: fresh.title, body: fresh.body, href: fresh.href });
      try {
        for (const c of candidates) window.localStorage.setItem(c.key, "1");
      } catch {
        /* ignore */
      }
    }
  }, [onToast]);

  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) void load(true);
    });
    return () => {
      cancelled = true;
    };
  }, [pathname, load]);

  function run(listingId: string, fn: () => Promise<unknown>) {
    setBusyId(listingId);
    setError(null);
    startTransition(async () => {
      try {
        await fn();
        await load(false);
        if (history) void loadHistory();
        router.refresh();
      } catch (e) {
        setError(e instanceof Error ? e.message : "Something went wrong. Please try again.");
      } finally {
        setBusyId(null);
      }
    });
  }

  // Dec 17, 2026: legal name changes count until the panel has been opened
  // once after they arrived (remembered per change in this browser).
  const [openedTick, setOpenedTick] = useState(0);
  const unseenNames = (data?.legalNames ?? []).filter((n) => {
    void openedTick;
    try {
      return typeof window !== "undefined" && !window.localStorage.getItem(seenKey(n.id, "legal-name-opened"));
    } catch {
      return false;
    }
  }).length;
  const count = (data?.responded.length ?? 0) + (data?.inReview.length ?? 0) + unseenNames;
  function markNamesOpened() {
    try {
      for (const n of data?.legalNames ?? []) window.localStorage.setItem(seenKey(n.id, "legal-name-opened"), "1");
    } catch {
      /* ignore */
    }
    setOpenedTick((t) => t + 1);
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          if (!open) markNamesOpened();
          setOpen((v) => !v);
        }}
        aria-label={count ? `Notifications, ${count} to check` : "Notifications"}
        aria-expanded={open}
        className="relative grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-white/10 bg-white/[0.07] text-white/80 transition hover:bg-white/[0.12] hover:text-white"
      >
        <Bell size={18} />
        {count > 0 && (
          <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-danger px-1 text-[0.65rem] font-bold text-white ring-2 ring-[#0B1324]">
            {count}
          </span>
        )}
      </button>

      {open && (
        <div className="fixed inset-0 z-[60]">
          <div className="absolute inset-0 bg-ink/30 md:bg-transparent" aria-hidden onClick={() => setOpen(false)} />
          <div
            role="dialog"
            aria-label="Notifications"
            className="absolute inset-x-0 bottom-0 flex max-h-[80vh] flex-col overflow-hidden rounded-t-2xl border border-rule bg-paper-raised shadow-[var(--shadow-lift)] md:inset-x-auto md:bottom-auto md:right-[max(1.5rem,calc((100vw-1600px)/2+1.5rem))] md:top-[168px] md:max-h-[calc(100dvh-190px)] md:w-[420px] md:rounded-2xl"
          >
            <div className="flex items-center justify-between border-b border-rule px-4 py-3">
              <div>
                <p className="text-sm font-semibold text-ink">Notifications</p>
                <p className="text-xs text-ink-faint">{count ? `${count} to check` : "You're all caught up"}</p>
              </div>
              <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="rounded-md p-1 text-ink-faint hover:bg-paper-sunk hover:text-ink">
                <X size={16} />
              </button>
            </div>
            <div className="flex gap-1 border-b border-rule px-3 py-2" role="tablist">
              {(["todo", "history"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  role="tab"
                  aria-selected={tab === t}
                  onClick={() => {
                    setTab(t);
                    if (t === "history") void loadHistory();
                  }}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    tab === t ? "bg-brand-strong text-white" : "text-ink-soft hover:bg-paper-sunk hover:text-ink"
                  }`}
                >
                  {t === "todo" ? `To do${count ? ` (${count})` : ""}` : "History"}
                </button>
              ))}
            </div>
            {error && <p className="border-b border-rule bg-danger-soft px-4 py-2 text-xs text-danger">{error}</p>}
            <div className="overflow-y-auto">
              {tab === "history" ? (
                history ? (
                  <AdminActivityList rows={history} compact onNavigate={() => setOpen(false)} />
                ) : (
                  <p className="px-4 py-8 text-center text-sm text-ink-faint">Loading&hellip;</p>
                )
              ) : data ? (
                <AdminNotificationsPanel
                  data={data}
                  busyId={busyId}
                  onApprove={(id) => run(id, () => setListingStatus(id, "published"))}
                  onResolve={(reqId, id) => run(id, () => resolveListingAction(reqId))}
                  onAction={(l) => setDialog({ kind: "new", listingId: l.listingId, title: l.title, live: l.status === "published" })}
                  onFollow={(l) => setDialog({ kind: "follow", title: l.title, request: l.request })}
                  onNavigate={() => setOpen(false)}
                />
              ) : (
                <p className="px-4 py-8 text-center text-sm text-ink-faint">Loading&hellip;</p>
              )}
            </div>
            <Link
              href={tab === "history" ? "/dashboard/admin/activity" : "/dashboard/admin/listings"}
              onClick={() => setOpen(false)}
              className="border-t border-rule px-4 py-2.5 text-center text-xs font-semibold text-brand-hover hover:bg-paper-sunk"
            >
              {tab === "history" ? "See full history" : "Open all listings"}
            </Link>
          </div>
        </div>
      )}

      <ActionRequiredDialog
        mode={dialog}
        onClose={() => {
          setDialog(null);
          void load(false);
          router.refresh();
        }}
      />
    </>
  );
}

// Dec 25, 2026: the seller asked for Featured ($5 / 7 days) when submitting.
function FeaturedTag() {
  return (
    <span className="mt-1.5 inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[0.7rem] font-semibold text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200">
      &#9733; Wants Featured &middot; ${FEATURED_PRICE_USD} / {FEATURED_DAYS} days
    </span>
  );
}
