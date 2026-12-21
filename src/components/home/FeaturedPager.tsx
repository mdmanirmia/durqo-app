"use client";

import { Children, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

// Dec 21, 2026 (owner: "vore gele pagination er madhobe ... first e 6 ta
// vore gele porer 6 ta"): the homepage Featured listings grid, 6 cards per
// page, with Previous/Next and page dots when there are more than 6.
export default function FeaturedPager({ children, pageSize = 6 }: { children: React.ReactNode; pageSize?: number }) {
  const items = Children.toArray(children);
  const pages = Math.max(1, Math.ceil(items.length / pageSize));
  const [page, setPage] = useState(0);
  const shown = items.slice(page * pageSize, page * pageSize + pageSize);

  return (
    <div>
      <div key={page} className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {shown}
      </div>
      {pages > 1 && (
        <div className="mt-8 flex items-center justify-center gap-4">
          <button
            type="button"
            onClick={() => setPage((p) => Math.max(0, p - 1))}
            disabled={page === 0}
            aria-label="Previous featured listings"
            className="grid h-11 w-11 place-items-center rounded-full border border-rule-strong bg-paper-raised text-ink transition hover:border-brand hover:text-brand-strong disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ChevronLeft size={18} />
          </button>
          <div className="flex items-center gap-2">
            {Array.from({ length: pages }, (_, i) => (
              <button
                key={i}
                type="button"
                onClick={() => setPage(i)}
                aria-label={`Featured listings page ${i + 1}`}
                aria-current={i === page ? "page" : undefined}
                className={`h-2.5 rounded-full transition-all ${i === page ? "w-7 bg-brand" : "w-2.5 bg-rule-strong hover:bg-ink-faint"}`}
              />
            ))}
          </div>
          <button
            type="button"
            onClick={() => setPage((p) => Math.min(pages - 1, p + 1))}
            disabled={page === pages - 1}
            aria-label="Next featured listings"
            className="grid h-11 w-11 place-items-center rounded-full border border-rule-strong bg-paper-raised text-ink transition hover:border-brand hover:text-brand-strong disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ChevronRight size={18} />
          </button>
        </div>
      )}
    </div>
  );
}
