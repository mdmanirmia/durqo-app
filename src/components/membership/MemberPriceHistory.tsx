import { History } from "lucide-react";
import { createAdminClient } from "@/lib/supabase/admin";
import { isMember } from "@/lib/membership.server";

// Step 20 (Dec 26, 2026): members see a listing's price changes (recorded
// since 26 Dec 2026 by migration 119). Renders nothing for anyone else.
const usd = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;
const day = (d: string) => new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

export default async function MemberPriceHistory({ listingId, viewerId }: { listingId: string; viewerId: string | null }) {
  const admin = createAdminClient();
  if (!admin || !(await isMember(admin, viewerId))) return null;
  const { data } = await admin
    .from("listing_price_changes")
    .select("old_price, new_price, changed_at")
    .eq("listing_id", listingId)
    .order("changed_at", { ascending: false })
    .limit(8);
  const changes = (data ?? []).filter((c) => c.old_price != null && c.new_price != null && Number(c.old_price) !== Number(c.new_price));
  return (
    <div className="border-b border-rule px-5 py-3 text-left sm:px-6">
      <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-ink-faint">
        <History size={13} /> Price history <span className="rounded bg-brand-soft px-1.5 py-0.5 text-[10px] text-brand-strong">Plus</span>
      </p>
      {changes.length ? (
        <ul className="mt-2 space-y-1 text-sm">
          {changes.map((c, i) => {
            const down = Number(c.new_price) < Number(c.old_price);
            return (
              <li key={i} className="flex justify-between gap-2">
                <span className="text-ink-soft">{day(c.changed_at as string)}</span>
                <span className="mono">
                  <span className="text-ink-faint line-through">{usd(Number(c.old_price))}</span>{" "}
                  <span className={down ? "font-semibold text-[#047857]" : "font-semibold text-ink"}>{usd(Number(c.new_price))}</span>
                </span>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="mt-1 text-sm text-ink-soft">No price changes recorded yet.</p>
      )}
    </div>
  );
}
