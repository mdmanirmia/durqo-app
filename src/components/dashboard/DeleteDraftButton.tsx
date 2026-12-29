"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";
import { deleteMyFormDraft } from "@/app/dashboard/seller/listings/form-draft-actions";

// 28 Dec 2026 (owner): a seller can delete a saved draft that was never
// submitted. Asks once on the page itself (no browser pop-up).
export default function DeleteDraftButton({ listingId, onDeleted }: { listingId: string; onDeleted: () => void }) {
  const [step, setStep] = useState<"idle" | "confirm" | "busy">("idle");
  const [error, setError] = useState<string | null>(null);

  if (step === "idle") {
    return (
      <button type="button" onClick={() => setStep("confirm")} className="flex items-center gap-1 text-sm font-semibold text-danger hover:underline">
        <Trash2 size={13} /> Delete
      </button>
    );
  }
  return (
    <span className="inline-flex flex-wrap items-center gap-2 text-sm">
      <span className="text-ink-soft">Delete this draft for good?</span>
      <button
        type="button"
        disabled={step === "busy"}
        onClick={async () => {
          setStep("busy");
          setError(null);
          const r = await deleteMyFormDraft(listingId);
          if (!r.ok) {
            setError(r.error);
            setStep("confirm");
            return;
          }
          onDeleted();
        }}
        className="rounded-md bg-danger px-2.5 py-1 text-xs font-semibold text-white disabled:opacity-60"
      >
        {step === "busy" ? "Deleting…" : "Yes, delete"}
      </button>
      <button type="button" disabled={step === "busy"} onClick={() => setStep("idle")} className="text-xs font-semibold text-ink-soft hover:underline">
        Cancel
      </button>
      {error && <span className="text-xs text-danger">{error}</span>}
    </span>
  );
}
