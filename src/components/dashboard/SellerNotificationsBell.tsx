"use client";

// Dec 13, 2026 ("tader portal e o notifications action required and in
// details dekhanor bebostha"): notification bell in the seller portal's
// header band. Lists every open admin "Action required" request on the
// seller's listings with its full details (and whether the listing has been
// unpublished until it is fixed), plus what was resolved in the last 14
// days (live again / approved / not approved). Pops a one-time toast for a
// new request, a new reminder or a new resolution.

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AlertTriangle, Bell, CheckCircle2, ChevronDown, Pencil, X, XCircle } from "lucide-react";
import { getMyActionNotifications, type ActionNotification } from "@/lib/data/seller-listings.client";

const fmt = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });

function seenKey(n: ActionNotification) {
  return n.resolvedAt ? `durqo-action-seen-${n.id}-resolved` : `durqo-action-seen-${n.id}-${n.followUps.length}`;
}

function resolvedInfo(n: ActionNotification) {
  if (n.resolvedReason === "archived") {
    return { label: "Not approved", text: "This listing was not approved and has been archived. Contact support@durqo.com if you have questions.", ok: false };
  }
  if (n.previousStatus === "published" && n.listingStatus === "published") {
    return { label: "Live again", text: "Thanks for the updates. Your listing is published again and buyers can see it.", ok: true };
  }
  if (n.listingStatus === "published") {
    return { label: "Approved & published", text: "Your listing was approved and is now live on the marketplace.", ok: true };
  }
  return { label: "Resolved", text: "Our team marked this request as resolved.", ok: true };
}

