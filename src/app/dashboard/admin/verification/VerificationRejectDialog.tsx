"use client";

// Dec 17, 2026: admin dialog for rejecting an identity verification. Tick
// reasons, add details, and choose whether the seller may resubmit.

import { useState } from "react";
import { Check, RotateCcw, Ban, X, XCircle, FileUp, PenLine } from "lucide-react";
import { VERIFICATION_REJECT_REASONS } from "@/lib/verification-reject-email";

type Props = {
  target: { id: string; sellerName: string } | null;
  busy: boolean;
  onCancel: () => void;
  onConfirm: (reasons: string[], message: string, resubmitAllowed: boolean, resubmitScope: "documents" | "name") => void;
};

// Keyed by the seller so the form starts empty for each rejection.
export default function VerificationRejectDialog(props: Props) {
  if (!props.target) return null;
  return <Dialog key={props.target.id} {...props} target={props.target} />;
}

function Dialog({ target, busy, onCancel, onConfirm }: Props & { target: NonNullable<Props["target"]> }) {
  const [reasons, setReasons] = useState<string[]>([]);
  const [custom, setCustom] = useState("");
  const [message, setMessage] = useState("");
  const [resubmitAllowed, setResubmitAllowed] = useState(true);
  // Dec 17, 2026: what to resubmit. Until admin picks, it follows the
  // reasons: only the name-mismatch reason ticked -> "name only".
  const [scopeChoice, setScopeChoice] = useState<"documents" | "name" | null>(null);

  const toggle = (r: string) => setReasons((cur) => (cur.includes(r) ? cur.filter((x) => x !== r) : [...cur, r]));
  const addCustom = () => {
    const v = custom.trim();
    if (v && !reasons.includes(v)) setReasons((cur) => [...cur, v]);
    setCustom("");
  };
  const allReasons = custom.trim() && !reasons.includes(custom.trim()) ? [...reasons, custom.trim()] : reasons;
  const canSend = allReasons.length > 0 || message.trim().length > 0;
  const nameReason = VERIFICATION_REJECT_REASONS[3];
  const scope: "documents" | "name" = scopeChoice ?? (allReasons.length === 1 && allReasons[0] === nameReason ? "name" : "documents");

  const scopeOption = (value: "documents" | "name") => {
    const on = scope === value;
    const Icon = value === "documents" ? FileUp : PenLine;
    return (
      <button
        type="button"
        onClick={() => setScopeChoice(value)}
        aria-pressed={on}
        className={`flex flex-1 items-start gap-2.5 rounded-lg border px-3 py-2.5 text-left transition ${
          on ? "border-brand-strong bg-paper-raised ring-1 ring-brand-strong" : "border-rule-strong bg-paper-raised hover:border-ink/30"
        }`}
      >
        <Icon size={15} className={`mt-0.5 shrink-0 ${on ? "text-brand-strong" : "text-ink-faint"}`} />
        <span>
          <span className="block text-[0.82rem] font-semibold text-ink">{value === "documents" ? "New documents" : "Only correct legal name"}</span>
          <span className="mt-0.5 block text-[0.72rem] leading-snug text-ink-soft">
            {value === "documents" ? "Upload new ID photos." : "Keep the documents already uploaded."}
          </span>
        </span>
      </button>
    );
  };
  const chips = [...VERIFICATION_REJECT_REASONS, ...reasons.filter((r) => !(VERIFICATION_REJECT_REASONS as readonly string[]).includes(r))];

  const option = (allowed: boolean) => {
    const on = resubmitAllowed === allowed;
    const Icon = allowed ? RotateCcw : Ban;
    return (
      <button
        type="button"
        onClick={() => setResubmitAllowed(allowed)}
        aria-pressed={on}
        className={`flex flex-1 items-start gap-3 rounded-xl border p-3.5 text-left transition ${
          on
            ? allowed
              ? "border-brand-strong bg-brand-soft"
              : "border-danger bg-danger-soft"
            : "border-rule-strong hover:border-ink/30"
        }`}
      >
        <span className={`mt-0.5 ${on ? (allowed ? "text-brand-strong" : "text-danger") : "text-ink-faint"}`}>
          <Icon size={17} />
        </span>
        <span>
          <span className="block text-sm font-semibold text-ink">{allowed ? "Allow resubmission" : "No resubmission"}</span>
          <span className="mt-0.5 block text-xs leading-snug text-ink-soft">
            {allowed ? "They can fix the problem and submit again." : "Final decision. They can't submit again."}
          </span>
        </span>
      </button>
    );
  };

  return (
    <div className="fixed inset-0 z-50">
      <div className="absolute inset-0 bg-black/40" onClick={() => !busy && onCancel()} aria-hidden />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="kyc-reject-heading"
        className="absolute left-1/2 top-1/2 flex max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-xl -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-2xl border border-rule bg-paper-raised shadow-[0_24px_60px_-20px_rgba(15,23,41,0.45)]"
      >
        <div className="flex items-start justify-between gap-4 border-b border-rule px-6 py-5">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-sm font-semibold text-danger">
              <XCircle size={15} /> Reject verification
            </div>
            <h3 id="kyc-reject-heading" className="mt-1 truncate text-lg font-semibold text-ink">
              {target.sellerName}
            </h3>
            <p className="mt-1 text-sm text-ink-soft">They&rsquo;ll get a branded email with these reasons, and see them on their Verification page.</p>
          </div>
          <button type="button" onClick={onCancel} aria-label="Close" className="rounded-md p-1 text-ink-faint hover:bg-paper-sunk hover:text-ink">
            <X size={18} />
          </button>
        </div>

        <div className="overflow-y-auto px-6 py-5">
          <div className="text-sm font-semibold text-ink">Reasons</div>
          <div className="mt-2 flex flex-wrap gap-2">
            {chips.map((r) => {
              const on = reasons.includes(r);
              return (
                <button
                  key={r}
                  type="button"
                  onClick={() => toggle(r)}
                  className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-left text-xs font-semibold transition ${
                    on ? "border-danger bg-danger-soft text-danger" : "border-rule-strong text-ink-soft hover:border-ink/30 hover:text-ink"
                  }`}
                >
                  {on && <Check size={12} />}
                  {r}
                </button>
              );
            })}
          </div>
          <div className="mt-3 flex gap-2">
            <input
              value={custom}
              onChange={(e) => setCustom(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addCustom();
                }
              }}
              placeholder="Add another reason…"
              className="min-w-0 flex-1 rounded-md border border-rule-strong bg-paper px-3 py-2 text-sm text-ink focus:border-brand-strong focus:outline-none"
            />
            <button type="button" onClick={addCustom} className="rounded-md border border-rule-strong px-3 py-2 text-sm font-semibold text-ink-soft hover:text-ink">
              Add
            </button>
          </div>

          <label className="mt-5 block text-sm font-semibold text-ink" htmlFor="kyc-reject-details">
            Explain to the seller
          </label>
          <textarea
            id="kyc-reject-details"
            rows={4}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="e.g. The NID photo is blurry, so we can't read the number. Please upload a clear photo of the front and back."
            className="mt-2 w-full rounded-md border border-rule-strong bg-paper px-3 py-2.5 text-sm leading-relaxed text-ink focus:border-brand-strong focus:outline-none"
          />

          <div className="mt-5 text-sm font-semibold text-ink">Can they resubmit?</div>
          <div className="mt-2 flex flex-col gap-2 sm:flex-row">
            {option(true)}
            {option(false)}
          </div>
          {resubmitAllowed && (
            <div className="mt-3 rounded-xl border border-rule bg-paper p-3">
              <div className="text-xs font-semibold uppercase tracking-[0.08em] text-ink-faint">What do they need to resubmit?</div>
              <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                {scopeOption("documents")}
                {scopeOption("name")}
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-col-reverse gap-2 border-t border-rule px-6 py-4 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="rounded-md border border-rule-strong px-4 py-2 text-sm font-semibold text-ink-soft hover:bg-paper-sunk disabled:opacity-60"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy || !canSend}
            onClick={() => onConfirm(allReasons, message, resubmitAllowed, scope)}
            className="rounded-md bg-danger px-4 py-2 text-sm font-semibold text-white hover:bg-danger/90 disabled:opacity-60"
          >
            {busy ? "Rejecting…" : !resubmitAllowed ? "Reject permanently" : scope === "name" ? "Ask to correct name" : "Reject and ask to resubmit"}
          </button>
        </div>
      </div>
    </div>
  );
}
