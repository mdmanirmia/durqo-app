"use client";

import { useEffect, useState } from "react";
import { ShieldCheck, Clock, CheckCircle2, XCircle, Upload, Mail } from "lucide-react";
import DashboardShell from "@/components/dashboard/DashboardShell";
import Button from "@/components/ui/Button";
import { SELLER_NAV } from "@/lib/dashboard-nav";
import { getMyVerification, uploadVerificationDocuments, type VerificationStatus } from "@/lib/data/verification.client";
import { submitVerification, resubmitLegalName } from "./actions";
import { trackVerificationSubmitted } from "@/lib/analytics";

const METHODS = [
  { id: "passport", label: "Passport" },
  { id: "national_id", label: "National ID" },
  { id: "driving_license", label: "Driving License" },
  { id: "birth_certificate", label: "Birth Certificate" },
] as const;

export default function VerificationPage() {
  const [status, setStatus] = useState<VerificationStatus | null>(null);
  const [rejectionReason, setRejectionReason] = useState<string | null>(null);
  const [rejectionReasons, setRejectionReasons] = useState<string[]>([]);
  const [resubmitAllowed, setResubmitAllowed] = useState(true);
  // Dec 17, 2026: name-only correction (keep the uploaded documents).
  const [resubmitScope, setResubmitScope] = useState<"documents" | "name">("documents");
  const [showFullForm, setShowFullForm] = useState(false);
  const [methodId, setMethodId] = useState<(typeof METHODS)[number]["id"] | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [legalName, setLegalName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    getMyVerification().then((v) => {
      if (!cancelled) {
        setStatus(v?.status ?? "unverified");
        setRejectionReason(v?.rejectionReason ?? null);
        setRejectionReasons(v?.rejectionReasons ?? []);
        setResubmitAllowed(v?.resubmitAllowed ?? true);
        setResubmitScope(v?.resubmitScope ?? "documents");
        if (v?.legalName) setLegalName(v.legalName);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleNameSubmit() {
    if (!legalName.trim()) return setError("Enter your legal name exactly as it appears on the ID.");
    setError(null);
    setSubmitting(true);
    try {
      await resubmitLegalName(legalName);
      setStatus("pending");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong - please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSubmit() {
    if (!methodId) return setError("Choose a document type first.");
    if (files.length === 0) return setError("Upload at least one document.");
    if (!legalName.trim()) return setError("Enter your legal name exactly as it appears on the ID.");
    setError(null);
    setSubmitting(true);
    try {
      const paths = await uploadVerificationDocuments(files);
      await submitVerification(methodId, paths, legalName);
      trackVerificationSubmitted(methodId);
      setStatus("pending");
      setFiles([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong - please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <DashboardShell title="Seller Dashboard" nav={SELLER_NAV} switchHref="/dashboard/buyer" switchLabel="Go to Buyer Dashboard">
      <h2 className="mb-2 text-xl">Identity verification</h2>
      <p className="mb-2 max-w-[60ch] text-sm text-ink-soft">
        Verified sellers get a badge on every listing and rank higher in search. Choose one document to verify - this only needs to be done once.
      </p>
      <p className="mb-6 max-w-[60ch] text-sm text-ink-soft">
        Verifying also unlocks withdrawals: once approved, you can withdraw your earnings with no separate payout approval. When you request a payout, the account holder name you enter must match the legal name below - our team checks this by hand before approving a withdrawal.
      </p>

      {status === null && <p className="text-sm text-ink-faint">Loading&hellip;</p>}

      {status === "pending" && (
        <div className="flex max-w-md items-start gap-3 rounded-xl border border-gold/30 bg-gold-soft px-5 py-4">
          <Clock size={20} className="mt-0.5 shrink-0 text-gold" />
          <div>
            <div className="font-semibold text-ink">Under review</div>
            <p className="mt-1 text-sm text-ink-soft">
              Your documents were submitted and are being reviewed by our team. We&rsquo;ll email you as soon as a decision is made - usually within 1–2 business days.
            </p>
          </div>
        </div>
      )}

      {status === "verified" && (
        <div className="flex max-w-md items-start gap-3 rounded-xl border border-brand/30 bg-brand-soft px-5 py-4">
          <CheckCircle2 size={20} className="mt-0.5 shrink-0 text-brand-strong" />
          <div>
            <div className="font-semibold text-brand-strong">Verified</div>
            <p className="mt-1 text-sm text-ink-soft">Your identity has been verified. The verified badge now shows on your listings, and you can request withdrawals from your Earnings page.</p>
          </div>
        </div>
      )}

      {status === "rejected" && (
        <div className="mb-6 max-w-md overflow-hidden rounded-2xl border border-danger/25 bg-paper-raised shadow-[var(--shadow-card)]">
          <div className="flex items-start gap-3 px-5 py-4">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-danger-soft text-danger">
              <XCircle size={18} />
            </span>
            <div className="min-w-0">
              <div className="font-semibold text-ink">{resubmitAllowed ? "Not approved yet" : "Verification not approved"}</div>
              <p className="mt-0.5 text-sm text-ink-soft">
                {!resubmitAllowed
                  ? "This decision is final, so resubmission isn't available."
                  : resubmitScope === "name"
                    ? "Your documents are fine. Just correct your legal name below, no need to upload them again."
                    : "Fix the points below and submit your documents again."}
              </p>
            </div>
          </div>
          {(rejectionReasons.length > 0 || rejectionReason) && (
            <div className="border-t border-rule px-5 pb-5 pt-4">
              {rejectionReasons.length > 0 && (
                <>
                  <div className="text-xs font-semibold uppercase tracking-[0.08em] text-ink-faint">Why it wasn&rsquo;t approved</div>
                  <ul className="mt-2 space-y-2">
                    {rejectionReasons.map((r) => (
                      <li key={r} className="flex items-start gap-2.5 text-sm font-medium text-ink">
                        <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-danger-soft text-xs font-bold text-danger">&times;</span>
                        {r}
                      </li>
                    ))}
                  </ul>
                </>
              )}
              {rejectionReason && (
                <div className={rejectionReasons.length > 0 ? "mt-4" : ""}>
                  <div className="text-xs font-semibold uppercase tracking-[0.08em] text-ink-faint">Details from the Durqo team</div>
                  <p className="mt-2 whitespace-pre-line rounded-xl border border-rule bg-paper px-4 py-3 text-sm leading-relaxed text-ink-soft">{rejectionReason}</p>
                </div>
              )}
            </div>
          )}
          {!resubmitAllowed && (
            <div className="border-t border-rule px-5 py-4">
              <a href="mailto:support@durqo.com" className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-hover hover:underline">
                <Mail size={15} /> Think this is a mistake? Contact support
              </a>
            </div>
          )}
        </div>
      )}

      {status === "rejected" && resubmitAllowed && resubmitScope === "name" && !showFullForm && (
        <div className="max-w-md">
          <p className="mb-2 text-sm font-semibold text-ink">Correct your legal name</p>
          <p className="mb-3 text-sm text-ink-soft">Type it exactly as printed on your ID, letter for letter.</p>
          <input
            type="text"
            value={legalName}
            onChange={(e) => setLegalName(e.target.value)}
            placeholder="Full name exactly as printed on the ID"
            className="mb-4 w-full rounded-xl border border-rule-strong bg-paper-raised px-4 py-3 text-sm text-ink placeholder:text-ink-faint focus:border-brand-strong focus:outline-none"
          />
          {error && <p className="mb-4 text-sm text-danger">{error}</p>}
          <div className="flex flex-col items-start gap-3">
            <Button type="button" onClick={handleNameSubmit} disabled={submitting}>
              {submitting ? "Submitting…" : "Submit corrected name"}
            </Button>
            <button type="button" onClick={() => setShowFullForm(true)} className="text-sm font-semibold text-ink-soft underline hover:text-ink">
              Upload new documents instead
            </button>
          </div>
        </div>
      )}

      {(status === "unverified" || (status === "rejected" && resubmitAllowed && (resubmitScope !== "name" || showFullForm))) && (
        <div className="max-w-md">
          {status === "rejected" && (
            <p className="mb-4 text-sm font-semibold text-ink">Submit your documents again</p>
          )}

          <p className="mono mb-2 text-[0.68rem] uppercase tracking-wide text-ink-faint">1. Your legal name</p>
          <input
            type="text"
            value={legalName}
            onChange={(e) => setLegalName(e.target.value)}
            placeholder="Full name exactly as printed on the ID"
            className="mb-5 w-full rounded-xl border border-rule-strong bg-paper-raised px-4 py-3 text-sm text-ink placeholder:text-ink-faint focus:border-brand-strong focus:outline-none"
          />

          <p className="mono mb-2 text-[0.68rem] uppercase tracking-wide text-ink-faint">2. Choose a document</p>
          <div className="mb-5 flex flex-col gap-3">
            {METHODS.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setMethodId(m.id)}
                className={`flex items-center justify-between rounded-xl border px-4 py-3.5 text-left transition ${
                  methodId === m.id ? "border-brand-strong bg-brand-soft" : "border-rule bg-paper-raised hover:border-rule-strong"
                }`}
              >
                <div className="flex items-center gap-3">
                  <ShieldCheck size={18} className={methodId === m.id ? "text-brand-strong" : "text-ink-faint"} />
                  <span className="font-medium">{m.label}</span>
                </div>
                <span
                  className={`h-4 w-4 shrink-0 rounded-full border-2 ${
                    methodId === m.id ? "border-brand-strong bg-brand-strong" : "border-rule-strong"
                  }`}
                />
              </button>
            ))}
          </div>

          <p className="mono mb-2 text-[0.68rem] uppercase tracking-wide text-ink-faint">3. Upload document photos</p>
          <label className="mb-1 flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-rule-strong bg-paper-raised px-4 py-8 text-center hover:border-brand-strong">
            <Upload size={20} className="text-ink-faint" />
            <span className="text-sm font-medium text-ink">Click to upload one or more photos</span>
            <span className="text-xs text-ink-faint">Front &amp; back if applicable - JPG, PNG or PDF</span>
            <input
              type="file"
              multiple
              accept="image/*,.pdf"
              className="hidden"
              onChange={(e) => {
                // 2026-09-12 fix: this used to replace the whole file list on
                // every picker open (setFiles(Array.from(...))), unlike every
                // other uploader in the dashboard (listing image galleries),
                // which append. A seller uploading the ID front, then
                // reopening the picker to add the back, silently lost the
                // front photo with no warning. Appends and de-dupes by
                // name+size so re-selecting the same file twice doesn't list
                // it twice; also resets the input's value so choosing the
                // exact same file again still fires onChange.
                const picked = Array.from(e.target.files ?? []);
                setFiles((prev) => {
                  const existingKeys = new Set(prev.map((f) => `${f.name}:${f.size}`));
                  const additions = picked.filter((f) => !existingKeys.has(`${f.name}:${f.size}`));
                  return [...prev, ...additions];
                });
                e.target.value = "";
              }}
            />
          </label>
          {files.length > 0 && (
            <ul className="mb-4 mt-2 flex flex-col gap-1 text-sm text-ink-soft">
              {files.map((f, i) => (
                <li key={`${f.name}:${f.size}`} className="flex items-center justify-between gap-2 rounded-md border border-rule bg-paper-raised px-3 py-1.5">
                  <span className="truncate">{f.name}</span>
                  <button
                    type="button"
                    onClick={() => setFiles((prev) => prev.filter((_, idx) => idx !== i))}
                    className="shrink-0 text-xs font-medium text-ink-faint hover:text-danger"
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          )}

          {error && <p className="mb-4 text-sm text-danger">{error}</p>}

          <Button type="button" onClick={handleSubmit} disabled={submitting}>
            {submitting ? "Submitting…" : "Submit for review"}
          </Button>
        </div>
      )}
    </DashboardShell>
  );
}
