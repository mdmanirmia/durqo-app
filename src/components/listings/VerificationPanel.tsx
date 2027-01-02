import Link from "next/link";
import { BadgeCheck, CircleDashed, Clock3, MinusCircle, ShieldCheck, AlertCircle, Plug, FileSearch } from "lucide-react";
import {
  CHECK_LABELS,
  dateLabel,
  periodLabel,
  reportedBySeller,
  type ListingVerification,
  type PublicCheck,
  dataUpTo,
  isStaleCheck,
} from "@/lib/verification";

// Verification Panel (listing page). Dec 26, 2026; Edition 2 the same day:
// shows only what Durqo actually checked (with how and when). Anything not
// checked is listed once as "reported by the seller" instead of a row of
// grey "Not yet verified" lines, and buyers are pointed to connected
// accounts, never to screenshots.

type RowState = "verified" | "not_verified" | "expired" | "invalidated" | "not_applicable";

const STATE_TEXT: Record<RowState, string> = {
  verified: "Verified",
  not_verified: "Not verified",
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

// 26 Dec 2026 (owner): how each check was done must be clear at a glance.
const METHOD_CHIP: Record<string, string> = {
  ga4_connected: "Google Analytics connected",
  stripe_connected: "Stripe connected",
  woocommerce_connected: "WooCommerce connected",
  paddle_connected: "Paddle connected",
  lemonsqueezy_connected: "Lemon Squeezy connected",
  gumroad_connected: "Gumroad connected",
  envato_connected: "Envato connected",
  video_walkthrough: "Screen recording",
  live_call: "Live video call",
  proof_screenshots: "Seller's screenshots",
  durqo_access: "Access given to Durqo",
  ownership_documents: "Documents in the seller's verified name",
};

function SourceChip({ kind, method }: { kind?: string; method?: string }) {
  if (!kind) return null;
  const connected = kind === "connected_source";
  const text = (method && METHOD_CHIP[method]) || (connected ? "Connected source" : "Reviewed by Durqo");
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
        connected ? "bg-[#EEF2FF] text-[#3730A3]" : "bg-[#F1F5F9] text-[#334155]"
      }`}
    >
      {connected ? <Plug size={11} aria-hidden /> : <FileSearch size={11} aria-hidden />}
      {text}
    </span>
  );
}

function Row({ label, state, detail, chip, note, stale }: { label: string; state: RowState; detail?: string; chip?: React.ReactNode; note?: string; stale?: boolean }) {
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
        {detail && <p className="mt-0.5 text-justify text-[13px] leading-5 text-ink-soft">{detail}</p>}
        {/* 28 Dec 2026 (owner): light red so buyers notice an old check; the badge stays. */}
        {stale && (
          <span className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-danger-soft px-2.5 py-0.5 text-[11px] font-semibold text-danger">
            <Clock3 size={11} aria-hidden />
            Checked 6+ months ago
          </span>
        )}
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
  // 28 Dec 2026 (owner): no expiry. Show when it was checked and how recent the data is.
  if (c.verifiedAt) parts.push(`Verified on ${dateLabel(c.verifiedAt)}`);
  const upTo = c.type !== "ownership" ? dataUpTo(c.periodEnd) : null;
  if (upTo) parts.push(`data up to ${upTo}`);
  else {
    const period = periodLabel(c.periodStart, c.periodEnd);
    if (period) parts.push(period);
  }
  if (c.summary) parts.push(c.summary);
  return parts.join(" · ");
}

export default function VerificationPanel({ v }: { v: ListingVerification }) {
  const shown = (["ownership", "revenue", "traffic"] as const).filter((t) => {
    const st = v.checks[t].state;
    return st === "verified" || st === "expired" || st === "invalidated";
  });
  // 26 Dec 2026 (owner): no traffic or no revenue means nothing to report or check.
  const reported = reportedBySeller(v).filter(
    (t) => (t !== "revenue" || v.reportsIncome || v.revenueStatus === "revenue") && (t !== "traffic" || v.reportsTraffic)
  );
  const ownershipOpen = v.checks.ownership.state !== "verified";
  // 28 Dec 2026 (owner): a pre-revenue business confirmed by Durqo gets its
  // own green row (below), not a grey line.
  const revenueLine =
    v.revenueStatus === "not_disclosed"
        ? "The seller has not disclosed revenue."
        : null;

  const rowFor = (type: "ownership" | "revenue" | "profit" | "traffic") => {
    const c = v.checks[type];
    return (
      <Row
        key={type}
        label={CHECK_LABELS[type]}
        state={c.state}
        chip={c.state === "verified" ? <SourceChip kind={c.sourceKind} method={c.method} /> : undefined}
        detail={checkDetail(c)}
        stale={c.state === "verified" && type !== "ownership" && isStaleCheck(c.verifiedAt)}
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
        {/* 26 Dec 2026 (owner): the badge no longer waits for the seller's ID;
            identity is checked before payout, NDAs and agreements. */}
        {v.identityVerified && (
          <Row label="Seller identity" state="verified" chip={<SourceChip kind="manual_review" />} detail="Government ID reviewed by Durqo." />
        )}
        {shown.map((t) => rowFor(t))}
        {v.revenueStatus === "pre_revenue" && v.checks.revenue.state !== "verified" && (
          <Row
            label="Revenue"
            state="verified"
            chip={<SourceChip kind="manual_review" />}
            detail={`Pre-revenue: Durqo confirmed the business has no income yet${
              v.revenueStatusSetAt
                ? ` (checked on ${new Date(v.revenueStatusSetAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })})`
                : ""
            }. Nothing to verify until it starts earning.`}
          />
        )}
        {/* 30 Dec 2026 (owner): checks that aren't verified are rows like the others, not notes below. */}
        {ownershipOpen && (
          <Row
            label="Business ownership"
            state="not_verified"
            detail="The seller has not connected an account that shows they control the business, or shared enough proof for Durqo to confirm it. Ownership is still confirmed at handover in the Transfer Room, before the seller is paid."
          />
        )}
        {reported.map((t) => (
          <Row
            key={`open-${t}`}
            label={CHECK_LABELS[t]}
            state="not_verified"
            detail={
              t === "revenue"
                ? "The seller has not connected an income source or shared enough proof for Durqo to confirm it. The revenue shown is as reported by the seller."
                : "The seller has not connected Google Analytics or Search Console, or shared enough proof for Durqo to confirm it. The traffic shown is as reported by the seller."
            }
          />
        ))}
        {!v.identityVerified && (
          <Row
            label="Seller identity"
            state="not_verified"
            detail="The seller has not verified their government ID with Durqo. They must do it before any deal can start, because the NDA and the purchase agreement are signed with their real legal name, and Durqo does not pay a seller whose ID is not verified."
          />
        )}
      </ul>

      {revenueLine && (
        <div className="border-t border-rule px-5 py-3.5 text-[13px] leading-6 text-ink-soft sm:px-6">
          <p>{revenueLine}</p>
        </div>
      )}

      <div className="border-t border-rule bg-[#F8FAFC] px-5 py-3.5 text-[13px] leading-5 text-ink-soft sm:px-6">
        {v.isVerified ? (
          <p>
            This listing meets Durqo&rsquo;s Verified listing requirements. Verification confirms the evidence
            listed above at the dates shown; it is not a guarantee of future income.
          </p>
        ) : (
          <p>
            Not yet a Verified listing. Ask the seller to get these checks done on Durqo, and keep the deal on Durqo so
            your payment is protected until handover.
          </p>
        )}
        <Link href="/verify-before-buying#verified-listings" className="mt-1 inline-block font-semibold text-brand-hover hover:underline">
          What each check means
        </Link>
      </div>
    </section>
  );
}
