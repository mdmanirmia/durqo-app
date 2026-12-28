"use client";

import { useState, type ReactNode } from "react";

// 28 Dec 2026: parts of the Add New Business form that need a listing id
// (connect, upload ownership documents, Loom, live call) show this button
// first. Pressing it saves the private form draft (form-draft-actions.ts),
// then the real control appears in its place.
export default function DraftGate({
  draftId,
  ensureDraft,
  label,
  children,
}: {
  draftId: string | null;
  ensureDraft: () => Promise<string | null>;
  label: string;
  children: (listingId: string) => ReactNode;
}) {
  const [busy, setBusy] = useState(false);
  if (draftId) return <>{children(draftId)}</>;
  return (
    <button
      type="button"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          await ensureDraft();
        } finally {
          setBusy(false);
        }
      }}
      className="mt-2 inline-flex items-center rounded-md border border-rule-strong bg-paper px-3.5 py-2 text-sm font-semibold text-ink hover:border-brand-strong hover:text-brand-strong disabled:opacity-60"
    >
      {busy ? "Saving a draft…" : label}
    </button>
  );
}
