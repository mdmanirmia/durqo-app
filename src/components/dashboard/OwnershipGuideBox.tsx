import { KeyRound, Video, FileText } from "lucide-react";
import { ownershipGuide, OWNERSHIP_DOCS_RULE } from "@/lib/ownership-guide";

// 28 Dec 2026 (owner): the seller sees how ownership is proved for their
// own category: access, a live call, or documents/screenshots.
export default function OwnershipGuideBox({ category, categoryName }: { category: string | null; categoryName: string | null }) {
  const g = ownershipGuide(category);
  const rows = [
    ...(g.access ? [{ icon: <KeyRound size={15} />, title: "Give Durqo access (strongest)", text: g.access }] : []),
    { icon: <Video size={15} />, title: "Live video call", text: `${g.liveCall} Ask for a call below.` },
    { icon: <FileText size={15} />, title: "Documents or screenshots", text: `${g.documents} Upload them below. ${OWNERSHIP_DOCS_RULE}` },
  ];
  return (
    <div className="mt-4 rounded-xl border border-brand/30 bg-brand-soft/40 p-4">
      <p className="text-sm font-semibold text-ink">How to prove ownership{categoryName ? ` of a ${categoryName.replace(/s$/, "")} listing` : ""}</p>
      <p className="mt-0.5 text-[13px] leading-5 text-ink-soft">Pick one. They are listed strongest first.</p>
      <ol className="mt-3 space-y-2.5">
        {rows.map((r, i) => (
          <li key={r.title} className="flex gap-2.5 text-[13px] leading-5">
            <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-paper text-brand-strong">{r.icon}</span>
            <span>
              <b className="text-ink">{i + 1}. {r.title}</b>
              <span className="block text-ink-soft">{r.text}</span>
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}
