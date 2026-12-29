"use client";

import { useState, useTransition } from "react";
import { Mail } from "lucide-react";
import { saveAlertPreferences, setMarketingConsent } from "@/app/dashboard/email-preferences-actions";
import type { AlertPrefs } from "@/lib/alert-preferences";

export type CategoryOption = { id: string; name: string };

// Step 1 (CASL), Dec 26, 2026: Account settings card for marketing emails.
export default function EmailPreferencesCard({ initialOn, prefs, categories = [] }: { initialOn: boolean; prefs?: AlertPrefs | null; categories?: CategoryOption[] }) {
  const [on, setOn] = useState(initialOn);
  // Step 9 (Dec 26, 2026): what the daily new-listing email includes.
  const [cats, setCats] = useState<string[]>(prefs?.categoryIds ?? []);
  const [minP, setMinP] = useState(prefs?.minPrice != null ? String(prefs.minPrice) : "");
  const [maxP, setMaxP] = useState(prefs?.maxPrice != null ? String(prefs.maxPrice) : "");
  const [earningOnly, setEarningOnly] = useState(!!prefs?.earningOnly);
  const [prefNote, setPrefNote] = useState<string | null>(null);
  const [saving, startSave] = useTransition();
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

          {on && categories.length > 0 && (
            <div id="alert-preferences" className="mt-5 border-t border-rule pt-4">
              <p className="text-sm font-semibold text-ink">What should the daily email include?</p>
              <p className="mt-0.5 text-xs text-ink-soft">Leave everything empty to get every new business.</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {categories.map((c) => {
                  const picked = cats.includes(c.id);
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setCats((x) => (picked ? x.filter((y) => y !== c.id) : [...x, c.id]))}
                      className={`rounded-full border px-3 py-1 text-xs font-semibold ${picked ? "border-brand bg-brand-soft text-brand-strong" : "border-rule text-ink-soft hover:border-rule-strong"}`}
                    >
                      {c.name}
                    </button>
                  );
                })}
              </div>
              <div className="mt-3 grid grid-cols-2 gap-3">
                <label className="text-xs font-semibold text-ink-soft">
                  Budget from (USD)
                  <input type="number" min={0} value={minP} onChange={(e) => setMinP(e.target.value)} className="mt-1 w-full rounded-lg border border-rule bg-paper px-3 py-2 text-sm text-ink" placeholder="Any" />
                </label>
                <label className="text-xs font-semibold text-ink-soft">
                  Budget up to (USD)
                  <input type="number" min={0} value={maxP} onChange={(e) => setMaxP(e.target.value)} className="mt-1 w-full rounded-lg border border-rule bg-paper px-3 py-2 text-sm text-ink" placeholder="Any" />
                </label>
              </div>
              <label className="mt-3 flex items-center gap-2 text-sm text-ink">
                <input type="checkbox" className="h-4 w-4 accent-brand-strong" checked={earningOnly} onChange={(e) => setEarningOnly(e.target.checked)} />
                Only businesses that already earn money
              </label>
              <button
                type="button"
                disabled={saving}
                onClick={() =>
                  startSave(async () => {
                    const r = await saveAlertPreferences({
                      categoryIds: cats,
                      minPrice: minP === "" ? null : Number(minP),
                      maxPrice: maxP === "" ? null : Number(maxP),
                      earningOnly,
                    });
                    setPrefNote(r.ok ? "Saved. The daily email will only show matching businesses." : "Couldn't save. Please try again.");
                  })
                }
                className="mt-3 rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-60"
              >
                {saving ? "Saving…" : "Save choices"}
              </button>
              {prefNote && <p className="mt-2 text-sm text-ink-soft">{prefNote}</p>}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
