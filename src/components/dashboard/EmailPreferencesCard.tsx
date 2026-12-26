"use client";

import { useState, useTransition } from "react";
import { Mail } from "lucide-react";
import { setMarketingConsent } from "@/app/dashboard/email-preferences-actions";

// Step 1 (CASL), Dec 26, 2026: Account settings card for marketing emails.
export default function EmailPreferencesCard({ initialOn }: { initialOn: boolean }) {
  const [on, setOn] = useState(initialOn);
  const [note, setNote] = useState<string | null>(null);
  const [busy, start] = useTransition();

  function toggle() {
    const next = !on;
    start(async () => {
      const r = await setMarketingConsent(next);
      if (r.ok) {
        setOn(next);
        setNote(next ? "Done. You'll get new-listing emails." : "Done. You won't get new-listing emails.");
      } else setNote("Couldn't save. Please try again.");
    });
  }

  return (
    <div className="mt-8 max-w-xl rounded-2xl border border-rule bg-paper-raised p-5 shadow-[var(--shadow-card)]">
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand-strong">
          <Mail size={18} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-ink">Email updates</p>
          <p className="mt-0.5 text-sm text-ink-soft">
            New businesses for sale and Durqo news. Emails about your account, messages, orders and payments always arrive.
          </p>
          <p className="mt-3 text-sm">
            Status: <span className="font-semibold text-ink">{on ? "On" : "Off"}</span>
          </p>
          <div className="mt-4">
            <button
              type="button"
              onClick={toggle}
              disabled={busy}
              className={
                on
                  ? "rounded-lg border border-rule-strong px-4 py-2 text-sm font-semibold text-ink hover:bg-paper-sunk disabled:opacity-60"
                  : "rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-60"
              }
            >
              {on ? "Turn off" : "Turn on"}
            </button>
          </div>
          {note && <p className="mt-3 text-sm text-ink-soft">{note}</p>}
        </div>
      </div>
    </div>
  );
}
