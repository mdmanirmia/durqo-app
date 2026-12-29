"use client";

import Link from "next/link";
import { FileCheck2 } from "lucide-react";
import type { PassportVisibility } from "@/lib/passport";

// Step 8 (26 Dec 2026): Business Passport on the listing edit page.
// 28 Dec 2026 (owner): every Passport is public; the seller can't hide it.
// Only Durqo can hide one (admin listing page).
export default function PassportSettings({ slug, initial }: { listingId?: string; slug: string | null; initial: PassportVisibility }) {
  const hidden = initial === "private";
  return (
    <section className="form-sec mb-6 overflow-hidden rounded-2xl border shadow-[0_1px_2px_rgba(15,23,42,0.06),0_12px_28px_-18px_rgba(15,23,42,0.28)]">
      <div className="form-sec-head flex items-start gap-4 border-b px-5 py-4 sm:px-6">
        <span aria-hidden className="form-sec-num grid h-9 w-9 shrink-0 place-items-center rounded-full border-2">
          <FileCheck2 size={17} />
        </span>
        <div className="min-w-0 pt-0.5">
          <h2 className="text-lg font-bold leading-7 text-ink">Business Passport</h2>
          <p className="mt-0.5 text-sm leading-6 text-ink-soft">
            One page with what Durqo checked about this business, how and when, plus a dated timeline. Built from Durqo&rsquo;s records only.
          </p>
        </div>
      </div>
      <div className="form-sec-body px-5 py-4 sm:px-6">
        <div className="flex flex-wrap items-center gap-3 text-sm">
          {hidden ? (
            <span className="rounded-full bg-danger-soft px-2.5 py-1 text-xs font-semibold text-danger">Hidden by Durqo</span>
          ) : (
            <span className="rounded-full bg-brand-soft px-2.5 py-1 text-xs font-semibold text-brand-hover">Public: anyone can open it</span>
          )}
          {slug && (
            <Link href={`/passport/${slug}`} className="font-semibold text-brand-strong hover:underline">
              Open the Passport
            </Link>
          )}
        </div>
        <p className="mt-2 text-xs text-ink-faint">
          {hidden ? "Durqo has hidden this Passport. Contact support@durqo.com if you have questions." : "Every Business Passport on Durqo is public, so buyers can see what was checked."}
        </p>
      </div>
    </section>
  );
}
