import { BadgeCheck } from "lucide-react";

// Dec 22, 2026 ("Jeikhane connected ache so jaiga e emon symbol e
// dekhabe"): one "Connected" badge everywhere: a green pill with the same
// filled tick as "Data Verified". `size="sm"` for tight spots like tables.
export default function ConnectedBadge({ size = "md" }: { size?: "md" | "sm" }) {
  if (size === "sm") {
    return (
      <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-emerald-50 py-0.5 pl-0.5 pr-2 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200">
        <BadgeCheck size={14} fill="#10B981" className="text-white" aria-hidden /> Connected
      </span>
    );
  }
  return (
    <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-emerald-50 py-1 pl-1 pr-2 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200 sm:gap-1.5 sm:pl-1.5 sm:pr-3 sm:text-xs">
      <BadgeCheck size={15} fill="#10B981" className="text-white" aria-hidden /> Connected
    </span>
  );
}
