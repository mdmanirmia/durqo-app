"use client";

import { useEffect } from "react";
import Link from "next/link";
import { ArrowUpRight, PencilLine, X } from "lucide-react";

// Shown when a seller clicks "Chat with Seller" on their own listing
// (2026-12-15 request). The button stays visible so the seller sees the
// listing exactly as a buyer does; clicking it explains why they can't
// message themselves and points them to where they can act instead.
// Uses the site's own tokens (brand green, navy, paper/rule greys) so it
// matches the rest of Durqo in light and dark mode.
export default function OwnListingChatDialog({
  open,
  listingId,
  listingTitle,
  listingMeta,
  priceLabel,
  imageUrl,
  onClose,
}: {
  open: boolean;
  listingId: string;
  listingTitle: string;
  /** e.g. "Social Media Accounts · Facebook" */
  listingMeta?: string;
  priceLabel?: string;
  imageUrl?: string | null;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  if (!open) return null;

  const initial = listingTitle.trim().charAt(0).toUpperCase() || "D";

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6">
      <div
        className="absolute inset-0 bg-brand-strong/55 backdrop-blur-[2px] motion-safe:animate-[ownListingFade_160ms_ease-out]"
        onClick={onClose}
        aria-hidden
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="own-listing-dialog-title"
        aria-describedby="own-listing-dialog-desc"
        className="relative w-full overflow-hidden rounded-t-[22px] bg-paper-raised shadow-[0_0_0_1px_rgba(11,19,36,0.06),0_32px_64px_-16px_rgba(11,19,36,0.35)] motion-safe:animate-[ownListingUp_240ms_cubic-bezier(0.2,0.8,0.2,1)] sm:max-w-[468px] sm:rounded-[20px]"
      >
        {/* Thin brand accent along the top edge */}
        <div className="h-[3px] bg-brand" aria-hidden />
        <div className="mx-auto mt-2.5 h-1 w-9 rounded-full bg-rule-strong sm:hidden" aria-hidden />

        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute right-3 top-4 grid h-9 w-9 place-items-center rounded-full text-ink-faint transition-colors hover:bg-paper-sunk hover:text-ink sm:right-5 sm:top-6"
        >
          <X size={18} />
        </button>

        <div className="px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-4 sm:px-8 sm:pb-7 sm:pt-8">
          <p className="text-[0.68rem] font-semibold uppercase tracking-[0.12em] text-brand sm:text-[0.72rem]">
            Seller view
          </p>
          <h3
            id="own-listing-dialog-title"
            className="mt-1.5 pr-10 text-[1.2rem] font-bold leading-[1.25] tracking-[-0.02em] text-ink sm:mt-2 sm:text-[1.4rem] sm:tracking-[-0.025em]"
          >
            You can&apos;t message yourself
          </h3>
          <p
            id="own-listing-dialog-desc"
            className="mt-2 text-[0.875rem] leading-[1.6] text-ink-soft sm:mt-2.5 sm:text-[0.93rem] sm:leading-[1.65]"
          >
            This is your own listing. Buyer messages about it will arrive in your Messages inbox.
          </p>

          {/* The listing this is about, like a compact marketplace card */}
          <div className="mt-5 flex items-center gap-3 rounded-2xl border border-rule bg-paper p-3 shadow-[var(--shadow-card)] sm:mt-6 sm:gap-3.5">
            {imageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={imageUrl} alt="" className="h-12 w-12 shrink-0 rounded-xl object-cover sm:h-14 sm:w-14" />
            ) : (
              <span className="relative grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-brand-strong text-lg font-bold text-white sm:h-14 sm:w-14 sm:text-xl">
                {initial}
                <span
                  className="absolute bottom-2 right-2 h-1.5 w-1.5 rounded-full bg-brand sm:bottom-2.5 sm:right-2.5"
                  aria-hidden
                />
              </span>
            )}
            <div className="min-w-0 flex-1">
              <p className="line-clamp-1 text-[0.92rem] font-semibold leading-snug tracking-[-0.01em] text-ink sm:line-clamp-2 sm:text-[0.95rem]">
                {listingTitle}
              </p>
              {/* Mobile: price sits under the title so nothing gets cut off */}
              <p className="mt-0.5 flex min-w-0 items-baseline gap-1.5 text-xs text-ink-faint">
                {priceLabel && (
                  <span className="shrink-0 text-[0.85rem] font-bold tabular-nums text-ink sm:hidden">{priceLabel}</span>
                )}
                {priceLabel && listingMeta && (
                  <span className="sm:hidden" aria-hidden>
                    ·
                  </span>
                )}
                {listingMeta && <span className="truncate">{listingMeta}</span>}
              </p>
            </div>
            {priceLabel && (
              <p className="hidden shrink-0 pr-1.5 text-[1.05rem] font-bold tabular-nums tracking-[-0.02em] text-ink sm:block">
                {priceLabel}
              </p>
            )}
          </div>

          <div className="mt-5 grid grid-cols-2 gap-2 sm:mt-7 sm:gap-2.5">
            <Link
              href={`/dashboard/seller/listings/${listingId}/edit`}
              className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl bg-brand text-sm font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_8px_18px_-8px_rgba(16,185,129,0.75)] transition hover:bg-brand-hover sm:h-12 sm:gap-2"
            >
              <PencilLine size={15} /> Edit listing
            </Link>
            <Link
              href="/dashboard/seller/messages"
              className="inline-flex h-11 items-center justify-center gap-1 rounded-xl border border-rule-strong bg-paper-raised text-sm font-semibold text-ink transition hover:border-brand-strong sm:h-12 sm:gap-1.5"
            >
              Messages <ArrowUpRight size={15} className="text-ink-faint" />
            </Link>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="mt-2 inline-flex h-10 w-full items-center justify-center rounded-xl bg-paper-sunk text-sm font-semibold text-ink-soft transition hover:bg-rule hover:text-ink sm:mt-2.5 sm:h-11"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
