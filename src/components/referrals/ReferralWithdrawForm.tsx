"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import PayoutMethodIcon from "@/components/ui/PayoutMethodIcon";
import { fmtUSD2, fmtBDTWhole } from "@/lib/format";
import { requestReferralWithdrawal } from "@/lib/actions/referral-withdraw";

// Dec 21, 2026: Refer & Earn withdrawal form. Same methods and fields as
// the seller Earnings page; the whole available balance is withdrawn.
// Dec 21, 2026 (polish): order the user asked for: Bank Transfer, PayPal,
// Wise, bKash, Rocket, Nagad.
const METHODS = [
  { id: "bank_transfer", label: "Bank Transfer", sub: "Any bank" },
  { id: "paypal", label: "PayPal", sub: "Paid in USD" },
  { id: "wise", label: "Wise", sub: "Paid in USD" },
  { id: "bkash", label: "bKash", sub: "Paid in taka" },
  { id: "rocket", label: "Rocket", sub: "Paid in taka" },
  { id: "nagad", label: "Nagad", sub: "Paid in taka" },
] as const;
type MethodId = (typeof METHODS)[number]["id"];
const MFS = new Set<MethodId>(["bkash", "nagad", "rocket"]);

const FIELDS: Record<MethodId, { key: string; label: string; placeholder: string }[]> = {
  bank_transfer: [
    { key: "bankName", label: "Bank Name", placeholder: "e.g. Dutch-Bangla Bank" },
    { key: "accountName", label: "Account Name", placeholder: "Full name" },
    { key: "accountNumber", label: "Account Number", placeholder: "Account number" },
    { key: "routingSwift", label: "Routing / SWIFT", placeholder: "Routing or SWIFT code" },
  ],
  bkash: [
    { key: "number", label: "bKash Number", placeholder: "01XXXXXXXXX" },
    { key: "accountName", label: "Account Holder Name", placeholder: "Name on the bKash account" },
  ],
  nagad: [
    { key: "number", label: "Nagad Number", placeholder: "01XXXXXXXXX" },
    { key: "accountName", label: "Account Holder Name", placeholder: "Name on the Nagad account" },
  ],
  rocket: [
    { key: "number", label: "Rocket Number", placeholder: "01XXXXXXXXX" },
    { key: "accountName", label: "Account Holder Name", placeholder: "Name on the Rocket account" },
  ],
  paypal: [
    { key: "email", label: "PayPal Email", placeholder: "you@example.com" },
    { key: "accountName", label: "Account Holder Name", placeholder: "Name on the PayPal account" },
  ],
  wise: [
    { key: "email", label: "Wise Email", placeholder: "you@example.com" },
    { key: "accountName", label: "Account Holder Name", placeholder: "Name on the Wise account" },
  ],
};