function ResolvedItem({ n, onNavigate }: { n: ActionNotification; onNavigate: () => void }) {
  const info = resolvedInfo(n);
  return (
    <div className="border-b border-rule px-4 py-4 last:border-b-0">
      <div className="flex items-start gap-3">
        <span className={`mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full ${info.ok ? "bg-brand-soft text-brand-strong" : "bg-paper-sunk text-ink-soft"}`}>
          {info.ok ? <CheckCircle2 size={16} /> : <XCircle size={16} />}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-2">
            <p className={`text-xs font-semibold ${info.ok ? "text-brand-strong" : "text-ink-soft"}`}>{info.label}</p>
            <span className="shrink-0 text-[0.7rem] text-ink-faint">{fmt(n.resolvedAt!)}</span>
          </div>
          <p className="mt-0.5 text-sm font-semibold leading-snug text-ink">{n.listingTitle}</p>
          <p className="mt-1 text-xs leading-relaxed text-ink-soft">{info.text}</p>
          {info.ok && n.listingStatus === "published" && n.listingSlug && (
            <Link
              href={`/listing/${n.listingSlug}`}
              onClick={onNavigate}
              className="mt-2 inline-flex items-center rounded-lg border border-rule-strong px-3 py-1.5 text-xs font-semibold text-ink-soft hover:text-ink"
            >
              View listing
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}

export function NotificationItem({ n, onNavigate }: { n: ActionNotification; onNavigate: () => void }) {
  const [expanded, setExpanded] = useState(false);
  if (n.resolvedAt) return <ResolvedItem n={n} onNavigate={onNavigate} />;
  const responded = !!n.sellerRespondedAt;
  const paused = n.previousStatus === "published" && n.listingStatus === "draft";
  const lastFollowUp = n.followUps.length ? n.followUps[n.followUps.length - 1] : null;
  const long = n.message.length > 220 || n.items.length > 4 || (n.message.length > 120 && n.items.length > 2);
  return (
    <div className="border-b border-rule px-4 py-4 last:border-b-0">
      <div className="flex items-start gap-3">
        <span className={`mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full ${responded ? "bg-brand-soft text-brand-strong" : "bg-danger-soft text-danger"}`}>
          {responded ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-2">
            <p className={`text-xs font-semibold ${responded ? "text-brand-strong" : "text-danger"}`}>
              {responded ? "Sent for review" : lastFollowUp ? "Reminder: action required" : "Action required"}
            </p>
            <span className="shrink-0 text-[0.7rem] text-ink-faint">{fmt(lastFollowUp?.at ?? n.createdAt)}</span>
          </div>
          <p className="mt-0.5 text-sm font-semibold leading-snug text-ink">{n.listingTitle}</p>
          {paused && (
            <p className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-danger-soft px-2 py-0.5 text-[0.7rem] font-semibold text-danger">
              Unpublished until fixed, goes live again automatically
            </p>
          )}

          {lastFollowUp?.note && !responded && (
            <p className="mt-2 rounded-md border-l-[3px] border-[#F59E0B] bg-[#FFFBEB] px-2.5 py-1.5 text-xs leading-relaxed text-ink whitespace-pre-line">
              {lastFollowUp.note}
            </p>
          )}

          <div className={!long || expanded ? "" : "max-h-32 overflow-hidden [mask-image:linear-gradient(to_bottom,black_70%,transparent)]"}>
            {n.items.length > 0 && (
              <ul className="mt-2 space-y-1">
                {n.items.map((item) => (
                  <li key={item} className="flex items-start gap-2 text-xs font-medium text-ink">
                    <span className={`mt-[3px] h-3 w-3 shrink-0 rounded-[3px] border-2 ${responded ? "border-brand bg-brand" : "border-danger"}`} aria-hidden />
                    {item}
                  </li>
                ))}
              </ul>
            )}
            {n.message && <p className="mt-2 whitespace-pre-line text-xs leading-relaxed text-ink-soft">{n.message}</p>}
          </div>
          {long && (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-brand-hover"
            >
              {expanded ? "Show less" : "Show full details"}
              <ChevronDown size={12} className={expanded ? "rotate-180" : ""} />
            </button>
          )}

          {!responded && (
            <div className="mt-3 flex flex-wrap gap-2">
              <Link
                href={`/dashboard/seller/listings/${n.listingId}/edit`}
                onClick={onNavigate}
                className="inline-flex items-center gap-1.5 rounded-lg bg-brand-strong px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand"
              >
                <Pencil size={12} /> Update listing
              </Link>
              <Link
                href="/dashboard/seller"
                onClick={onNavigate}
                className="inline-flex items-center rounded-lg border border-rule-strong px-3 py-1.5 text-xs font-semibold text-ink-soft hover:text-ink"
              >
                I&rsquo;ve made the changes
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function SellerNotificationsBell({ onToast }: { onToast?: (t: { title: string; body: string; href: string }) => void }) {
  const pathname = usePathname();
  const [items, setItems] = useState<ActionNotification[]>([]);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    getMyActionNotifications().then((data) => {
      if (cancelled) return;
      setItems(data);
      // One-time popup for something the seller hasn't seen in this browser.
      const fresh = data.find((n) => {
        if (!n.resolvedAt && n.sellerRespondedAt) return false;
        try {
          return !window.localStorage.getItem(seenKey(n));
        } catch {
          return false;
        }
      });
      if (fresh && onToast) {
        if (fresh.resolvedAt) {
          const info = resolvedInfo(fresh);
          onToast({
            title: `${info.label}: "${fresh.listingTitle}"`,
            body: info.text,
            href: fresh.listingStatus === "published" && fresh.listingSlug ? `/listing/${fresh.listingSlug}` : "/dashboard/seller",
          });
        } else {
          const paused = fresh.previousStatus === "published" && fresh.listingStatus === "draft";
          onToast({
            title: fresh.followUps.length ? `Reminder: action required on "${fresh.listingTitle}"` : `Action required on "${fresh.listingTitle}"`,
            body: paused
              ? "Your listing is unpublished until these updates are made. Open notifications for details."
              : fresh.items[0] ?? fresh.message ?? "Open your notifications for details.",
            href: `/dashboard/seller/listings/${fresh.listingId}/edit`,
          });
        }
        try {
          window.localStorage.setItem(seenKey(fresh), "1");
        } catch {
          /* ignore */
        }
      }
    });
    return () => {
      cancelled = true;
    };
    // Re-check on every seller page navigation.
  }, [pathname, onToast]);

  const openItems = items.filter((n) => !n.resolvedAt);
  const unread = openItems.filter((n) => !n.sellerRespondedAt).length;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={unread ? `Notifications, ${unread} need action` : "Notifications"}
        aria-expanded={open}
        className="relative grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-white/10 bg-white/[0.07] text-white/80 transition hover:bg-white/[0.12] hover:text-white"
      >
        <Bell size={18} />
        {unread > 0 && (
          <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-danger px-1 text-[0.65rem] font-bold text-white ring-2 ring-[#0B1324]">
            {unread}
          </span>
        )}
      </button>

      {open && (
        <div className="fixed inset-0 z-[60]">
          <div className="absolute inset-0 bg-ink/30 md:bg-transparent" aria-hidden onClick={() => setOpen(false)} />
          <div
            role="dialog"
            aria-label="Notifications"
            className="absolute inset-x-0 bottom-0 flex max-h-[80vh] flex-col overflow-hidden rounded-t-2xl border border-rule bg-paper-raised shadow-[var(--shadow-lift)] md:inset-x-auto md:bottom-auto md:right-[max(1.5rem,calc((100vw-1600px)/2+1.5rem))] md:top-[168px] md:max-h-[calc(100dvh-190px)] md:w-[400px] md:rounded-2xl"
          >
            <div className="flex items-center justify-between border-b border-rule px-4 py-3">
              <div>
                <p className="text-sm font-semibold text-ink">Notifications</p>
                <p className="text-xs text-ink-faint">{unread ? `${unread} listing${unread === 1 ? "" : "s"} need${unread === 1 ? "s" : ""} your action` : "You're all caught up"}</p>
              </div>
              <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="rounded-md p-1 text-ink-faint hover:bg-paper-sunk hover:text-ink">
                <X size={16} />
              </button>
            </div>
            <div className="overflow-y-auto">
              {items.length === 0 ? (
                <div className="px-6 py-10 text-center">
                  <Bell size={22} className="mx-auto text-ink-faint" />
                  <p className="mt-2 text-sm font-semibold text-ink">No notifications</p>
                  <p className="mt-1 text-xs text-ink-faint">When our team needs something on one of your listings, it will show here.</p>
                </div>
              ) : (
                items.map((n) => <NotificationItem key={n.id} n={n} onNavigate={() => setOpen(false)} />)
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
