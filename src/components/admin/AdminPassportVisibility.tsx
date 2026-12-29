"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { FileCheck2 } from "lucide-react";
import { setPassportHidden } from "@/app/dashboard/seller/listings/passport-actions";

// 28 Dec 2026 (owner): Business Passports are always public; only an admin can hide one.
export default function AdminPassportVisibility({ listingId, slug, hidden: initial, reason: initialReason }: { listingId: string; slug: string | null; hidden: boolean; reason: string | null }) {
  const [hidden, setHidden] = useState(initial);
  const [reason, setReason] = useState(initialReason ?? "");
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <section className="mb-6 rounded-2xl border border-rule bg-paper-raised p-5 shadow-[var(--shadow-card)]">
      <h2 className="flex items-center gap-2 text-base font-semibold text-ink">
        <FileCheck2 size={17} className="text-brand-strong" /> Business Passport
      </h2>
      <p className="mt-1 text-[13px] leading-5 text-ink-soft">
        Public for everyone. Only an admin can hide it; then only the owner and Durqo can open it. The seller sees &ldquo;Hidden by Durqo&rdquo;.
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
        <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${hidden ? "bg-danger-soft text-danger" : "bg-brand-soft text-brand-hover"}`}>
          {hidden ? "Hidden by Durqo" : "Public"}
        </span>
        {slug && (
          <Link href={`/passport/${slug}`} target="_blank" className="font-semibold text-brand-strong hover:underline">
            Open the Passport
          </Link>
        )}
      </div>
      {!hidden && (
        <input
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Why hide it? (internal note, optional)"
          className="mt-3 w-full rounded-lg border border-rule bg-paper px-3 py-2 text-sm"
        />
      )}
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await setPassportHidden(listingId, !hidden, reason);
            if (r.ok) {
              setHidden(!hidden);
              setMsg(!hidden ? "Hidden." : "Public again.");
            } else setMsg(r.error ?? "Couldn't save.");
          })
        }
        className={`mt-3 rounded-lg px-3.5 py-2 text-sm font-semibold ${hidden ? "bg-brand text-white hover:bg-brand-hover" : "border border-danger/40 text-danger hover:bg-danger-soft"} disabled:opacity-60`}
      >
        {pending ? "Saving…" : hidden ? "Make public again" : "Hide this Passport"}
      </button>
      {msg && <span className="ml-3 text-xs text-ink-soft">{msg}</span>}
    </section>
  );
}
