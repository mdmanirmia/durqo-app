import { BadgeCheck, ShieldCheck } from "lucide-react";
import { badgeSteps } from "@/lib/badge-rules";

// 28 Dec 2026 (owner): the first card of the Add New Business form. Shows
// only the chosen category's steps to the Verified badge.
export default function BadgeRuleBox({ categoryId, categoryName }: { categoryId: string; categoryName: string }) {
  const steps = badgeSteps(categoryId);
  const tag = { always: "Needed", if_earns: "Needed if it earns", if_traffic: "Needed if it has traffic", optional: "Extra · optional" } as const;
  return (
    <section className="rounded-2xl bg-[#0B1324] p-5 text-white sm:p-6">
      <div className="flex flex-wrap items-center gap-3">
        <span className="grid h-11 w-11 place-items-center rounded-xl bg-brand-strong">
          <ShieldCheck size={22} aria-hidden />
        </span>
        <div className="min-w-[220px] flex-1">
          <h2 className="flex flex-wrap items-center gap-2 text-lg font-extrabold text-white">
            How your listing gets the Verified badge
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#ECFDF5] px-2.5 py-0.5 text-xs font-semibold text-[#047857]">
              <BadgeCheck size={14} fill="#10B981" className="text-white" aria-hidden /> Verified
            </span>
          </h2>
          <p className="text-[13px] text-slate-300">What is needed changes with the category you choose below.</p>
        </div>
        <span className="rounded-full bg-slate-800 px-3 py-1 text-xs font-semibold text-slate-200">Category: {categoryName}</span>
      </div>
      <div className={`mt-4 grid gap-3 ${steps.length > 2 ? "md:grid-cols-3" : "md:grid-cols-2"}`}>
        {steps.map((s, i) => (
          <div
            key={s.label}
            className={`rounded-xl border p-4 text-[13px] leading-5 text-slate-300 ${s.needed === "optional" ? "border-slate-700 bg-[#111C33]" : "border-brand-strong bg-[#111C33]"}`}
          >
            <p className={`text-[11px] font-bold uppercase tracking-[0.08em] ${s.needed === "optional" ? "text-slate-300" : "text-emerald-400"}`}>
              {s.needed === "optional" ? tag.optional : `${i + 1} · ${tag[s.needed]}`}
            </p>
            <p className="mt-1.5 text-[15px] font-bold text-white">{s.label}</p>
            <p className="mt-1.5 text-justify hyphens-auto">{s.how}</p>
            {s.ways && (
              <ul className="mt-2 space-y-1.5">
                {s.ways.map((w) => (
                  <li key={w.label} className="text-justify hyphens-auto">
                    <span className="font-semibold text-white">{w.label}:</span> {w.text}
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </div>
      <p className="mt-3 text-justify text-xs leading-5 text-slate-300">
        Your listing can be published before every step is done. Buyers see each check that Durqo has verified, and the Verified badge appears once all
        the needed steps are complete. You can finish the rest after your listing is live.
      </p>
    </section>
  );
}
