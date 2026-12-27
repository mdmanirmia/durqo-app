import Link from "next/link";
import DashboardShell from "@/components/dashboard/DashboardShell";
import AdminMembership, { type MemberRow } from "@/components/admin/AdminMembership";
import { ADMIN_NAV } from "@/lib/dashboard-nav";
import { requireAdmin } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { getUserEmails } from "@/lib/notifications";
import { PERKS, PLAN_NAME, PLAN_PRICE_USD_MONTH, membershipActive, paidPlanSwitchedOn } from "@/lib/membership";

// Step 20 (Dec 26, 2026): membership status, benefits and test memberships.
export const dynamic = "force-dynamic";

function requestNow() {
  return Date.now();
}

export default async function AdminMembershipPage() {
  await requireAdmin();
  const admin = createAdminClient();
  const { data } = admin ? await admin.from("buyer_memberships").select("*").order("updated_at", { ascending: false }) : { data: [] };
  const ids = (data ?? []).map((r) => r.user_id as string);
  const [{ data: people }, emails] = admin && ids.length
    ? await Promise.all([admin.from("profiles").select("id, full_name").in("id", ids), getUserEmails(admin, ids)])
    : [{ data: [] }, {} as Record<string, string>];
  const now = requestNow();
  const rows: MemberRow[] = (data ?? []).map((r) => ({
    userId: r.user_id as string,
    name: ((people ?? []).find((p) => p.id === r.user_id)?.full_name as string) ?? "Member",
    email: emails[r.user_id as string] ?? null,
    status: r.status as string,
    endsAt: (r.ends_at as string) ?? null,
    source: r.source as string,
    note: (r.note as string) ?? null,
    active: membershipActive(r as { status: string; ends_at: string | null }, now),
  }));
  const on = paidPlanSwitchedOn();
  return (
    <DashboardShell title="Admin Dashboard" nav={ADMIN_NAV} switchHref="/dashboard/buyer" switchLabel="Go to Buyer Dashboard">
      <h2 className="text-xl">Buyer membership</h2>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-rule bg-paper-raised p-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-ink-faint">Paid plan</p>
          <p className={`mt-1 text-lg font-semibold ${on ? "text-[#047857]" : "text-amber-700"}`}>{on ? "Switched on" : "Switched off"}</p>
          <p className="text-xs text-ink-soft">{on ? "Buyers can see the plans page." : "Hidden; nobody can buy it."}</p>
        </div>
        <div className="rounded-2xl border border-rule bg-paper-raised p-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-ink-faint">Name and price</p>
          <p className="mt-1 text-lg font-semibold text-ink">{PLAN_NAME}</p>
          <p className="text-xs text-ink-soft">{PLAN_PRICE_USD_MONTH != null ? `$${PLAN_PRICE_USD_MONTH} a month` : "Working name; price not set (owner decides)"}</p>
        </div>
        <div className="rounded-2xl border border-rule bg-paper-raised p-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-ink-faint">Benefits built</p>
          <p className="mt-1 text-lg font-semibold text-ink">{PERKS.filter((p) => p.ready).length} of {PERKS.length}</p>
          <Link href="/membership" className="text-xs font-semibold text-brand-strong hover:underline">Preview the plans page</Link>
        </div>
      </div>
      <ul className="mt-4 grid gap-2 sm:grid-cols-2">
        {PERKS.map((p) => (
          <li key={p.id} className="flex items-start justify-between gap-3 rounded-xl border border-rule bg-paper-raised px-4 py-3 text-sm">
            <span>
              <b className="text-ink">{p.title}</b>
              <span className="block text-xs text-ink-soft">{p.text}</span>
            </span>
            <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${p.ready ? "bg-brand-soft text-brand-strong" : "bg-paper-sunk text-ink-soft"}`}>{p.ready ? "Built" : "Planned"}</span>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs text-ink-soft">A membership never gives a badge, an ID check or &ldquo;Funds verified&rdquo;. Checked by an automatic test on every build.</p>
      <div className="mt-5">
        <AdminMembership rows={rows} />
      </div>
    </DashboardShell>
  );
}
