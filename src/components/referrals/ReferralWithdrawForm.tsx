"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import PayoutMethodIcon from "@/components/ui/PayoutMethodIcon";
import { fmtUSD2, fmtBDTWhole } from "@/lib/format";
import { requestReferralWithdrawal } from "@/lib/actions/referral-withdraw";

// Dec 21, 2026: Refer & Earn withdrawal form. Same methods and fields as
// the seller Earnings page; the whole available balance is withdrawn.
const METHODS = [
  { id: "bank_transfer", label: "Bank Transfer" },
  { id: "bkash", label: "bKash" },
  { id: "nagad", label: "Nagad" },
  { id: "rocket", label: "Rocket" },
  { id: "paypal", label: "PayPal" },
  { id: "wise", label: "Wise" },
] as const;
type MethodId = (typeof METHODS)[number]["id"];
const MFS = new Set<MethodId>(["bkash", "nagad", "rocket"]);

const FIELDS: Record<MethodId, { key: string; label: string; placeholder: string }[]> = {
  bank_transfer: [
    { key: "bankName", label: "Bank Name", placeholder: "e.g. Dutch-Bangla Bank" },
    { key: "accountName", label: "Account Name", placeholder: "Account holder's full name" },
    { key: "accountNumber", label: "Account Number", placeholder: "Account number" },
    { key: "routingSwift", label: "Routing / SWIFT", placeholder: "Routing number or SWIFT code" },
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
  const [method, setMethod] = useState<MethodId>("bkash");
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
      <div className="mb-3 flex flex-wrap gap-2">
        {METHODS.map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => {
              setMethod(m.id);
              setError(null);
            }}
            className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-medium ${
              method === m.id ? "border-brand-strong bg-brand-soft text-brand-strong" : "border-rule-strong text-ink-soft hover:border-brand-strong"
            }`}
          >
            <PayoutMethodIcon method={m.id} size={13} />
            {m.label}
          </button>
        ))}
      </div>
      <div className="mb-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
        {fields.map((f) => (
          <div key={f.key}>
            <label className="mb-1 block text-xs text-ink-faint">{f.label}</label>
            <input
              type="text"
              value={values[`${method}.${f.key}`] ?? ""}
              onChange={(e) => setValues((v) => ({ ...v, [`${method}.${f.key}`]: e.target.value }))}
              placeholder={f.placeholder}
              className="w-full rounded-lg border border-rule-strong bg-paper px-3 py-2 text-sm focus:border-brand-strong focus:outline-none"
            />
          </div>
        ))}
      </div>
      {isMfs && <p className="mb-3 text-xs text-ink-faint">Paid in taka at today&rsquo;s rate. Limits: ৳50,000 a day and ৳300,000 a month per method.</p>}
      {error && <p className="mb-3 text-sm text-danger">{error}</p>}
      <button
        type="button"
        onClick={submit}
        disabled={busy}
        className="w-full rounded-xl bg-brand px-5 py-3 text-sm font-bold text-white transition-colors hover:bg-brand-hover disabled:opacity-60"
      >
        {busy ? "Submitting…" : `Withdraw ${fmtUSD2(availableUsd)}${isMfs ? ` (${fmtBDTWhole(availableUsd * mfsRate)})` : ""}`}
      </button>
    </div>
  );
}
