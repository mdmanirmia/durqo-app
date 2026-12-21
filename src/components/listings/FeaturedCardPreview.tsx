"use client";

import { Globe, Sparkles, ArrowUpRight, Heart } from "lucide-react";
import { CATEGORY_MAP } from "@/lib/categories";
import { CATEGORY_ICONS } from "@/lib/category-icons";
import { fmtUSD } from "@/lib/format";

// Dec 21, 2026 (owner: "niche akta preview dekhale ki valo hobe featured
// hole kivabe dekhabe"): a small, non-clickable preview under the new-listing
// form's Featured opt-in, showing the seller's own listing (name, category,
// price as typed) in the Featured card style (design D: navy label on a gold
// border). It follows the form live.
export default function FeaturedCardPreview({
  title,
  categoryId,
  price,
  discountedPrice,
}: {
  title: string;
  categoryId: string;
  price: string;
  discountedPrice?: string;
}) {
  const category = CATEGORY_MAP[categoryId];
  const Icon = CATEGORY_ICONS[categoryId] ?? Globe;
  const full = Number(price) || 0;
  const disc = Number(discountedPrice) || 0;
  const shown = disc > 0 && disc < full ? disc : full;

  return (
    <div aria-hidden className="pointer-events-none select-none">
      <div className="mb-2 text-[11px] font-bold uppercase tracking-[0.1em] text-ink-faint">Preview: how it looks when Featured</div>
      <div className="relative max-w-[340px] pt-3">
        <span className="absolute left-5 top-0 z-20 inline-flex items-center gap-1.5 rounded-full bg-brand-strong px-3 py-1.5 text-[0.62rem] font-extrabold uppercase tracking-[0.14em] text-amber-300 shadow-[0_6px_14px_-6px_rgba(11,19,36,0.6)]">
          <Sparkles size={11} /> Featured
        </span>
        <div className="overflow-hidden rounded-2xl border-[1.5px] border-amber-500 bg-paper-raised shadow-[0_1px_2px_rgba(11,19,36,0.05),0_8px_24px_-18px_rgba(11,19,36,0.2)]">
          <span className="block h-[3px] w-full bg-amber-500" />
          <div className="flex items-center justify-between gap-3 border-b border-rule px-4 py-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-white text-ink-soft ring-1 ring-black/[0.06]">
                <Icon size={16} />
              </span>
              <span className="truncate text-[0.66rem] font-semibold uppercase tracking-[0.08em] text-ink-soft">{category?.name ?? "Category"}</span>
            </div>
            <span className="grid h-8 w-8 place-items-center rounded-full border border-rule text-ink-soft">
              <Heart size={14} />
            </span>
          </div>
          <div className="px-4 pb-4 pt-3">
            <div className="truncate text-[1rem] font-semibold text-ink">{title.trim() || "Your business name"}</div>
            <div className="mt-3 flex items-end justify-between gap-3 border-t border-rule pt-3">
              <div>
                <div className="text-[0.6rem] font-semibold uppercase tracking-[0.08em] text-ink-faint">Asking price</div>
                <div className="mono text-lg font-bold text-ink">{shown > 0 ? fmtUSD(shown) : "$0"}</div>
              </div>
              <span className="flex items-center gap-1 rounded-lg bg-brand-strong px-3 py-2 text-xs font-semibold text-white">
                View Listing <ArrowUpRight size={13} />
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
