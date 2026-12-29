"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Award, CheckCircle2 } from "lucide-react";
import { CHECKLIST } from "@/lib/certificate";
import { toggleSaleChecklist } from "@/lib/actions/sale-finish";

export type FinishData = { completedAt: string; supportEndsAt: string; done: string[] };

// Step 18 (26 Dec 2026): after the buyer approves the handover: certificate,
// the seller's support window, and each side's after-sale checklist.
export default function FinishCard({ orderId, side, finish }: { orderId: string; side: "buyer" | "seller"; finish: FinishData }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [done, setDone] = useState<string[]>(finish.done);
  const supportOpen = new Date(finish.supportEndsAt).getTime() > new Date(finish.completedAt).getTime();
  const fmt = (d: string) => new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  const list = CHECKLIST[side];

  return (
    <section className="rounded-2xl border border-brand/30 bg-brand-soft/30 p-5">
      <h2 className="flex items-center gap-2 text-base font-semibold text-ink">
        <Award size={18} className="text-brand-strong" /> Sale complete
      </h2>
      <p className="mt-1 text-sm text-ink-soft">
        Ownership passed to the buyer on {fmt(finish.completedAt)}.{" "}
        {supportOpen && (side === "buyer" ? `The seller helps with questions until ${fmt(finish.supportEndsAt)}.` : `Please answer the buyer's questions until ${fmt(finish.supportEndsAt)}.`)}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Link href={`/dashboard/transfer/${orderId}/certificate`} className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-hover">
          Certificate of Transfer
        </Link>
        <Link href={side === "buyer" ? "/dashboard/buyer/orders" : "/dashboard/seller/orders"} className="rounded-lg border border-rule bg-paper-raised px-4 py-2 text-sm font-semibold text-ink hover:border-brand">
          Leave a review
        </Link>
      </div>
      <p className="mt-4 text-sm font-semibold text-ink">Your after-sale checklist ({done.length} of {list.length})</p>
      <ul className="mt-2 space-y-1.5">
        {list.map((c) => {
          const on = done.includes(c.id);
          return (
            <li key={c.id}>
              <label className="flex items-start gap-2 text-sm text-ink">
                <input
                  type="checkbox"
                  className="mt-1"
                  checked={on}
                  disabled={pending}
                  onChange={(e) => {
                    const v = e.target.checked;
                    setDone((d) => (v ? [...d, c.id] : d.filter((x) => x !== c.id)));
                    start(async () => {
                      await toggleSaleChecklist(orderId, c.id, v);
                      router.refresh();
                    });
                  }}
                />
                <span className={on ? "text-ink-soft line-through" : ""}>{c.text}</span>
                {on && <CheckCircle2 size={14} className="mt-1 text-brand-strong" />}
              </label>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
