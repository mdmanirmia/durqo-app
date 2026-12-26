import Link from "next/link";
import { BadgeCheck, CircleDashed, Clock3, MinusCircle, ShieldCheck, AlertCircle, Plug, FileSearch } from "lucide-react";
import {
  CHECK_LABELS,
  REVENUE_STATUS_LABELS,
  dateLabel,
  missingForBadge,
  periodLabel,
  type ListingVerification,
  type PublicCheck,
} from "@/lib/verification";

// Verification Panel (listing page). Shows each check separately with its
// method, period and date, so a buyer can see exactly what Durqo verified
// and what it did not. Dec 26, 2026.

type RowState = "verified" | "not_verified" | "expired" | "invalidated" | "not_applicable";

const STATE_TEXT: Record<RowState, string> = {
  verified: "Verified",
  not_verified: "Not yet verified",
  expired: "Expired",
  invalidated: "Needs re-check",
  not_applicable: "Not applicable",
};

function StateIcon({ state }: { state: RowState }) {
  if (state === "verified") return <BadgeCheck size={18} className="text-white" fill="#10B981" aria-hidden />;
  if (state === "expired") return <Clock3 size={18} className="text-[#B45309]" aria-hidden />;
  if (state === "invalidated") return <AlertCircle size={18} className="text-[#B45309]" aria-hidden />;
  if (state === "not_applicable") return <MinusCircle size={18} className="text-ink-faint" aria-hidden />;
  return <CircleDashed size={18} className="text-ink-faint" aria-hidden />;
}

function SourceChip({ kind }: { kind?: string }) {
  if (!kind) return null;
  const connected = kind === "connected_source";
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
        connected ? "bg-[#EEF2FF] text-[#3730A3]" : "bg-[#F1F5F9] text-[#334155]"
      }`}
    >
      {connected ? <Plug size={11} aria-hidden /> : <FileSearch size={11} aria-hidden />}
      {connected ? "Connected source" : "Reviewed by Durqo"}
    </span>
  );
}

function Row({ label, state, detail, chip, note }: { label: string; state: RowState; detail?: string; chip?: React.ReactNode; note?: string }) {
  return (
    <li className="flex gap-3 px-5 py-3.5 sm:px-6">
      <span className="mt-0.5 shrink-0">
        <StateIcon state={state} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="text-sm font-semibold text-ink">{label}</span>
          {chip}
        </div>
        {detail && <p className="mt-0.5 text-[13px] leading-5 text-ink-soft">{detail}</p>}
        {note && <p className="mt-0.5 text-[13px] leading-5 text-[#92400E]">{note}</p>}
      </div>
      <span
        className={`shrink-0 self-start pt-0.5 text-xs font-semibold ${
          state === "verified" ? "text-brand-hover" : state === "expired" || state === "invalidated" ? "text-[#B45309]" : "text-ink-faint"
        }`}
      >
        {STATE_TEXT[state]}
      </span>
    </li>
  );
}

function checkDetail(c: PublicCheck) {
  const parts: string[] = [];
  if (c.methodLabel) parts.push(c.methodLabel);
  const period = periodLabel(c.periodStart, c.periodEnd);
  if (period) parts.push(period);
  if (c.verifiedAt) parts.push(`checked ${dateLabel(c.verifiedAt)}`);
  if (c.state === "verified" && c.expiresAt) parts.push(`valid until ${dateLabel(c.expiresAt)}`);
  if (c.summary) parts.push(c.summary);
  return parts.join(" · ");
}

export default function VerificationPanel({ v }: { v: ListingVerification }) {
  const missing = missingForBadge(v);
  const revenueNote =
    v.revenueStatus === "pre_revenue"
      ? REVENUE_STATUS_LABELS.pre_revenue
      : v.revenueStatus === "not_disclosed"
        ? "The seller has not disclosed revenue, so this listing cannot be Verified."
        : v.revenueStatus === "revenue"
          ? REVENUE_STATUS_LABELS.revenue
          : v.reportsIncome
            ? "Seller-reported income, not yet checked by Durqo."
            : "No income reported by the seller.";

  const rowFor = (type: "ownership" | "revenue" | "profit" | "traffic") => {
    const c = v.checks[type];
    return (
      <Row
        key={type}
        label={CHECK_LABELS[type]}
        state={c.state}
        chip={c.state === "verified" ? <SourceChip kind={c.sourceKind} /> : undefined}
        detail={
          c.state === "verified" || c.state === "expired" || c.state === "invalidated"
            ? checkDetail(c)
            : type === "ownership"
              ? "Control of the asset and the seller's right to sell it."
              : type === "revenue"
                ? revenueNote
                : type === "profit"
                  ? "Expenses for the same months, checked against evidence."
                  : "Analytics from the source."
        }
        note={c.state === "invalidated" && c.endedReason ? `${c.endedReason} Durqo will check it again.` : undefined}
      />
    );
  };

  return (
    <section
      id="verification"
      className="overflow-hidden rounded-2xl border border-rule bg-paper-raised shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-rule px-5 py-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#F3F5F7] text-brand-hover ring-1 ring-[#E8EBEF]">
            <ShieldCheck size={17} />
          </span>
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-ink sm:text-lg">Verification</h2>
            <p className="mt-0.5 text-xs text-ink-faint">What Durqo has checked for this listing</p>
          </div>
        </div>
        {v.isVerified ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#ECFDF5] px-3 py-1 text-xs font-semibold text-[#047857] ring-1 ring-[#A7F3D0]">
            <BadgeCheck size={14} fill="#10B981" className="text-white" aria-hidden />
            Verified listing
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F1F5F9] px-3 py-1 text-xs font-semibold text-[#334155] ring-1 ring-[#E2E8F0]">
            <FileSearch size={14} aria-hidden />
            Reviewed by Durqo
          </span>
        )}
      </div>

      <ul className="divide-y divide-rule">
        <Row
          label="Listing review"
          state={v.reviewed ? "verified" : "not_verified"}
          chip={v.reviewed ? <SourceChip kind="manual_review" /> : undefined}
          detail="Listing details checked by the Durqo team before going live."
        />
        <Row
          label="Seller identity"
          state={v.identityVerified ? "verified" : "not_verified"}
          chip={v.identityVerified ? <SourceChip kind="manual_review" /> : undefined}
          detail="Government ID reviewed by Durqo."
        />
        {rowFor("ownership")}
        {rowFor("revenue")}
        {rowFor("profit")}
        {rowFor("traffic")}
      </ul>

      <div className="border-t border-rule bg-[#F8FAFC] px-5 py-3.5 text-[13px] leading-5 text-ink-soft sm:px-6">
        {v.isVerified ? (
          <p>
            This listing meets Durqo&rsquo;s Verified listing requirements. Verification confirms the evidence
            listed above at the dates shown; it is not a guarantee of future income.
          </p>
        ) : (
          <p>
            Not yet a Verified listing{missing.length ? <> &middot; still needed: {missing.join(", ")}</> : null}. Ask
            the seller for evidence and keep the deal on Durqo.
          </p>
        )}
        <Link href="/verify-before-buying#verified-listings" className="mt-1 inline-block font-semibold text-brand-hover hover:underline">
          What each check means
        </Link>
      </div>
    </section>
  );
}