export default function ReferralWithdrawForm({ availableUsd, mfsRate }: { availableUsd: number; mfsRate: number }) {
  const router = useRouter();
  const [method, setMethod] = useState<MethodId>("bank_transfer");
  const [values, setValues] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const fields = FIELDS[method];
  const isMfs = MFS.has(method);

  async function submit() {
    setError(null);
    const missing = fields.find((f) => !(values[`${method}.${f.key}`] ?? "").trim());
    if (missing) {
      setError(`Please fill in ${missing.label}.`);
      return;
    }
    setBusy(true);
    const details = fields.map((f) => `${f.label}: ${(values[`${method}.${f.key}`] ?? "").trim()}`).join(", ");
    const holderName = (values[`${method}.accountName`] ?? "").trim();
    try {
      const res = await requestReferralWithdrawal({ method, details, holderName });
      if (!res.ok) {
        setError(res.message);
        setBusy(false);
        return;
      }
      setDone(
        `Withdrawal of ${fmtUSD2(res.amount)}${res.bdtAmount != null ? ` (${fmtBDTWhole(res.bdtAmount)})` : ""} requested. We normally pay within 3 to 5 business days.`
      );
      router.refresh();
    } catch {
      setError("Something went wrong. Please try again.");
      setBusy(false);
    }
  }

  if (done) return <p className="rounded-xl border border-brand/30 bg-brand-soft/60 px-4 py-3 text-sm text-brand-strong">{done}</p>;

  return (
    <div>
      <div className="mb-2 text-[11px] font-bold uppercase tracking-[0.1em] text-ink-faint">Payout method</div>
      <div className="mb-5 grid grid-cols-2 gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Payout method">
        {METHODS.map((m) => {
          const active = method === m.id;
          return (
            <button
              key={m.id}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => {
                setMethod(m.id);
                setError(null);
              }}
              className={`relative flex flex-col items-start gap-2 rounded-xl border px-3 py-3 text-left transition-all ${
                active
                  ? "border-brand-strong bg-brand-soft/60 shadow-[0_0_0_3px_rgba(16,185,129,0.12)]"
                  : "border-rule-strong bg-paper hover:border-brand-strong/60"
              }`}
            >
              <PayoutMethodIcon method={m.id} size={14} />
              {active && (
                <span className="absolute right-2.5 top-2.5 grid h-4 w-4 place-items-center rounded-full bg-brand-strong text-[10px] font-bold text-white" aria-hidden>
                  &#10003;
                </span>
              )}
              <span className="w-full min-w-0">
                <span className={`block truncate text-[13px] font-semibold leading-tight ${active ? "text-brand-strong" : "text-ink"}`}>{m.label}</span>
                <span className="mt-0.5 block text-[11px] leading-tight text-ink-faint">{m.sub}</span>
              </span>
            </button>
          );
        })}
      </div>
      <div className="mb-2 text-[11px] font-bold uppercase tracking-[0.1em] text-ink-faint">
        {METHODS.find((m) => m.id === method)?.label} details
      </div>
      <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
        {fields.map((f) => (
          <div key={f.key}>
            <label htmlFor={`rw-${method}-${f.key}`} className="mb-1.5 block text-xs font-semibold text-ink-soft">
              {f.label}
            </label>
            <input
              id={`rw-${method}-${f.key}`}
              type="text"
              value={values[`${method}.${f.key}`] ?? ""}
              onChange={(e) => setValues((v) => ({ ...v, [`${method}.${f.key}`]: e.target.value }))}
              placeholder={f.placeholder}
              className="w-full rounded-xl border border-rule-strong bg-paper px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-faint/70 focus:border-brand-strong focus:outline-none focus:ring-4 focus:ring-brand/10"
            />
          </div>
        ))}
      </div>
      <div className="mb-4 flex items-center justify-between rounded-xl bg-paper-sunk px-4 py-3">
        <span className="text-sm text-ink-soft">You receive</span>
        <span className="mono text-base font-extrabold text-ink">
          {isMfs ? fmtBDTWhole(availableUsd * mfsRate) : fmtUSD2(availableUsd)}
          {isMfs && <span className="ml-1.5 text-xs font-semibold text-ink-faint">({fmtUSD2(availableUsd)})</span>}
        </span>
      </div>
      {isMfs && <p className="mb-3 text-xs leading-relaxed text-ink-faint">Paid in taka at today&rsquo;s rate. Limits: ৳50,000 a day and ৳300,000 a month per method.</p>}
      {error && <p className="mb-3 text-sm text-danger">{error}</p>}
      <button
        type="button"
        onClick={submit}
        disabled={busy}
        className="w-full rounded-xl bg-brand px-5 py-3.5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-brand-hover disabled:opacity-60"
      >
        {busy ? "Submitting…" : `Withdraw ${fmtUSD2(availableUsd)}`}
      </button>
      <p className="mt-2 text-center text-xs text-ink-faint">We normally pay within 3 to 5 business days.</p>
    </div>
  );
}
