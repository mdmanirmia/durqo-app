"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { FileCheck2 } from "lucide-react";
import { setPassportVisibility } from "@/app/dashboard/seller/listings/passport-actions";
import { VISIBILITY_LABEL, type PassportVisibility } from "@/lib/passport";

// Step 8 (26 Dec 2026): Business Passport settings on the listing edit page.
export default function PassportSettings({ listingId, slug, initial }: { listingId: string; slug: string | null; initial: PassportVisibility }) {
  const [value, setValue] = useState<PassportVisibility>(initial);
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <section className="mb-6 rounded-2xl border border-rule bg-paper-raised p-5 shadow-[var(--shadow-card)]">
      <h2 className="flex items-center gap-2 text-base font-semibold text-ink">
        <FileCheck2 size={17} className="text-brand-strong" /> Business Passport
      </h2>
      <p className="mt-1 text-[13px] leading-5 text-ink-soft">
        One page with what Durqo checked about this business, how and when, plus a dated timeline. Built from Durqo&rsquo;s records only.
        Private unless you choose otherwise.
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <label className="text-sm text-ink" htmlFor="passport-vis">Who can see it</label>
        <select
          id="passport-vis"
          value={value}
          disabled={pending}
          onChange={(e) => {
            const v = e.target.value as PassportVisibility;
            setValue(v);
            setMsg(null);
            start(async () => {
              const r = await setPassportVisibility(listingId, v);
              setMsg(r.ok ? "Saved." : (r.error ?? "Couldn't save."));
            });
          }}
          className="rounded-lg border border-rule bg-paper px-3 py-2 text-sm text-ink focus:border-brand focus:outline-none"
        >
          {(Object.keys(VISIBILITY_LABEL) as PassportVisibility[]).map((k) => (
            <option key={k} value={k}>{VISIBILITY_LABEL[k]}</option>
          ))}
        </select>
        {slug && (
          <Link href={`/passport/${slug}`} className="text-sm font-semibold text-brand-strong hover:underline">
            Open the Passport
          </Link>
        )}
        {msg && <span className="text-xs text-ink-soft">{msg}</span>}
      </div>
    </section>
  );
}
