"use client";

// Dec 17, 2026 ("notification ki ki kora hoiche oi gulo likha thakbe jeno
// ami pore bujte pari"): the written history of what was done, by whom and
// when (admin_activity). Used in the admin bell's History tab and on
// /dashboard/admin/activity.

import Link from "next/link";
import {
  AlertTriangle,
  ArrowUpRight,
  BadgeCheck,
  CheckCircle2,
  CircleDollarSign,
  FileUp,
  IdCard,
  Mail,
  MessageSquareReply,
  PauseCircle,
  RotateCcw,
  ShieldCheck,
  ShieldX,
  XCircle,
  type LucideIcon,
} from "lucide-react";
import type { ActivityRow } from "@/lib/admin-activity";

const KIND: Record<string, { icon: LucideIcon; tone: string }> = {
  listing_published: { icon: CheckCircle2, tone: "bg-brand-soft text-brand-strong" },
  listing_unpublished: { icon: PauseCircle, tone: "bg-paper-sunk text-ink-soft" },
  listing_archived: { icon: XCircle, tone: "bg-paper-sunk text-ink-soft" },
  listing_rejected: { icon: XCircle, tone: "bg-danger-soft text-danger" },
  listing_status_changed: { icon: RotateCcw, tone: "bg-paper-sunk text-ink-soft" },
  action_required_sent: { icon: AlertTriangle, tone: "bg-[#FEF3C7] text-[#92400E]" },
  action_required_paused: { icon: AlertTriangle, tone: "bg-[#FEF3C7] text-[#92400E]" },
  action_required_follow_up: { icon: RotateCcw, tone: "bg-[#FEF3C7] text-[#92400E]" },
  action_required_resolved: { icon: CheckCircle2, tone: "bg-brand-soft text-brand-strong" },
  action_required_seller_done: { icon: MessageSquareReply, tone: "bg-[#DBEAFE] text-[#1D4ED8]" },
  verification_submitted: { icon: FileUp, tone: "bg-[#DBEAFE] text-[#1D4ED8]" },
  verification_name_corrected: { icon: IdCard, tone: "bg-[#DBEAFE] text-[#1D4ED8]" },
  verification_approved: { icon: ShieldCheck, tone: "bg-brand-soft text-brand-strong" },
  verification_rejected: { icon: ShieldX, tone: "bg-danger-soft text-danger" },
  payout_access_granted: { icon: BadgeCheck, tone: "bg-brand-soft text-brand-strong" },
  payout_access_removed: { icon: BadgeCheck, tone: "bg-paper-sunk text-ink-soft" },
  legal_name_changed_by_admin: { icon: IdCard, tone: "bg-paper-sunk text-ink-soft" },
  legal_name_changed_by_seller: { icon: IdCard, tone: "bg-[#DBEAFE] text-[#1D4ED8]" },
  withdrawal_status_changed: { icon: CircleDollarSign, tone: "bg-paper-sunk text-ink-soft" },
  winback_emails_sent: { icon: Mail, tone: "bg-emerald-50 text-emerald-700" },
  listing_check_verified: { icon: ShieldCheck, tone: "bg-brand-soft text-brand-strong" },
  listing_check_ended: { icon: ShieldX, tone: "bg-paper-sunk text-ink-soft" },
  listing_revenue_status_set: { icon: CircleDollarSign, tone: "bg-[#DBEAFE] text-[#1D4ED8]" },
  listing_proof_requested: { icon: Mail, tone: "bg-amber-50 text-amber-700" },
  order_refunded: { icon: RotateCcw, tone: "bg-paper-sunk text-ink-soft" },
};

function when(iso: string) {
  return new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

function who(r: ActivityRow) {
  if (r.actorRole === "seller") return `Seller${r.actorName ? ` · ${r.actorName}` : ""}`;
  if (r.actorRole === "buyer") return `Buyer${r.actorName ? ` · ${r.actorName}` : ""}`;
  if (r.actorRole === "system") return "Automatic";
  return `Admin${r.actorName ? ` · ${r.actorName}` : ""}`;
}

export default function AdminActivityList({
  rows,
  compact = false,
  onNavigate,
}: {
  rows: ActivityRow[];
  compact?: boolean;
  onNavigate?: () => void;
}) {
  if (rows.length === 0) {
    return (
      <div className="px-6 py-10 text-center">
        <p className="text-sm font-semibold text-ink">No history yet</p>
        <p className="mt-1 text-xs text-ink-faint">From now on, every approval, rejection, Action required and verification decision is written here.</p>
      </div>
    );
  }
  return (
    <ul>
      {rows.map((r) => {
        const k = KIND[r.kind] ?? { icon: RotateCcw, tone: "bg-paper-sunk text-ink-soft" };
        const Icon = k.icon;
        return (
          <li key={r.id} className={`flex gap-3 border-b border-rule last:border-b-0 ${compact ? "px-4 py-3" : "px-5 py-4"}`}>
            <span className={`mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg ${k.tone}`}>
              <Icon size={15} />
            </span>
            <div className="min-w-0 flex-1">
              <p className={`font-semibold leading-snug text-ink ${compact ? "text-[0.85rem]" : "text-sm"}`}>{r.title}</p>
              {r.details && (
                <p className={`mt-1 whitespace-pre-line leading-relaxed text-ink-soft ${compact ? "line-clamp-4 text-xs" : "text-[0.85rem]"}`}>{r.details}</p>
              )}
              <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.72rem] text-ink-faint">
                <span>{who(r)}</span>
                <span aria-hidden>·</span>
                <time dateTime={r.createdAt}>{when(r.createdAt)}</time>
                {r.link && (
                  <Link
                    href={r.link}
                    onClick={onNavigate}
                    className="inline-flex items-center gap-0.5 font-semibold text-brand-hover hover:underline"
                  >
                    Open <ArrowUpRight size={12} />
                  </Link>
                )}
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
