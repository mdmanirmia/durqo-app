"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarRange } from "lucide-react";

type Option = { key: string; label: string };

export default function RangePicker({
  basePath,
  options,
  current,
  fromInput,
  toInput,
}: {
  basePath: string;
  options: readonly Option[];
  current: string;
  fromInput: string;
  toInput: string;
}) {
  const router = useRouter();
  const [showCustom, setShowCustom] = useState(current === "custom");
  const [from, setFrom] = useState(fromInput);
  const [to, setTo] = useState(toInput);

  return (
    <div className="rounded-2xl border border-rule bg-paper-raised p-3 shadow-[var(--shadow-card)]">
      <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-0.5 [scrollbar-width:none] sm:flex-wrap sm:overflow-visible">
        {options.map((o) => {
          const active = o.key === "custom" ? showCustom || current === "custom" : current === o.key && !showCustom;
          return (
            <button
              key={o.key}
              type="button"
              onClick={() => {
                if (o.key === "custom") {
                  setShowCustom(true);
                  return;
                }
                setShowCustom(false);
                router.push(`${basePath}?range=${o.key}`);
              }}
              className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-1.5 text-[13px] font-semibold transition ${
                active ? "bg-[#0B1324] text-white shadow-sm" : "bg-paper-sunk text-ink-soft hover:bg-rule hover:text-ink"
              }`}
            >
              {o.key === "custom" && <CalendarRange size={14} />}
              {o.label}
            </button>
          );
        })}
      </div>
      {showCustom && (
        <form
          className="mt-3 flex flex-wrap items-end gap-2 border-t border-rule pt-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (from && to) router.push(`${basePath}?range=custom&from=${from}&to=${to}`);
          }}
        >
          <label className="text-xs font-semibold text-ink-soft">
            From
            <input
              type="date"
              value={from}
              max={to}
              onChange={(e) => setFrom(e.target.value)}
              className="mt-1 block rounded-lg border border-rule-strong bg-paper px-2.5 py-1.5 text-sm text-ink"
            />
          </label>
          <label className="text-xs font-semibold text-ink-soft">
            To
            <input
              type="date"
              value={to}
              min={from}
              onChange={(e) => setTo(e.target.value)}
              className="mt-1 block rounded-lg border border-rule-strong bg-paper px-2.5 py-1.5 text-sm text-ink"
            />
          </label>
          <button className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-hover">Apply</button>
        </form>
      )}
    </div>
  );
}
